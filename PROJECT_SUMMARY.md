# MacLogic Pro with TPG Integration

## Overview

MacLogic Pro is an educational proof assistant for learning natural deduction in propositional and first-order logic. This project integrates the Tree Proof Generator (TPG) automated tableau prover to provide automated validity checking.

## Repair Status (2026-07-10)

The July 2026 correctness and validation-pipeline audit has been repaired:

- Auto-prover requests are generation-guarded and cancelled when the current
  problem changes, the result window is dismissed, or the layout unmounts.
  Aborting a worker now settles its promise with an `AbortError`, so stale
  results cannot appear on a later subproblem.
- TPG parser/prover failures now return an unknown result rather than the false
  logical verdict “Invalid.” Only definitive valid/invalid results are cached;
  timeouts, unknown results, and infrastructure errors can be retried.
- The linear-proof validator enforces dependency arities for all rules used by
  the auto-prover, including `andi`, `noti`, `dn`, `oril`, `orir`, `ore`,
  `dfl`, and `dfr`.
- Auto-proof sizing is clamped for narrow viewports and uses the actual drawer
  state.
- Lint, TypeScript, Jest, Cypress 13, and production-build gates are
  operational. Regression tests cover request lifecycle, TPG result/cache
  semantics, and proof-rule dependency arities.
- The production dependency audit is clean (`npm audit --omit=dev`: zero
  vulnerabilities). The remaining audit notices are confined to development
  tooling and have no non-breaking automated fix at present.

Release verification completed on 2026-07-10: 19 Jest suites / 1,232 tests,
253 generated Cypress curriculum cases, and 22 focused Cypress cases passed;
lint, typecheck, build, and diff-integrity checks also passed. Two explicitly
skipped Cypress tests remain (`playground` and the redo-stack dialog case).

### Independent review follow-up (2026-07-16)

All findings from the independent Claude review of commit `39887f8` were
addressed. The linear validator now enforces the complete ∀I eigenvariable
condition and handles vacuous binders correctly; QS constants are typed directly
over predicates, eliminating transformer-ignoring LF instances; TPG accepts
primed symbols and skips predicate-type context declarations; obsolete
validity searches are aborted without blocking continued proof construction;
worker replies carry request IDs; and auto-prover infrastructure errors are
shown separately from honest search failure. Undo/Redo and the floating proof
window are keyboard-operable, derivation expansion state is bounded to the
current tree, proof-display types cover serialized worker output, and the
versioned deployment script runs lint, typecheck, Jest, and build gates before
uploading.

Final verification passed: 22 Jest suites / 1,245 tests; the exhaustive
278-case Cypress run (276 passed, two intentionally skipped); lint; typecheck;
production build; `git diff --check`; and `npm audit --omit=dev` with zero
vulnerabilities. The code graph was refreshed after the repairs.

### December 2026: TPG modelfinder and dependency update

The TPG modelfinder was replaced with upstream's cell-based modelfinder
(github.com/wo/tpg @ 3458a16) while the tableau prover was kept unchanged,
raising countermodels found on upstream's first-order benchmark from 26 to 38
of 42 with no loss of valid proofs. Quasar moved to 2.36 with in-range
dependency bumps, clearing all production `npm audit` findings. Verification:
23 Jest suites / 1,255 tests, Cypress 276 passed (two skipped), lint,
typecheck, build, and `git diff --check`.

## Purpose

The integration allows students to:
1. **Automatic validity feedback** - every subproblem is checked automatically as you work
2. **See countermodels** for invalid arguments - understanding why an argument fails
3. **Learn the difference** between valid and invalid reasoning through immediate feedback
4. **Avoid frustration** - invalid subproblems are flagged immediately with a dialog

## Architecture

```
MacLogic-Pro/
├── src/
│   ├── lib/
│   │   └── tpg/                    # TPG tableau prover (ES modules)
│   │       ├── index.ts            # TypeScript exports
│   │       ├── parser.js           # Formula parser
│   │       ├── formula.js          # Formula classes
│   │       ├── prover.js           # Tableau prover
│   │       ├── modelfinder.js      # Model finder (upstream TPG)
│   │       ├── array.js            # Utility extensions
│   │       └── utils.js            # Debug logging
│   │
│   └── components/
│       └── MacLogicConstructor/
│           ├── prover/             # Integration layer
│           │   ├── types.ts        # TypeScript interfaces
│           │   ├── ast-to-tpg.ts   # AST conversion
│           │   ├── tpg-wrapper.ts  # Async API wrapper
│           │   └── index.ts        # Exports
│           │
│           └── dialogs/
│               └── CountermodelDisplay.vue   # New: formats countermodels
│
│   └── layouts/
│       └── MainLayout2.vue           # Modified: automatic validity checking
```

## Key Components

### TPG Prover (`src/lib/tpg/`)

The Tree Proof Generator uses the **tableau method** (semantic trees) to determine validity:
- Attempts to find a closed tableau (proof) for the sequent
- In parallel, a separate modelfinder searches for a countermodel (it gets up to 25% of the tableau's CPU time, and all of it once the tableau is exhausted)
- Uses **free-variable optimization** with unification for efficiency

### Model Finder (`modelfinder.js`)

Since 2026-12 this is upstream TPG's cell-based modelfinder (github.com/wo/tpg @ 3458a16); the tableau prover (`prover.js`) is unchanged.

When a sequent is invalid, the modelfinder constructs a minimal countermodel:
- **Clausal form** - prenexing, Skolemization, and CNF (switching to a Tseitin-style definitional transformation when that is smaller)
- **Increasing domains** - starts with domain size 1 and adds elements until a model is found
- **Cell-based search** - grounds the clauses over the domain, then assigns values to predicate/function "cells" one at a time with propagation and backtracking
- **Term interpretation** - assigns domain elements to function terms
- Produces the **smallest possible countermodel** that falsifies the sequent; `getExtensions()` returns numeric extensions
- **Internal symbol filtering** - removes internal symbols (e.g., `I`, `Z`-prefixed) from display

### AST Converter (`prover/ast-to-tpg.ts`)

Translates MacLogic's internal formula representation to TPG's input format:

| MacLogic AST | TPG String |
|--------------|------------|
| `con("and", [A, B])` | `(A ∧ B)` |
| `con("or", [A, B])` | `(A ∨ B)` |
| `con("imp", [A, B])` | `(A → B)` |
| `con("iff", [A, B])` | `(A ↔ B)` |
| `con("not", [A])` | `¬A` |
| `con("forall", [x, P])` | `∀x(P)` |
| `con("exists", [x, P])` | `∃x(P)` |
| `con("absurd")` (⋏) | `(Zfalsum ∧ ¬Zfalsum)` |
| `con("taut")` | `(Zverum ∨ ¬Zverum)` |

**Distinct Constants Constraint**: The converter automatically extracts all individual constants (a, b, c, ...) from the formula and adds inequality constraints as premises:
- If a formula contains constants `a` and `b`, the TPG input includes `¬(a = b)` as a premise
- This enforces the **standard interpretation** where distinct constant symbols denote distinct objects
- For example, `|= Fa → Fb` becomes `¬(a = b) |= Fa → Fb`

### Validity Wrapper (`prover/tpg-wrapper.ts`)

Provides a clean Promise-based API:

```typescript
const result = await checkValidity('P, P → Q |= Q');
// result: { valid: true }

const result2 = await checkValidity('P |= Q');
// result2: { valid: false, counterModel: { domain: [0], predicates: { P: true, Q: false } } }
```

### UI Components

**Automatic Validity Indicator**: Chips displayed below the current problem:
- **Checking...** (grey): Proof search in progress
- **Valid** (green with ✓): Sequent is provable
- **Invalid** (red with ✗): Sequent cannot be proven
- **possibly invalid** (yellow): Timeout - validity could not be determined in 10 seconds (may require infinite countermodel)

**Invalid Subproblem Dialog**: Modal dialog that appears automatically when invalid:
- Warning icon and message explaining the sequent is not valid
- CountermodelDisplay showing why the argument fails
- Dismiss button to continue working
- **Run button remains enabled while checking** - changing the subproblem aborts the obsolete search, so proof construction is not blocked by TPG
- **Run button is disabled when definitely invalid** (red) - forces user to backtrack
- **Run button remains enabled for unknown status** (yellow "possibly invalid") - user may proceed with caution

**CountermodelDisplay**: Textbook-style tables showing:
- **Propositional predicates**: 2-row table with names on top, ⊤/⊥ values below
- **Monadic predicates**: Table with Greek letters (α, β, γ, ...) as rows, predicates as columns, +/− in cells
- **Binary relations**: Adjacency matrix for each relation with relation symbol in upper-left corner
- **Higher-arity predicates (arity > 2)**: Extension notation with explicit domain, e.g., `Ext(T): { ⟨α, β, α⟩ }`
- **Constants**: Standard interpretation enforced (a=α, b=β, c=γ) — constants always denote distinct objects
- **Functions**: `f: { α ↦ β, β ↦ α }`
- **Domain mapping**: Greek letters are assigned based on constants (a's value → α, b's value → β, etc.)

Example monadic table:
```
    | F | G | H |
----|---|---|---|
  α | + | + | − |
  β | + | − | + |
  γ | − | − | + |
```

Example relation table:
```
  R | α | β | γ |
----|---|---|---|
  α | − | + | − |
  β | − | + | + |
  γ | − | − | − |
```

Example ternary predicate (for formula with constants a, b):
```
Domain: { α, β }
Ext(T): { ⟨α, β, α⟩ }
```
Here a=α and b=β are guaranteed distinct by the standard interpretation constraint.

### Informative Rule Labels

All Sequent and Theorem rules (except Lemma) display their actual logical form:

| Rule Type | Example Labels |
|-----------|----------------|
| Quantifier Shift | `QS: (∀x)~φx ⊢ ~(∃x)φx` |
| Alphabetic Variance | `AV: (∀x)φ ⊢ (∀y)φ[y/x]` |
| De Morgan | `DeM: ~(A & B) ⊢ ~A ∨ ~B` |
| PMI | `PMI: A ⊢ B → A` |
| Implication | `Imp: A → B ⊢ ~A ∨ B` |
| Negated Implication | `Neg-Imp: ~(A → B) ⊢ A & ~B` |
| Distribution | `Dist: A & (B ∨ C) ⊢ (A & B) ∨ (A & C)` |
| Commutativity | `Com: A & B ⊢ B & A` |
| Selective DN | `SDN: ~~A & B ⊢ A & B` |
| Basic | `DS: A ∨ B, ~A ⊢ B`, `MT: A → B, ~B ⊢ ~A` |
| Theorems | `LEM: ⊢ A ∨ ~A`, `EFQ: ⋏ ⊢ A` |

### Context-Sensitive Tactic Display

The rule panel automatically adapts to the current problem:
- **Propositional problems**: Only sentential rules are shown (no ∀I, ∀E, ∃I, ∃E, QS, or AV)
- **First-order problems**: Full rule set including quantifier rules
- Detection is automatic based on whether the current subproblem contains quantifiers
- Updates dynamically as the proof progresses

## Usage

1. Open MacLogic2 and select or enter a problem
2. **Validity is checked automatically** - watch the indicator chip
3. If **Valid**: proceed with manual proof construction
4. If **Invalid**: a dialog appears with the countermodel - examine it to understand why
5. As you work through subproblems, each one is automatically checked

## Supported Logic

- **Propositional Logic**: All connectives (¬, ∧, ∨, →, ↔)
- **First-Order Logic**: Universal (∀) and existential (∃) quantifiers
- **Predicates**: Any arity (0-ary propositions, monadic predicates, binary relations, ternary+ relations)
- **Functions**: Function symbols with any arity
- **Constants**: Individual constants

## Test Formulas for Domain Sizes

Existential quantifiers do **not** require distinct witnesses—variables can be assigned to the same domain element. To force a specific minimum domain size, add asymmetry constraints.

**3-element formula** (no distinctness enforced):
```
(∃x)(∃y)(∃z)(∃u)(∃v)(Sxy & (Syz & (Szu & (Suv & (Svx & (~Sxx & (~Syy & (~Szz & (~Suu & ~Svv)))))))))
```
Satisfiable with x=α, y=β, z=γ, u=α, v=β (variables repeat).

**5-element formula** (asymmetry forces distinctness):
```
(∃x)(∃y)(∃z)(∃u)(∃v)(Sxy & (Syz & (Szu & (Suv & (Svx & (~Syx & (~Szy & (~Suz & (~Svu & (~Sxv & (~Sxx & (~Syy & (~Szz & (~Suu & ~Svv))))))))))))))
```
The no-back-edges constraints (`~Syx`, `~Szy`, etc.) make any variable collision produce a contradiction, requiring exactly 5 distinct domain elements.

## Technical Notes

- Timeout: 10 seconds default - shows "possibly invalid" if validity cannot be determined (some formulas require infinite countermodels)
- **Session caching**: Definitive valid and invalid results are cached per session. Timeouts, unknown results, and errors are not cached, so they can be retried.
- The prover runs asynchronously to keep the UI responsive
- **Greek letter domain**: Countermodels display domain elements as α, β, γ, δ, ... (mapped based on which constants denote them)
- **Standard constant interpretation**: Constants a, b, c, ... are guaranteed to denote α, β, γ, ... respectively. This is enforced by automatically adding inequality constraints (a≠b, a≠c, b≠c, etc.) as premises when checking validity.
- **Distinct constants**: All individual constants in a formula are required to denote distinct objects. The prover extracts constants from the AST and generates `¬(a = b)` premises for each pair.
- Modal logic support is available in TPG but not yet exposed in the UI
- **Absurd handling**: The falsum symbol ⋏ is converted to a contradiction `(Zfalsum ∧ ¬Zfalsum)` so TPG correctly identifies sequents with ⋏ in assumptions as valid (ex falso quodlibet)
- **Minimal countermodels**: The modelfinder finds the smallest domain that falsifies the sequent (starts at domain size 1, expands only when necessary)
- **CPU sharing**: The modelfinder gets at most 25% of the tableau's CPU time (`Prover.modelfinderShare`), and all of it once the tableau has nothing left to expand, so proof search for valid sequents is not starved
- **Responsive yielding**: The search yields every 20ms via `setImmediate`/`MessageChannel` rather than nested `setTimeout` (avoids the browser's 4ms clamp and background-tab throttling)
- **ES module port**: The upstream TPG files run as strict-mode ES modules; local changes are marked `MacLogic:` in the source
- **Modelfinder-only countermodels**: Only countermodels found by the modelfinder are reported as "Invalid"; if none is found in time, the result is "possibly invalid" (unknown)

## Deployment

The app is configured to deploy to `fitelson.org/ml2/`.

**Build:**
```bash
npm run build
```

On this checkout, `.git/hooks/post-commit` invokes the versioned
`scripts/release-and-deploy.sh`. It runs lint, typecheck, Jest, and the
production build before deploying `ml2/` to
`fitelson.org:/home/fitelson/www/www/ml2/`. Git hooks are local and unversioned,
so verify or install that hook before relying on it in another checkout.

The build outputs to the `ml2/` folder (configured via `distDir` in
`quasar.config.js`).

## Dependencies

- Vue 3 with Composition API
- Quasar Framework
- TypeScript
- Coastline library (for AST manipulation)
- Parsimmon (for input parsing)

## Credits

- **MacLogic**: Educational proof assistant
- **TPG (Tree Proof Generator)**: Automated tableau prover by Wolfgang Schwarz
