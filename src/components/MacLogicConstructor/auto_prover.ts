import { Sequent } from 'coastline/src/construction/sequent'
import { Ast, Variable, Application, Constant, Lambda } from 'coastline/src/lambda_pi/ast'
import { Ctx } from 'coastline/src/logical_framework/ctx'
import { mk_map } from 'coastline/src/map/RecursiveMap'
import { ov, iv, la, flapp } from 'coastline/src/lambda_pi/shorthands'
import { syntactic_equality } from 'coastline/src/lambda_pi/syntactic_equality'
import { unify_clauses } from 'coastline/src/unification/first_order_match_clauses'
import { introduce_ctx } from 'coastline/src/logical_framework/introduce_ctx'
import { match_and, match_or, match_imp, match_not, match_iff, match_absurd, match_forall, match_exists } from './fol'
import {
    ml, absurd, and, or, imp, not, i,
    andi, impi, noti, oril, orir,
    andel, ander, impe, note, ore,
    dn, dfl, dfr,
    foralli, foralle, existsi, existse
} from './maclogic_shorthands'
import { unwrap_ml } from './unwrap_ml'
import { ast_to_proof, ProofLine } from './linear_proof2'
import { ml_wrapped } from './ml_wrapped'
import { separate_sequent_from_individuals_and_predicates } from './construction_interaction'
import { next_indexed_variable_in_sequent } from 'coastline/src/construction/next_indexed_variable_in_sequent'
import { assert_linear_proof_is_valid } from './assert_linear_proof_is_valid'
import { is_unification_error } from 'coastline/src/unification/first_order'
import { unify } from 'coastline/src/unification/shorthands'
import { possibly_beta_reduce } from 'coastline/src/lambda_pi/to_beta_normal_form'
import { substitute } from 'coastline/src/lambda_pi/substitute'

// ---------------------------------------------------------------------------
// Timeout mechanism (prevents blocking the main thread)
// ---------------------------------------------------------------------------
let proveDeadline = 0

// ---------------------------------------------------------------------------
// Search budget (prevents OOM from exponential branching)
// ---------------------------------------------------------------------------
let proveCallCount = 0
const PROVE_CALL_BUDGET = 2000000

let proveInProgress = false

// ---------------------------------------------------------------------------
// Existse depth limit (prevents exponential cascading from universal→existential feedback)
// ---------------------------------------------------------------------------
let existseDepth = 0
const MAX_EXISTSE_PER_BRANCH = 2

// ---------------------------------------------------------------------------
// Fresh variable generation
// ---------------------------------------------------------------------------
let varCounter = 0
let varCounterBase = 0

function freshVar(): Variable {
    return iv(varCounter++)
}

// ---------------------------------------------------------------------------
// Context helpers (iterative to avoid stack overflow from recursive coastline)
// ---------------------------------------------------------------------------

// Iterative replacement for ctx.entries() — avoids O(n) recursive stack depth
function ctxEntries(ctx: Ctx): [string, Ast][] {
    const entries: [string, Ast][] = []
    let current: Ctx = ctx
    while (!current.is_empty()) {
        entries.push(current.head() as [string, Ast])
        current = current.tail()
    }
    return entries.reverse() // match mk_map order: oldest first
}

// Iterative replacement for mk_map(...entries) — avoids O(n) recursive stack depth
function mkMapIter(entries: [string, Ast][]): Ctx {
    let result: Ctx = mk_map() // empty map
    for (const [k, v] of entries) {
        result = result.add(k, v)
    }
    return result
}

function removeFromCtx(ctx: Ctx, id: string): Ctx {
    return mkMapIter(ctxEntries(ctx).filter(([eid]) => eid !== id))
}

function goalInAssumptions(ctx: Ctx, goal: Ast): boolean {
    for (const [, type] of ctxEntries(ctx)) {
        if (syntactic_equality(type, goal)) return true
    }
    return false
}

// ---------------------------------------------------------------------------
// Alpha-equivalence: compare ASTs up to bound variable renaming
// ---------------------------------------------------------------------------
// Two terms are alpha-equivalent if they differ only in the names of bound variables.
// Uses stack-based binding tracking: when entering a Lambda, push both bound var names;
// when comparing Variables, check if both are bound at the same depth.
function alphaEqual(a: Ast, b: Ast): boolean {
    return alphaEqRec(a, b, [], [])
}

function alphaEqRec(a: Ast, b: Ast, aStack: string[], bStack: string[]): boolean {
    if (a instanceof Variable && b instanceof Variable) {
        const aIdx = aStack.lastIndexOf(a.id)
        const bIdx = bStack.lastIndexOf(b.id)
        if (aIdx >= 0 || bIdx >= 0) return aIdx === bIdx // one or both bound
        return a.id === b.id // both free
    }
    if (a instanceof Constant && b instanceof Constant) return a.id === b.id
    if (a instanceof Application && b instanceof Application) {
        return alphaEqRec(a.head, b.head, aStack, bStack) &&
               alphaEqRec(a.arg, b.arg, aStack, bStack)
    }
    if (a instanceof Lambda && b instanceof Lambda) {
        if (!alphaEqRec(a.type, b.type, aStack, bStack)) return false
        aStack.push(a.bound.id)
        bStack.push(b.bound.id)
        const result = alphaEqRec(a.scope, b.scope, aStack, bStack)
        aStack.pop()
        bStack.pop()
        return result
    }
    return false // different constructors
}


// ---------------------------------------------------------------------------
// Negative result cache: skip known-failed (context, goal) pairs
// ---------------------------------------------------------------------------
const failCache = new Map<string, number>()

// Alpha-aware serialization: bound variables use de Bruijn-style indices
// so alpha-equivalent terms produce identical strings.
// Fresh variables (index >= varCounterBase) are normalized via freshMap
// so structurally identical states with different fresh names share cache keys.
function canonicalSerialize(ast: Ast, bindings: Map<string, number> = new Map(), nextIdx = 0, freshMap?: Map<string, number>): string {
    if (ast instanceof Variable) {
        const idx = bindings.get(ast.id)
        if (idx !== undefined) return `#${idx}` // bound variable → canonical index
        if (freshMap !== undefined) {
            const freshIdx = freshMap.get(ast.id)
            if (freshIdx !== undefined) return `~${freshIdx}` // fresh variable → canonical index
        }
        return ast.id // original variable → raw name
    }
    if (ast instanceof Constant) return `c:${ast.id}`
    if (ast instanceof Application) return `(${canonicalSerialize(ast.head, bindings, nextIdx, freshMap)}@${canonicalSerialize(ast.arg, bindings, nextIdx, freshMap)})`
    if (ast instanceof Lambda) {
        const newBindings = new Map(bindings)
        newBindings.set(ast.bound.id, nextIdx)
        return `L#${nextIdx}:${canonicalSerialize(ast.type, bindings, nextIdx, freshMap)}.${canonicalSerialize(ast.scope, newBindings, nextIdx + 1, freshMap)}`
    }
    return '?'
}

// Collect fresh variable IDs from an AST (variables with index >= varCounterBase)
function collectFreshVarIds(ast: Ast, result: Map<string, number>): void {
    if (ast instanceof Variable) {
        if (ast.id.startsWith('$_') && !result.has(ast.id)) {
            const idx = parseInt(ast.id.substring(2))
            if (!isNaN(idx) && idx >= varCounterBase) {
                result.set(ast.id, result.size)
            }
        }
    } else if (ast instanceof Application) {
        collectFreshVarIds(ast.head, result)
        collectFreshVarIds(ast.arg, result)
    } else if (ast instanceof Lambda) {
        collectFreshVarIds(ast.type, result)
        collectFreshVarIds(ast.scope, result)
    }
}

function proveKey(ctx: Ctx, goal: Ast, terms: Variable[]): string {
    // Build canonical mapping for fresh variables (order of first appearance)
    const freshMap = new Map<string, number>()
    const entries = ctxEntries(ctx)
    for (const [id] of entries) {
        if (id.startsWith('$_') && !freshMap.has(id)) {
            const idx = parseInt(id.substring(2))
            if (!isNaN(idx) && idx >= varCounterBase) {
                freshMap.set(id, freshMap.size)
            }
        }
    }
    for (const [, type] of entries) collectFreshVarIds(type, freshMap)
    collectFreshVarIds(goal, freshMap)
    for (const t of terms) {
        if (t.id.startsWith('$_') && !freshMap.has(t.id)) {
            const idx = parseInt(t.id.substring(2))
            if (!isNaN(idx) && idx >= varCounterBase) {
                freshMap.set(t.id, freshMap.size)
            }
        }
    }

    const fm = freshMap.size > 0 ? freshMap : undefined
    const types = entries.map(([, type]) => canonicalSerialize(type, new Map(), 0, fm)).sort()
    const termIds = terms.map(t => {
        if (fm !== undefined) { const fi = fm.get(t.id); if (fi !== undefined) return `~${fi}` }
        return t.id
    }).sort().join(';')
    return `${termIds}#${types.join(',')}|-${canonicalSerialize(goal, new Map(), 0, fm)}|ed=${existseDepth}`
}

function cacheFailure(key: string, depth: number): null {
    if (Date.now() <= proveDeadline && proveCallCount <= PROVE_CALL_BUDGET) {
        failCache.set(key, Math.max(depth, failCache.get(key) ?? 0))
    }
    return null
}

// ---------------------------------------------------------------------------
// Eigenvariable renaming: replace internal $_N names with friendly a, b, c...
// ---------------------------------------------------------------------------
const FRIENDLY_NAMES = ['a','b','c','d','e','f','g','h','i','j','k','l','m','n','o','p']

function collectEigenVarIds(ast: Ast, base: number, result: Set<string>): void {
    if (ast instanceof Variable) {
        if (ast.id.startsWith('$_')) {
            const idx = parseInt(ast.id.substring(2))
            if (!isNaN(idx) && idx >= base) {
                result.add(ast.id)
            }
        }
    } else if (ast instanceof Application) {
        collectEigenVarIds(ast.head, base, result)
        collectEigenVarIds(ast.arg, base, result)
    } else if (ast instanceof Lambda) {
        collectEigenVarIds(ast.type, base, result)
        collectEigenVarIds(ast.scope, base, result)
    }
}

function renameEigenVars(proof: ProofLine[], problemCtx: Ctx, base: number): ProofLine[] {
    // Collect all eigenvariable IDs from proof statements
    const eigenIds = new Set<string>()
    for (const line of proof) {
        collectEigenVarIds(line.statement, base, eigenIds)
    }
    if (eigenIds.size === 0) return proof

    // Exclude names already used as individual constants
    const usedNames = new Set<string>()
    for (const [id, type] of ctxEntries(problemCtx)) {
        if (syntactic_equality(type, i)) usedNames.add(id)
    }
    const available = FRIENDLY_NAMES.filter(n => !usedNames.has(n))

    // Sort eigenvars by index for deterministic assignment
    const sortedIds = [...eigenIds].sort((a, b) =>
        parseInt(a.substring(2)) - parseInt(b.substring(2))
    )

    // Apply substitutions: rename each eigenvar to a friendly name
    let result = proof
    for (let idx = 0; idx < sortedIds.length; idx++) {
        const eigenVar = iv(parseInt(sortedIds[idx].substring(2)))
        const friendly = ov(idx < available.length ? available[idx] : `v${idx + 1}`)
        result = result.map(line => ({
            ...line,
            statement: substitute(eigenVar, friendly, line.statement)
        }))
    }
    return result
}

// ---------------------------------------------------------------------------
// Entry point — iterative deepening
// ---------------------------------------------------------------------------
const MAX_DEPTH = 25

export function autoProve(inputSequent: Sequent, timeoutMs = 5000): ProofLine[] | null {
    if (proveInProgress) {
        throw new Error('autoProve is not reentrant: a proof search is already in progress')
    }
    proveInProgress = true
    try {
        const separated = separate_sequent_from_individuals_and_predicates(inputSequent)
        let problemCtx = separated[0]
        const mainSequent = separated[1]
        failCache.clear()

        // Initialize fresh variable counter above any existing variable index
        varCounterBase = next_indexed_variable_in_sequent(mainSequent).get_index() + 100

        // Collect individual terms from problem context
        const initialTerms: Variable[] = ctxEntries(problemCtx)
            .filter(([, type]) => syntactic_equality(type, i))
            .map(([id]) => ov(id))

        // Edge case: predicates exist but no individuals (e.g., ∀xFx ⊢ ∃xFx)
        // Inject a default individual so foralle/existsi have a term to work with.
        // Safe because ast_to_proof skips non-ml types (individual lambdas absorbed silently).
        if (initialTerms.length === 0) {
            const hasPredicates = ctxEntries(problemCtx).some(([, type]) => !syntactic_equality(type, i))
            if (hasPredicates) {
                const defaultIndividual = iv(varCounterBase - 1)
                problemCtx = problemCtx.add(defaultIndividual.id, i)
                initialTerms.push(defaultIndividual)
            }
        }

        const startTime = Date.now()
        proveCallCount = 0
        proveDeadline = startTime + timeoutMs

        for (let depth = 1; depth <= MAX_DEPTH; depth++) {
            if (Date.now() > proveDeadline) break
            varCounter = varCounterBase
            existseDepth = 0
            const proofBody = prove(mainSequent.assumptions, mainSequent.conclusion, depth, initialTerms)
            if (proofBody !== null) {
                const withPremises = introduce_ctx(mainSequent.assumptions, proofBody)
                const fullProof = introduce_ctx(problemCtx, withPremises)
                try {
                    const linearProof = ast_to_proof(fullProof, mainSequent)
                    assert_linear_proof_is_valid(linearProof, mainSequent)
                    return renameEigenVars(linearProof, problemCtx, varCounterBase - 1)
                } catch {
                    continue
                }
            }
        }

        return null
    } finally {
        proveInProgress = false
    }
}


// ---------------------------------------------------------------------------
// Core recursive proof search
// ---------------------------------------------------------------------------
function prove(ctx: Ctx, goal: Ast, depth: number, terms: Variable[]): Ast | null {
    if (Date.now() > proveDeadline || proveCallCount > PROVE_CALL_BUDGET) return null
    proveCallCount++

    // 1. Closure: goal exactly matches an assumption (zero cost, works at any depth)
    const entries = ctxEntries(ctx)
    for (const [id, type] of entries) {
        if (syntactic_equality(type, goal)) return ov(id)
    }

    // 2. Contradiction: if goal is ⊥ and P and ~P both in assumptions, derive ⊥
    //    Guard: skip the O(N²) scan entirely when goal ≠ ⊥ (common case)
    const goalIsAbsurd = syntactic_equality(goal, ml(absurd))
    if (goalIsAbsurd) {
        for (const [negId, negType] of entries) {
            if (!ml_wrapped(negType)) continue
            const arg = unify_clauses<Ast | null>(unwrap_ml(negType), [
                match_not((a) => a)
            ], () => null)
            if (arg === null) continue
            for (const [posId, posType] of entries) {
                if (syntactic_equality(posType, ml(arg))) {
                    return note(arg, ov(negId), ov(posId))
                }
            }
        }
    }

    // 2b. Latent contradiction: P and ~P in context but goal ≠ ⊥
    //     Derive goal via DN + noti + contradiction (zero depth cost)
    if (!goalIsAbsurd) {
        for (const [negId, negType] of entries) {
            if (!ml_wrapped(negType)) continue
            const negArg = unify_clauses<Ast | null>(unwrap_ml(negType), [
                match_not((a) => a)
            ], () => null)
            if (negArg === null) continue
            for (const [posId, posType] of entries) {
                if (syntactic_equality(posType, ml(negArg))) {
                    // Found P (posId) and ~P (negId) — derive goal via DN+noti+note
                    const goalFormula = unwrap_ml(goal)
                    const vNotG = freshVar()
                    return dn(goalFormula,
                        noti(not(goalFormula), la(vNotG, ml(not(goalFormula)),
                            note(negArg, ov(negId), ov(posId))
                        ))
                    )
                }
            }
        }
    }

    // Depth guard: no more recursive rules below this point
    if (depth <= 0) return null

    // Check negative cache: skip known-failed (context, goal) pairs
    const key = proveKey(ctx, goal, terms)
    const cachedDepth = failCache.get(key)
    if (cachedDepth !== undefined && cachedDepth >= depth) return null

    // 3. Forward saturation: decompose conjunctions/biconditionals + instantiate universals (no depth cost)
    const sat = saturateForward(ctx, terms)
    let effectiveCtx = ctx
    let wrapSat: (body: Ast) => Ast = (b) => b

    if (sat.changed) {
        effectiveCtx = sat.ctx
        wrapSat = sat.wrap

        // Re-check closure on saturated ctx
        const satEntries = ctxEntries(effectiveCtx)
        for (const [id, type] of satEntries) {
            if (syntactic_equality(type, goal)) return wrapSat(ov(id))
        }
        // Re-check contradiction on saturated ctx (only when goal is ⊥)
        if (goalIsAbsurd) {
            for (const [negId, negType] of satEntries) {
                if (!ml_wrapped(negType)) continue
                const negArg = unify_clauses<Ast | null>(unwrap_ml(negType), [
                    match_not((a) => a)
                ], () => null)
                if (negArg === null) continue
                for (const [posId, posType] of satEntries) {
                    if (syntactic_equality(posType, ml(negArg))) {
                        return wrapSat(note(negArg, ov(negId), ov(posId)))
                    }
                }
            }
        }
    }

    // 4. If goal is ∃x.∀y... with no quick witness, try DN first.
    //    The ∃x.∀y pattern typically requires DN+noti to get ~∃ in context for note.
    //    Deep existsi without ~∃ is almost always a dead end for this pattern.
    let dnTriedEarly = false
    const goalMlFormula = unwrap_ml(goal)
    const needsEarlyDn = unify_clauses<boolean>(goalMlFormula, [
        match_exists((v, body) => {
            const phi = la(v, i, body)
            // Check if ALL witnesses produce universally-quantified instances
            const allUniversal = terms.length > 0 && terms.every(t => {
                const instance = possibly_beta_reduce(phi, t)
                return unify_clauses<boolean>(instance, [
                    match_forall(() => true)
                ], () => false)
            })
            if (!allUniversal) return false
            // Check that no witness is directly provable (e.g., from saturation)
            for (let ti = terms.length - 1; ti >= 0; ti--) {
                const instance = possibly_beta_reduce(phi, terms[ti])
                if (tryProveFromCtx(effectiveCtx, ml(instance)) !== null) return false
            }
            return true
        })
    ], () => false)
    if (needsEarlyDn) {
        const dnResult = tryDn(effectiveCtx, goal, depth, terms)
        if (dnResult !== null) return wrapSat(dnResult)
        dnTriedEarly = true
    }

    // 5. Introduction rules (goal-directed)
    const introResult = tryIntro(effectiveCtx, goal, depth, terms)
    if (introResult !== null) return wrapSat(introResult)

    // 5b. Try DN before elimination when no implication's consequent matches the goal.
    //     Multi-variable universal premises generate O(N³) impe candidates from
    //     forward saturation. When none of their consequents match the goal,
    //     trying all of them is almost always a dead end that burns the search
    //     budget. DN is the correct classical strategy in these cases.
    //     When DN also fails, skip non-matching impe in elimination (dead ends).
    let skipNonMatchingImpe = false
    if (!dnTriedEarly && !goalIsAbsurd) {
        const satEntries = ctxEntries(effectiveCtx)
        const hasGoalMatchingImpe = satEntries.some(([, type]) => {
            if (!ml_wrapped(type)) return false
            const formula = unwrap_ml(type)
            return unify_clauses<boolean>(formula, [
                match_imp((_, right) => syntactic_equality(ml(right), goal))
            ], () => false)
        })
        if (!hasGoalMatchingImpe) {
            const dnResult = tryDn(effectiveCtx, goal, depth, terms)
            if (dnResult !== null) return wrapSat(dnResult)
            dnTriedEarly = true
            skipNonMatchingImpe = true
        }
    }

    // 6. Elimination rules (assumption-directed, may branch; skip non-matching impe when DN was promoted)
    const elimResult = tryElim(effectiveCtx, goal, depth, terms, skipNonMatchingImpe)
    if (elimResult !== null) return wrapSat(elimResult)

    // 7. Double negation elimination (classical last resort, skip if already tried)
    if (!dnTriedEarly) {
        const dnResult = tryDn(effectiveCtx, goal, depth, terms)
        if (dnResult !== null) return wrapSat(dnResult)
    }

    // All strategies exhausted — cache failure
    return cacheFailure(key, depth)
}

// ---------------------------------------------------------------------------
// Forward saturation: decompose conjunctions/biconditionals to fixpoint
// ---------------------------------------------------------------------------
type Decomposition = { ctx: Ctx, changed: boolean, wrap: (body: Ast) => Ast }

// Find and decompose ONE conjunction or biconditional.
// Returns changed=false if nothing to decompose.
function decomposeOne(ctx: Ctx): Decomposition {
    const entries = ctxEntries(ctx)

    for (const [id, type] of entries) {
        if (!ml_wrapped(type)) continue
        const formula = unwrap_ml(type)

        // Conjunction: a: ml(A & B) → vL: ml(A), vR: ml(B)
        const andResult = unify_clauses<Decomposition | null>(formula, [
            match_and((left, right) => {
                const vL = freshVar()
                const vR = freshVar()
                const newCtx = mkMapIter([
                    ...entries.filter(([eid]) => eid !== id),
                    [vL.id, ml(left)],
                    [vR.id, ml(right)]
                ])
                return {
                    ctx: newCtx,
                    changed: true,
                    wrap: (body: Ast) => flapp(
                        la(vL, ml(left), la(vR, ml(right), body)),
                        andel(left, right, ov(id)),
                        ander(left, right, ov(id))
                    )
                }
            })
        ], () => null)
        if (andResult !== null) return andResult

        // Biconditional: a: ml(A ↔ B) → v: ml((A→B) & (B→A))
        const iffResult = unify_clauses<Decomposition | null>(formula, [
            match_iff((left, right) => {
                const v = freshVar()
                const conjType = ml(and(imp(left, right), imp(right, left)))
                const newCtx = mkMapIter([
                    ...entries.filter(([eid]) => eid !== id),
                    [v.id, conjType]
                ])
                return {
                    ctx: newCtx,
                    changed: true,
                    wrap: (body: Ast) => flapp(
                        la(v, conjType, body),
                        dfl(left, right, ov(id))
                    )
                }
            })
        ], () => null)
        if (iffResult !== null) return iffResult

        // Negated disjunction: a: ml(~(A ∨ B)) → vL: ml(~A), vR: ml(~B)
        // Proof: ~A by noti(A, oril → note), ~B by noti(B, orir → note)
        const negOrResult = unify_clauses<Decomposition | null>(formula, [
            match_not((inner) =>
                unify_clauses<Decomposition | null>(inner, [
                    match_or((left, right) => {
                        const vL = freshVar()
                        const vR = freshVar()
                        const tmpL = freshVar()
                        const tmpR = freshVar()
                        const newCtx = mkMapIter([
                            ...entries.filter(([eid]) => eid !== id),
                            [vL.id, ml(not(left))],
                            [vR.id, ml(not(right))]
                        ])
                        return {
                            ctx: newCtx,
                            changed: true,
                            wrap: (body: Ast) => flapp(
                                la(vL, ml(not(left)), la(vR, ml(not(right)), body)),
                                noti(left, la(tmpL, ml(left), note(or(left, right), ov(id), oril(left, right, ov(tmpL.id))))),
                                noti(right, la(tmpR, ml(right), note(or(left, right), ov(id), orir(left, right, ov(tmpR.id)))))
                            )
                        }
                    })
                ], () => null)
            )
        ], () => null)
        if (negOrResult !== null) return negOrResult

        // Double negation: a: ml(~~A) → v: ml(A)  (classical, via DN)
        // Proof: dn(A, ov(a))
        const dnResult = unify_clauses<Decomposition | null>(formula, [
            match_not((inner) =>
                unify_clauses<Decomposition | null>(inner, [
                    match_not((a) => {
                        const v = freshVar()
                        const newCtx = mkMapIter([
                            ...entries.filter(([eid]) => eid !== id),
                            [v.id, ml(a)]
                        ])
                        return {
                            ctx: newCtx,
                            changed: true,
                            wrap: (body: Ast) => flapp(
                                la(v, ml(a), body),
                                dn(a, ov(id))
                            )
                        }
                    })
                ], () => null)
            )
        ], () => null)
        if (dnResult !== null) return dnResult
    }

    return { ctx, changed: false, wrap: (b) => b }
}

// Find and instantiate ONE universal with ONE term.
// Returns changed=false if nothing new to instantiate.
// Keeps the universal in context (can be re-instantiated with different terms).
function instantiateOneUniversal(ctx: Ctx, terms: Variable[], generated: Set<string>): Decomposition {
    const entries = ctxEntries(ctx)

    for (const [aId, aType] of entries) {
        if (!ml_wrapped(aType)) continue
        const formula = unwrap_ml(aType)
        const result = unify_clauses<Decomposition | null>(formula, [
            match_forall((v, body) => {
                const phi = la(v, i, body)
                for (const t of terms) {
                    const instance = possibly_beta_reduce(phi, t)
                    const instanceType = ml(instance)
                    const instanceKey = canonicalSerialize(instanceType)
                    if (generated.has(instanceKey)) continue
                    if (goalInAssumptions(ctx, instanceType)) { generated.add(instanceKey); continue }
                    generated.add(instanceKey)
                    const vInst = freshVar()
                    return {
                        ctx: mkMapIter([...entries, [vInst.id, instanceType]]),
                        changed: true,
                        wrap: (body: Ast) => flapp(
                            la(vInst, instanceType, body),
                            foralle(phi, t, ov(aId))
                        )
                    }
                }
                return null
            })
        ], () => null)
        if (result !== null) return result
    }

    return { ctx, changed: false, wrap: (b) => b }
}

// Try to prove a goal using ONLY closure, conjunction introduction, and
// alpha-equivalent existential conversion (zero depth).
// Used by forward modus ponens to check if an implication's antecedent is fully satisfied.
function tryProveFromCtx(ctx: Ctx, goal: Ast): Ast | null {
    // Closure: goal is directly in ctx
    for (const [id, type] of ctxEntries(ctx)) {
        if (syntactic_equality(type, goal)) return ov(id)
    }
    if (!ml_wrapped(goal)) return null
    const formula = unwrap_ml(goal)

    // Conjunction introduction: goal is ml(A & B)
    const conjResult = unify_clauses<Ast | null>(formula, [
        match_and((left, right) => {
            const lp = tryProveFromCtx(ctx, ml(left))
            if (lp === null) return null
            const rp = tryProveFromCtx(ctx, ml(right))
            if (rp === null) return null
            return andi(left, right, lp, rp)
        })
    ], () => null)
    if (conjResult !== null) return conjResult

    // Implication: goal is ml(A → B)
    // Case 1 (trivial): B already provable from ctx → impi(A, B, λ_.bProof)
    // Case 2 (vacuous): ~A in ctx → impi(A, B, λa. dn(B, noti(~B, λ_. note(A, ~A, a))))
    const impResult = unify_clauses<Ast | null>(formula, [
        match_imp((left, right) => {
            // Case 1: B provable from context (trivial implication)
            const bProof = tryProveFromCtx(ctx, ml(right))
            if (bProof !== null) {
                const dummy = freshVar()
                return impi(left, right, la(dummy, ml(left), bProof))
            }
            // Case 2: ~A in context (vacuous implication via DN+noti+note)
            for (const [negId, negType] of ctxEntries(ctx)) {
                if (syntactic_equality(negType, ml(not(left)))) {
                    const vA = freshVar()
                    const vNotB = freshVar()
                    return impi(left, right, la(vA, ml(left),
                        dn(right, noti(not(right), la(vNotB, ml(not(right)),
                            note(left, ov(negId), ov(vA.id))
                        )))
                    ))
                }
            }
            return null
        })
    ], () => null)
    if (impResult !== null) return impResult

    // Alpha-equivalent existential conversion: ∃y.Q(y) in ctx → ∃z.P(z) goal
    // Constructs: existse(ctxPhi, goalFormula, ctxProof, λw.λv. existsi(goalPhi, w, v))
    // Valid because Q(w) and P(w) are syntactically equal after instantiation with same witness.
    return unify_clauses<Ast | null>(formula, [
        match_exists((goalV, goalBody) => {
            const goalPhi = la(goalV, i, goalBody)
            for (const [id, type] of ctxEntries(ctx)) {
                if (syntactic_equality(type, goal)) continue // already handled by closure
                if (!ml_wrapped(type)) continue
                if (!alphaEqual(type, goal)) continue // not alpha-equivalent
                const ctxFormula = unwrap_ml(type)
                const result = unify_clauses<Ast | null>(ctxFormula, [
                    match_exists((ctxV, ctxBody) => {
                        const ctxPhi = la(ctxV, i, ctxBody)
                        const w = freshVar()
                        const vP = freshVar()
                        const ctxInstance = possibly_beta_reduce(ctxPhi, w)
                        const goalInstance = possibly_beta_reduce(goalPhi, w)
                        // After instantiation with same fresh variable, must be syntactically equal
                        if (!syntactic_equality(ml(ctxInstance), ml(goalInstance))) return null
                        return existse(ctxPhi, formula, ov(id),
                            la(w, i, la(vP, ml(ctxInstance),
                                existsi(goalPhi, w, ov(vP.id)))))
                    })
                ], () => null)
                if (result !== null) return result
            }
            return null
        })
    ], () => null)
}

// Forward modus ponens: find ONE implication whose antecedent is fully satisfied by ctx.
// Removes the implication and adds the consequent to ctx.
function forwardOneMp(ctx: Ctx): Decomposition {
    const entries = ctxEntries(ctx)
    for (const [impId, impType] of entries) {
        if (!ml_wrapped(impType)) continue
        const formula = unwrap_ml(impType)
        const result = unify_clauses<Decomposition | null>(formula, [
            match_imp((left, right) => {
                const consequent = ml(right)
                if (goalInAssumptions(ctx, consequent)) return null // already derived
                const antProof = tryProveFromCtx(ctx, ml(left))
                if (antProof === null) return null
                const vB = freshVar()
                const remaining = entries.filter(([id]) => id !== impId)
                return {
                    ctx: mkMapIter([...remaining, [vB.id, consequent]]),
                    changed: true,
                    wrap: (body: Ast) => flapp(
                        la(vB, consequent, body),
                        impe(left, right, ov(impId), antProof)
                    )
                }
            })
        ], () => null)
        if (result !== null) return result
    }
    return { ctx, changed: false, wrap: (b) => b }
}

// Saturate context to fixpoint: decompose all conjunctions/biconditionals + instantiate universals.
function saturateForward(ctx: Ctx, terms: Variable[]): Decomposition {
    let currentCtx = ctx
    const wrappers: ((body: Ast) => Ast)[] = []
    const generated = new Set<string>() // tracks universal instances to prevent re-generation after decomposition
    let changed = true
    let universalInstCount = 0
    const MAX_UNIVERSAL_INSTANCES = 100
    const MAX_MP_FIRINGS = 100
    let mpCount = 0
    while (changed) {
        changed = false
        if (Date.now() > proveDeadline) break

        const dec = decomposeOne(currentCtx)
        if (dec.changed) {
            currentCtx = dec.ctx
            wrappers.push(dec.wrap)
            changed = true
            continue
        }

        // Instantiate universals with available terms (zero depth cost)
        if (universalInstCount < MAX_UNIVERSAL_INSTANCES) {
            const inst = instantiateOneUniversal(currentCtx, terms, generated)
            if (inst.changed) {
                currentCtx = inst.ctx
                wrappers.push(inst.wrap)
                universalInstCount++
                changed = true
                continue
            }
        }

        // Forward modus ponens: fire implications whose antecedent is fully in ctx
        if (mpCount < MAX_MP_FIRINGS) {
            const mp = forwardOneMp(currentCtx)
            if (mp.changed) {
                currentCtx = mp.ctx
                wrappers.push(mp.wrap)
                mpCount++
                changed = true
                continue
            }
        }
    }

    if (wrappers.length === 0) {
        return { ctx: currentCtx, changed: false, wrap: (b) => b }
    }

    return {
        ctx: currentCtx,
        changed: true,
        wrap: (body: Ast) => {
            let result = body
            for (let i = wrappers.length - 1; i >= 0; i--) {
                result = wrappers[i](result)
            }
            return result
        }
    }
}

// ---------------------------------------------------------------------------
// Introduction rules (determined by the goal's main connective)
// ---------------------------------------------------------------------------
function tryIntro(ctx: Ctx, goal: Ast, depth: number, terms: Variable[]): Ast | null {
    const formula = unwrap_ml(goal)

    return unify_clauses<Ast | null>(formula, [
        // A & B → prove A, prove B
        match_and((left, right) => {
            const lp = prove(ctx, ml(left), depth - 1, terms)
            if (lp === null) return null
            const rp = prove(ctx, ml(right), depth - 1, terms)
            if (rp === null) return null
            return andi(left, right, lp, rp)
        }),

        // A → B → assume A, prove B
        match_imp((left, right) => {
            const v = freshVar()
            const newCtx = ctx.add(v.id, ml(left))
            const body = prove(newCtx, ml(right), depth - 1, terms)
            if (body === null) return null
            return impi(left, right, la(v, ml(left), body))
        }),

        // ~A → assume A, prove ⊥
        match_not((a) => {
            const v = freshVar()
            const newCtx = ctx.add(v.id, ml(a))
            const body = prove(newCtx, ml(absurd), depth - 1, terms)
            if (body === null) return null
            return noti(a, la(v, ml(a), body))
        }),

        // A ∨ B → try left disjunct, then right
        // Heuristic: if one disjunct is directly in assumptions, try it first
        match_or((left, right) => {
            const leftDirect = goalInAssumptions(ctx, ml(left))
            const rightDirect = goalInAssumptions(ctx, ml(right))
            if (rightDirect && !leftDirect) {
                const rp = prove(ctx, ml(right), depth - 1, terms)
                if (rp !== null) return orir(left, right, rp)
                const lp = prove(ctx, ml(left), depth - 1, terms)
                if (lp !== null) return oril(left, right, lp)
            } else {
                const lp = prove(ctx, ml(left), depth - 1, terms)
                if (lp !== null) return oril(left, right, lp)
                const rp = prove(ctx, ml(right), depth - 1, terms)
                if (rp !== null) return orir(left, right, rp)
            }
            return null
        }),

        // A ↔ B → assume A prove B, assume B prove A (fused dfr+andi+impi: 1 depth)
        match_iff((left, right) => {
            const vLR = freshVar()
            const ctxLR = ctx.add(vLR.id, ml(left))
            const lrBody = prove(ctxLR, ml(right), depth - 1, terms)
            if (lrBody === null) return null
            const vRL = freshVar()
            const ctxRL = ctx.add(vRL.id, ml(right))
            const rlBody = prove(ctxRL, ml(left), depth - 1, terms)
            if (rlBody === null) return null
            return dfr(left, right, andi(
                imp(left, right), imp(right, left),
                impi(left, right, la(vLR, ml(left), lrBody)),
                impi(right, left, la(vRL, ml(right), rlBody))
            ))
        }),

        // ∀x.P(x) → introduce fresh eigenvariable, prove P(freshV)
        match_forall((v, body) => {
            const phi = la(v, i, body)
            const freshV = freshVar()
            const instance = possibly_beta_reduce(phi, freshV)
            const newTerms = [...terms, freshV]
            const sub = prove(ctx, ml(instance), depth - 1, newTerms)
            if (sub === null) return null
            return foralli(phi, la(freshV, i, sub))
        }),

        // ∃x.P(x) → find a witness term t, prove P(t)
        match_exists((v, body) => {
            const phi = la(v, i, body)
            for (let ti = terms.length - 1; ti >= 0; ti--) {
                const t = terms[ti]
                const instance = possibly_beta_reduce(phi, t)
                const sub = prove(ctx, ml(instance), depth - 1, terms)
                if (sub !== null) return existsi(phi, t, sub)
            }
            return null
        }),

        // ⊥ → no intro rule (must come from elimination)
        match_absurd(() => null),

    ], () => null) // atomic or no intro rule
}

// ---------------------------------------------------------------------------
// Impe antecedent feasibility: skip conjunction antecedents with missing atoms
// ---------------------------------------------------------------------------
// If an implication's antecedent is a conjunction tree, check that ALL leaf
// atoms are present in context. If any leaf is missing, the antecedent can't
// be proved by andi alone, so skip the impe — forward MP will handle it when
// the missing atoms become available in recursive calls (inside noti/ore/etc).
function conjLeavesInCtx(ctx: Ctx, formula: Ast): boolean {
    const andResult = unify_clauses<boolean | null>(formula, [
        match_and((left, right) => conjLeavesInCtx(ctx, left) && conjLeavesInCtx(ctx, right))
    ], () => null)
    if (andResult !== null) return andResult
    return goalInAssumptions(ctx, ml(formula))
}

function shouldSkipImpe(ctx: Ctx, antecedent: Ast): boolean {
    // Only prune conjunction antecedents — non-conjunction antecedents
    // might need intro rules (oril, impi, etc.) that this check can't assess
    const isConj = unify_clauses<boolean>(antecedent, [
        match_and(() => true)
    ], () => false)
    if (!isConj) return false
    return !conjLeavesInCtx(ctx, antecedent)
}

// ---------------------------------------------------------------------------
// Elimination rules (determined by what's in the assumptions)
// ---------------------------------------------------------------------------

// Classify assumptions for priority ordering
type ElimCandidate =
    | { kind: 'note', aId: string, arg: Ast }
    | { kind: 'impe', aId: string, left: Ast, right: Ast, goalMatch: boolean }
    | { kind: 'ore',  aId: string, left: Ast, right: Ast }
    | { kind: 'foralle', aId: string, phi: Ast }
    | { kind: 'existse', aId: string, phi: Ast, productive: boolean }

function classifyElimCandidates(ctx: Ctx, goal: Ast): ElimCandidate[] {
    const candidates: ElimCandidate[] = []
    for (const [aId, aType] of ctxEntries(ctx)) {
        if (!ml_wrapped(aType)) continue
        const formula = unwrap_ml(aType)
        unify_clauses<void>(formula, [
            match_not((a) => { candidates.push({ kind: 'note', aId, arg: a }) }),
            match_imp((left, right) => {
                const goalMatch = !is_unification_error(unify(ml(right), goal))
                candidates.push({ kind: 'impe', aId, left, right, goalMatch })
            }),
            match_or((left, right) => { candidates.push({ kind: 'ore', aId, left, right }) }),
            match_forall((v, body) => {
                candidates.push({ kind: 'foralle', aId, phi: la(v, i, body) })
            }),
            match_exists((v, body) => {
                // Check if body is an implication with antecedent already in ctx.
                // If so, existse will produce an implication that forward MP can fire immediately.
                const productive = unify_clauses<boolean>(body, [
                    match_imp((left) => goalInAssumptions(ctx, ml(left)))
                ], () => false)
                candidates.push({ kind: 'existse', aId, phi: la(v, i, body), productive })
            }),
        ], () => undefined)
    }
    // Priority: goal-matching impe > note > existse(productive) > existse > [ore if goal=⊥] > impe > foralle > ore
    // When goal is ⊥, ore is promoted: case splits often unlock contradictions
    // Productive existse (body is implication with antecedent in ctx) tried first among existse
    const goalIsAbsurd = syntactic_equality(goal, ml(absurd))
    candidates.sort((a, b) => {
        const priority = (c: ElimCandidate) =>
            c.kind === 'impe' && c.goalMatch ? 0
            : c.kind === 'note' ? 1
            : c.kind === 'existse' && c.productive ? 2
            : c.kind === 'existse' ? 3
            : c.kind === 'ore' && goalIsAbsurd ? 4
            : c.kind === 'impe' ? 5
            : c.kind === 'foralle' ? 6
            : /* ore */ 7
        return priority(a) - priority(b)
    })
    return candidates
}

function tryElim(ctx: Ctx, goal: Ast, depth: number, terms: Variable[], skipNonMatchingImpe = false): Ast | null {
    const candidates = classifyElimCandidates(ctx, goal)
    const goalIsAbsurd = syntactic_equality(goal, ml(absurd))

    for (const c of candidates) {
        let result: Ast | null = null

        if (c.kind === 'note') {
            // ~A in assumptions + goal is ⊥ → prove A to get ⊥
            if (!goalIsAbsurd) continue
            const antProof = prove(ctx, ml(c.arg), depth - 1, terms)
            if (antProof !== null)
                result = note(c.arg, ov(c.aId), antProof)
        }

        else if (c.kind === 'impe') {
            // Skip non-goal-matching impe when DN was promoted and failed
            if (skipNonMatchingImpe && !c.goalMatch) continue
            // Skip conjunction antecedents with missing atoms — forward MP handles them later
            if (shouldSkipImpe(ctx, c.left)) continue
            // A → B in assumptions → prove A, get B, prove goal with B
            const ctxWithout = removeFromCtx(ctx, c.aId)
            const antProof = prove(ctxWithout, ml(c.left), depth - 1, terms)
            if (antProof !== null) {
                const v = freshVar()
                const ctxWithB = ctxWithout.add(v.id, ml(c.right))
                const goalProof = prove(ctxWithB, goal, depth - 1, terms)
                if (goalProof !== null)
                    result = flapp(
                        la(v, ml(c.right), goalProof),
                        impe(c.left, c.right, ov(c.aId), antProof)
                    )
            }
        }

        else if (c.kind === 'existse') {
            // Limit cascading existse (universal→existential feedback loops)
            if (existseDepth >= MAX_EXISTSE_PER_BRANCH) continue
            // ∃x.P(x) in assumptions → introduce fresh witness, add P(witness), prove goal
            const goalFormula = unwrap_ml(goal)
            const freshV = freshVar()
            const vP = freshVar()
            const instance = possibly_beta_reduce(c.phi, freshV)
            const ctxWithout = removeFromCtx(ctx, c.aId)
            const ctxExt = ctxWithout.add(vP.id, ml(instance))
            const newTerms = [...terms, freshV]
            existseDepth++
            const goalProof = prove(ctxExt, goal, depth - 1, newTerms)
            existseDepth--
            if (goalProof !== null) {
                result = existse(c.phi, goalFormula, ov(c.aId),
                    la(freshV, i, la(vP, ml(instance), goalProof)))
            }
        }

        else if (c.kind === 'foralle') {
            // For each term t, add P(t) to ctx, prove goal
            for (const t of terms) {
                    const instance = possibly_beta_reduce(c.phi, t)
                    if (goalInAssumptions(ctx, ml(instance))) continue
                    const vInst = freshVar()
                    const ctxExt = ctx.add(vInst.id, ml(instance))
                    const goalProof = prove(ctxExt, goal, depth - 1, terms)
                    if (goalProof !== null) {
                        result = flapp(
                            la(vInst, ml(instance), goalProof),
                            foralle(c.phi, t, ov(c.aId))
                        )
                        break
                    }
                }
        }

        else if (c.kind === 'ore') {
            // A ∨ B in assumptions → case split
            const goalFormula = unwrap_ml(goal)
            const ctxWithout = removeFromCtx(ctx, c.aId)
            const vL = freshVar()
            const vR = freshVar()
            const ctxLeft = ctxWithout.add(vL.id, ml(c.left))
            const ctxRight = ctxWithout.add(vR.id, ml(c.right))
            const leftProof = prove(ctxLeft, goal, depth - 1, terms)
            if (leftProof !== null) {
                const rightProof = prove(ctxRight, goal, depth - 1, terms)
                if (rightProof !== null)
                    result = ore(c.left, c.right, goalFormula, ov(c.aId),
                        la(vL, ml(c.left), leftProof),
                        la(vR, ml(c.right), rightProof))
            }
        }

        if (result !== null) return result
    }

    return null
}


// ---------------------------------------------------------------------------
// Double negation elimination (classical reasoning, last resort)
// ---------------------------------------------------------------------------
function tryDn(ctx: Ctx, goal: Ast, depth: number, terms: Variable[]): Ast | null {
    const goalFormula = unwrap_ml(goal)
    // Guard: don't apply DN if goal is ⊥ (pointless) or already ~~X
    if (syntactic_equality(goalFormula, absurd)) return null
    const isDoubleNeg = unify_clauses<boolean>(goalFormula, [
        match_not((inner) => {
            const innerIsNeg = unify_clauses<boolean>(inner, [
                match_not(() => true)
            ], () => false)
            return innerIsNeg
        })
    ], () => false)
    if (isDoubleNeg) return null

    const nnGoal = ml(not(not(goalFormula)))
    const sub = prove(ctx, nnGoal, depth - 1, terms)
    if (sub === null) return null
    return dn(goalFormula, sub)
}
