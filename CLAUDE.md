# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

MacLogic Pro is a fork of [MacLogic II](https://github.com/imapersonman/MacLogic2-Quasar) (by Koissi Adjorlolo) with automatic proof generation. It is an educational proof assistant for learning natural deduction in propositional and first-order logic. Built with Vue 3, Quasar 2.36, and TypeScript 5.

Key features:
- Interactive proof construction with natural deduction rules
- **Automatic proof generation** ("Auto Prove" button) for propositional and first-order logic — applies to the current subproblem, not just the initial problem
- Automatic validity checking via integrated TPG (Tree Proof Generator) tableau prover
- Countermodel display for invalid arguments
- Context-sensitive rule display (propositional vs first-order)

## Build Commands

```bash
# Install dependencies
npm install

# Development server (localhost:8080)
npx quasar dev

# Production build (outputs to ml2/)
npm run build

# Linting
npm run lint

# TypeScript (application/tests; excludes third-party Coastline diagnostics)
npm run typecheck

# Unit tests (Jest)
npm test

# Cypress end-to-end tests (starts and stops the development server)
npm run test:e2e:ci
```

## Dependency: Coastline

This project requires [Coastline](https://github.com/imapersonman/coastline) for AST manipulation and unification. It is installed directly from GitHub by `npm install`.

Coastline's published source targets an older TypeScript version. The
repository's `scripts/typecheck.cjs` therefore excludes semantic diagnostics
originating inside `node_modules/coastline` while retaining checks for local
application and test code.

## Architecture

### Core Components

- **`src/layouts/MainLayout2.vue`** - Main proof page with automatic validity checking, rule selection UI, and proof display
- **`src/components/MacLogicConstructor/`** - Proof construction logic and UI components
  - `interaction_controller.ts` - Manages proof state machine and user interactions
  - `interfaces/maclogic_ii_display.ts` - Rule display logic with descriptive labels
  - `parser.ts`, `maclogic_parser.ts` - Formula parsing (Parsimmon-based)
  - `fol.ts` - First-order logic AST matchers and signature definition
- **`src/components/ExecutionTree/`** - Tree-based proof visualization
- Uses Parsimmon for formula parsing

### Auto-Prover (`src/components/MacLogicConstructor/auto_prover.ts`)

Automatic proof generator for propositional and first-order logic using only basic natural deduction rules.

**Basic rules**: andi, impi, noti, oril/orir, andel/ander, impe, note, ore, dn, dfl/dfr

**Iterative deepening**: DFS backward-chaining with iterative deepening (depth 1..25). Finds shortest, cleanest proofs. Full timeout before giving up.

**Core algorithm** (`prove`): closure > contradiction (when goal=⊥) > latent contradiction (P and ~P in ctx, goal≠⊥) > forward saturation > early DN (for ∃x.∀y goals) > introduction > elimination > DN

**FOL rules**: foralli (eigenvariable), foralle (term instantiation), existsi (witness search), existse (fresh witness + depth limit of 2 per branch)

**Forward saturation** (`saturateForward`): Before backward search, eagerly derives all monotonic consequences to fixpoint at zero depth cost:
- Decompose conjunctions, biconditionals
- Decompose negated disjunctions: ~(A ∨ B) → ~A & ~B
- Decompose double negations: ~~A → A
- Instantiate universals with available terms
- Forward modus ponens: fire implications whose antecedent is fully satisfied

**FOL performance optimizations** (2 techniques, ~4x overall speedup on hard FOL tests):
- **Fresh variable cache normalization**: The negative result cache normalizes fresh variables (introduced by foralli/existse) to canonical indices based on order of appearance. Structurally identical proof states with different fresh variable names share cache entries. This is the dominant optimization (~10x speedup on the hardest test `∀x∃y(Fx→Gy) ⊢ ∃x∀y(Fy→Gx)`).
- **Guarded contradiction check**: The O(N²) scan for P/~P pairs is skipped entirely when the goal is not ⊥ (the common case). Only fires when goal = ⊥.

**Other optimizations**: negative result cache (keyed on ctx+goal+terms+existseDepth), disjunction heuristic (try direct-match disjunct first), goal-directed impe ordering, impe antecedent feasibility pruning, alpha-equivalent existential conversion, search budget (2M calls), existse depth limit, re-entrancy guard

- Builds lambda-pi proof terms directly (does NOT drive InteractionController)
- Validates via `ast_to_proof` + `assert_linear_proof_is_valid`
- **Runs in a Web Worker** (`auto-prover.worker.ts`) so the UI stays responsive during search
  - `auto-prover-async.ts` provides Promise-based API with abort support
  - Worker serializes proof lines (Ast → display strings) before posting back
- Tests: `test/jest/auto_prover.test.ts`
- UI: "Auto Prove" button + timeout selector (5/10/30/60s) in footer of MainLayout2.vue. Auto Prove targets the **current subproblem** (whatever open subgoal is active), not just the initial proof problem.
- **Auto-proof window**: When auto-prove succeeds, the proof displays in a draggable floating window titled "Automatically Generated Proof of Current Problem" (positioned right-aligned between the left and right drawers). The window is constrained to stay within the available area between drawers. Natural content size is measured off-screen with CSS constraints removed, then capped to the available space. Includes "Copy to Clipboard" button.

### TPG Integration (`src/lib/tpg/`)

Integrated tableau prover (from [umsu.de/trees](https://umsu.de/trees)) for validity checking and countermodel generation:
- `prover.js` - Tableau prover (free-variable method with unification). MacLogic's long-standing adaptation, kept unchanged apart from scheduling: the modelfinder gets at most `modelfinderShare` (0.25) of the tableau's CPU time, unlimited once the tableau is exhausted, and the loop yields via `setImmediate`/`MessageChannel` (not clamped `setTimeout`)
- `modelfinder.js` - Upstream TPG cell-based modelfinder (github.com/wo/tpg @ 3458a16, 2026-09-11) as an ES module; produces minimal countermodels. Local changes are marked `MacLogic:` (numeric extensions, strict-mode fixes)
- `parser.js` - TPG formula parser (upstream @ 3458a16 plus `MacLogic:` primed-name support)
- `formula.js` - TPG AST classes (AtomicFormula, BinaryFormula, QuantifiedFormula, ModalFormula), upstream @ 3458a16
- Upstream files are plain scripts; as ES modules they run in strict mode, so check ports with `eslint --no-eslintrc --no-inline-config --rule '{"no-undef":"error"}'` (the files carry `/* eslint-disable */`)
- `test/jest/tpg-integration.test.ts` runs the real (unmocked) prover; `tpg-wrapper.test.ts` mocks it

**Algorithm notes**: Uses negation normal form internally, converts back to textbook rules for display. Free-variable tableaux with run-time Skolemization for delta expansions.

### Prover Integration Layer (`src/components/MacLogicConstructor/prover/`)

- `ast-to-tpg.ts` - Converts MacLogic AST to TPG input format
  - Handles constant extraction (including primed constants like a', a'') and generates inequality constraints for standard interpretation
  - `sequentHasQuantifiers()` determines propositional vs FOL mode
- `tpg-wrapper.ts` - Async Promise-based API with session caching (cache itself in `tpg-cache.ts`)
- `types.ts` - TypeScript interfaces for validity results

### Countermodel Display (`src/components/MacLogicConstructor/dialogs/CountermodelDisplay.vue`)

Renders countermodels in textbook style:
- Propositional: 2-row ⊤/⊥ table
- Monadic predicates: Greek letters (α,β,γ...) as rows, predicates as columns
- Binary relations: Adjacency matrices with +/− cells
- Higher-arity (n>2): Extension notation `Ext(T): { ⟨α, β, α⟩ }`

### State Management

- Proof state managed by `InteractionController` class and Vue `ref`/`computed` in MainLayout2.vue
- Validity results cached per-session in `prover/tpg-cache.ts` (max 1000 entries; re-exported by `tpg-wrapper.ts`). The main thread imports only the cache and `tpg-async.ts`; the TPG library loads in the worker, or lazily in the no-Worker fallback

## Key Technical Details

- **Validity timeout**: 10 seconds; shows "possibly invalid" (yellow) on timeout
- **Validity caching**: Only definitive valid/invalid results are cached; timeouts, unknown results, and errors are retried
- **Validity cancellation**: Problem changes abort the prior TPG prover; rule application remains available while a check is pending
- **TPG errors**: Parser/prover failures are unknown (`valid: null`), never logical invalidity
- **Primed symbols**: The bundled TPG parser accepts MacLogic names such as `a'` and `P''`
- **Standard interpretation**: Constants always denote distinct objects; automatically enforced via inequality constraints
- **Absurd handling**: ⋏ converts to `($ ∧ ¬$)` and ⊤ to `($ ∨ ¬$)` for TPG (`TPG_RESERVED_SYMBOL` in `prover/types.ts`; a student cannot type `$`). Proof guides and countermodels report exactly the symbols TPG's parser registered for the input, minus `$` and `=`, so every user letter (including `I` and `Z`) is shown
- **Modelfinder-only countermodels**: Only countermodels found by `modelfinder.js` are reported as invalid; an open tableau without one is unknown ("possibly invalid")
- **Auto-prover lifecycle**: Every request is generation-guarded and cancelled on problem changes, dismissal, and unmount; aborts reject with `AbortError`
- **Worker correlation**: Auto-prover requests and responses carry request IDs, so overlapping callers cannot consume each other's results
- **QS soundness**: `qs1`–`qs4` quantify directly over predicates; alphabetic variance alone uses the higher-order transformer representation

## Testing

| Tests | Framework | Location |
|-------|-----------|----------|
| Unit | Jest | `test/jest/*.test.ts` |
| E2E | Cypress | `test/cypress/` |

The Cypress curriculum suite deliberately carries one application session
across generated cases, so `testIsolation: false` in `cypress.config.ts` is a
required test invariant.

### Verified Baseline (2026-12-15)

- Jest: 31 suites, 1,702 tests passed
- Cypress: 276 tests passed in the exhaustive 278-case run (2026-12-01; curriculum scripts also replayed via Jest in `curriculum-scripts-replay.test.ts`)
- Lint, typecheck, production build, and `git diff --check` passed
- `npm audit --omit=dev`: zero production vulnerabilities (after Quasar 2.36 / in-range dependency bumps)
- Node >= 22 required (Quasar 2.36); `.nvmrc` pins 22
- Two Cypress tests remain explicitly skipped: `playground` and the redo-stack
  dialog case

## Deployment

Build outputs to `ml2/` folder. A **git post-commit hook**
(`.git/hooks/post-commit`) invokes `scripts/release-and-deploy.sh` on every
commit:

1. Refuses to start unless the working tree is the commit: no staged or unstaged changes to tracked files and no untracked files under `src/` or `test/` (`scripts/release-and-deploy.sh --check-tree` runs only this check)
2. Runs lint, typecheck, the full Jest suite, and `quasar build`
3. Only after every gate passes, rsyncs `ml2/` to `fitelson.org:/home/fitelson/www/www/ml2/` in two phases: new assets first (no `index.html`, no deletion), then the full sync with `--delete-after`

Live site: https://fitelson.org/ml2/

Requires SSH key-based access to `fitelson.org` as user `fitelson`.

## Related Projects

The parent directory (`MacLogic III/`) also contains:

- **MacLogic II** (`MacLogic2-Quasar-main/`) - Legacy, superseded by MacLogic Pro.
- **Carnap** (`Carnap-master/`) - Haskell framework for formal languages, logics, and semantics. Powers [carnap.io](https://carnap.io). Supports 30+ proof systems.
- **TPG** (`tpg-master/`) - Original JavaScript tableau prover for classical and modal logic. From [umsu.de/trees](https://umsu.de/trees). MacLogic Pro integrates TPG as a library (`src/lib/tpg/`).
