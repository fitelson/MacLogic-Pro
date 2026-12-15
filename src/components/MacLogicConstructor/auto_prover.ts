import { Sequent } from 'coastline/src/construction/sequent'
import { Ast, Variable, GeneratedVariable, Application, Constant, Lambda } from 'coastline/src/lambda_pi/ast'
import { Ctx } from 'coastline/src/logical_framework/ctx'
import { ov, iv, la, flapp } from 'coastline/src/lambda_pi/shorthands'
import { syntactic_equality } from 'coastline/src/lambda_pi/syntactic_equality'
import { introduce_ctx } from 'coastline/src/logical_framework/introduce_ctx'
import {
    ml, absurd, and, or, imp, not, i,
    andi, impi, noti, oril, orir,
    andel, ander, impe, note, ore,
    dn, dfl, dfr,
    foralli, foralle, existsi, existse
} from './maclogic_shorthands'
import { ast_to_proof, ProofLine } from './linear_proof2'
import { separate_sequent_from_individuals_and_predicates } from './construction_interaction'
import { next_indexed_variable_in_sequent } from 'coastline/src/construction/next_indexed_variable_in_sequent'
import { assert_linear_proof_is_valid } from './assert_linear_proof_is_valid'
import { substitute } from 'coastline/src/lambda_pi/substitute'

// ---------------------------------------------------------------------------
// Timeout mechanism (prevents blocking the main thread)
// ---------------------------------------------------------------------------
let proveDeadline = 0
let timedOut = false

function isTimeExceeded(): boolean {
    if (timedOut) return true
    if (Date.now() > proveDeadline) {
        timedOut = true
        return true
    }
    return false
}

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

function isFreshVar(v: Variable): boolean {
    return v instanceof GeneratedVariable && v.base_id === '' && v.index >= varCounterBase
}

// ---------------------------------------------------------------------------
// Direct structural AST helpers (avoids Coastline unification overhead)
// ---------------------------------------------------------------------------
type FormulaKind = 'atom' | 'absurd' | 'not' | 'and' | 'or' | 'imp' | 'iff' | 'forall' | 'exists'

interface FormulaInfo {
    readonly formula: Ast
    readonly kind: FormulaKind
    readonly exactKey: string
    readonly hasFresh: boolean
    readonly canonNoFresh: string
    readonly arg1?: Ast
    readonly arg2?: Ast
    readonly phi?: Lambda
    readonly negArgKey?: string
    readonly rightKey?: string
}

interface Entry extends FormulaInfo {
    readonly id: string
}

function isMlAst(ast: Ast): boolean {
    return ast instanceof Application && ast.head instanceof Constant && ast.head.id === 'ml'
}

function unwrapMlAst(ast: Ast): Ast {
    return (ast as Application).arg
}

function isIndividualType(ast: Ast): boolean {
    return ast instanceof Constant && ast.id === 'i'
}

function astEq(a: Ast, b: Ast): boolean {
    if (a === b) return true
    if (a instanceof Variable) return b instanceof Variable && a.id === b.id
    if (a instanceof Constant) return b instanceof Constant && a.id === b.id
    if (a instanceof Application) {
        return b instanceof Application && astEq(a.head, b.head) && astEq(a.arg, b.arg)
    }
    if (a instanceof Lambda) {
        return b instanceof Lambda && a.bound.id === b.bound.id && astEq(a.type, b.type) && astEq(a.scope, b.scope)
    }
    return syntactic_equality(a, b)
}

// Fast variable-for-variable substitution preserving beta-normal form and subtree sharing
function substVar(subId: string, withVar: Variable, ast: Ast): Ast {
    if (ast instanceof Variable) {
        return ast.id === subId ? withVar : ast
    }
    if (ast instanceof Constant) return ast
    if (ast instanceof Application) {
        const nh = substVar(subId, withVar, ast.head)
        const na = substVar(subId, withVar, ast.arg)
        return nh === ast.head && na === ast.arg ? ast : new Application(nh, na)
    }
    if (ast instanceof Lambda) {
        if (ast.bound.id === subId) return ast
        if (ast.bound.id === withVar.id || !(ast.type instanceof Constant)) {
            return substitute(ov(subId), withVar, ast)
        }
        const ns = substVar(subId, withVar, ast.scope)
        return ns === ast.scope ? ast : new Lambda(ast.bound, ast.type, ns)
    }
    return substitute(ov(subId), withVar, ast)
}

function instantiateQuantifier(phi: Lambda, term: Variable): Ast {
    if (phi.bound.id === term.id) return phi.scope
    return substVar(phi.bound.id, term, phi.scope)
}

function exactSerialize(ast: Ast): string {
    if (ast instanceof Variable) return `v:${ast.id}`
    if (ast instanceof Constant) return `c:${ast.id}`
    if (ast instanceof Application) return `(${exactSerialize(ast.head)}@${exactSerialize(ast.arg)})`
    if (ast instanceof Lambda) return `L:${ast.bound.id}:${exactSerialize(ast.type)}.${exactSerialize(ast.scope)}`
    return '?'
}

function astHasFresh(ast: Ast): boolean {
    if (ast instanceof Variable) return isFreshVar(ast)
    if (ast instanceof Constant) return false
    if (ast instanceof Application) return astHasFresh(ast.head) || astHasFresh(ast.arg)
    if (ast instanceof Lambda) return astHasFresh(ast.scope)
    return false
}

// Fresh-variable-normalizing serialization that preserves ordinary binder names.
// Preserving binder names avoids false negative-cache collisions between alpha-equivalent
// formulas (e.g. ∀xFx vs ∀yFy) when exact syntactic matching is used for antecedents.
function canonicalSerialize(ast: Ast, freshMap?: Map<string, number>): string {
    if (ast instanceof Variable) {
        if (freshMap !== undefined && isFreshVar(ast)) {
            let freshIdx = freshMap.get(ast.id)
            if (freshIdx === undefined) {
                freshIdx = freshMap.size
                freshMap.set(ast.id, freshIdx)
            }
            return `~${freshIdx}`
        }
        return ast.id
    }
    if (ast instanceof Constant) return `c:${ast.id}`
    if (ast instanceof Application) {
        return `(${canonicalSerialize(ast.head, freshMap)}@${canonicalSerialize(ast.arg, freshMap)})`
    }
    if (ast instanceof Lambda) {
        return `L:${ast.bound.id}:${canonicalSerialize(ast.type, freshMap)}.${canonicalSerialize(ast.scope, freshMap)}`
    }
    return '?'
}

function classifyFormula(formula: Ast): { kind: FormulaKind, arg1?: Ast, arg2?: Ast, phi?: Lambda } {
    if (formula instanceof Constant) {
        if (formula.id === 'absurd') return { kind: 'absurd' }
        return { kind: 'atom' }
    }
    if (formula instanceof Application) {
        const head = formula.head
        if (head instanceof Constant) {
            if (head.id === 'not') return { kind: 'not', arg1: formula.arg }
            if (head.id === 'forall' && formula.arg instanceof Lambda) {
                return { kind: 'forall', phi: formula.arg }
            }
            if (head.id === 'exists' && formula.arg instanceof Lambda) {
                return { kind: 'exists', phi: formula.arg }
            }
            return { kind: 'atom' }
        }
        if (head instanceof Application && head.head instanceof Constant) {
            const op = head.head.id
            if (op === 'and' || op === 'or' || op === 'imp' || op === 'iff') {
                return { kind: op, arg1: head.arg, arg2: formula.arg }
            }
        }
    }
    return { kind: 'atom' }
}

function mkFormulaInfo(formula: Ast): FormulaInfo {
    const { kind, arg1, arg2, phi } = classifyFormula(formula)
    let exactKey: string
    let negArgKey: string | undefined
    let rightKey: string | undefined
    if (kind === 'not' && arg1 !== undefined) {
        negArgKey = exactSerialize(arg1)
        exactKey = `(c:not@${negArgKey})`
    } else if (kind === 'imp' && arg1 !== undefined && arg2 !== undefined) {
        rightKey = exactSerialize(arg2)
        exactKey = `((c:imp@${exactSerialize(arg1)})@${rightKey})`
    } else {
        exactKey = exactSerialize(formula)
    }
    const hasFresh = astHasFresh(formula)
    const canonNoFresh = hasFresh ? '' : canonicalSerialize(formula)
    return { formula, kind, exactKey, hasFresh, canonNoFresh, arg1, arg2, phi, negArgKey, rightKey }
}

function mkEntry(id: string, formula: Ast): Entry {
    const info = mkFormulaInfo(formula)
    return { id, ...info }
}

const ABSURD_GOAL: FormulaInfo = {
    formula: absurd,
    kind: 'absurd',
    exactKey: exactSerialize(absurd),
    hasFresh: false,
    canonNoFresh: canonicalSerialize(absurd)
}

// ---------------------------------------------------------------------------
// Context helpers (iterative to avoid stack overflow from recursive coastline)
// ---------------------------------------------------------------------------
function ctxEntries(ctx: Ctx): [string, Ast][] {
    const entries: [string, Ast][] = []
    let current: Ctx = ctx
    while (!current.is_empty()) {
        entries.push(current.head())
        current = current.tail()
    }
    return entries.reverse() // match mk_map order: oldest first
}

function hasExactKey(entries: Entry[], key: string): boolean {
    for (let j = 0; j < entries.length; j++) {
        if (entries[j].exactKey === key) return true
    }
    return false
}

function findExactKey(entries: Entry[], key: string): string | null {
    for (let j = 0; j < entries.length; j++) {
        if (entries[j].exactKey === key) return entries[j].id
    }
    return null
}

function removeEntryById(entries: Entry[], id: string): Entry[] {
    const result: Entry[] = []
    for (let j = 0; j < entries.length; j++) {
        if (entries[j].id !== id) result.push(entries[j])
    }
    return result
}

// ---------------------------------------------------------------------------
// Alpha-equivalence: compare ASTs up to bound variable renaming
// ---------------------------------------------------------------------------
function alphaEqual(a: Ast, b: Ast): boolean {
    return alphaEqRec(a, b, [], [])
}

function alphaEqRec(a: Ast, b: Ast, aStack: string[], bStack: string[]): boolean {
    if (a === b && aStack.length === 0) return true
    if (a instanceof Variable && b instanceof Variable) {
        const aIdx = aStack.lastIndexOf(a.id)
        const bIdx = bStack.lastIndexOf(b.id)
        if (aIdx >= 0 || bIdx >= 0) return aIdx === bIdx
        return a.id === b.id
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
    return false
}

// ---------------------------------------------------------------------------
// Negative result cache: skip known-failed (context, goal) pairs
// ---------------------------------------------------------------------------
const failCache = new Map<string, number>()

// The call budget bounds the number of `prove` calls, not memory: each failed state stores a full
// serialization of its context, which can be several KB for a saturated first-order context.
// Past either cap no new state is cached (known states are still updated), so a long 30/60 s search
// cannot exhaust the worker's memory. The search stays correct; it only loses some cache hits.
export const FAIL_CACHE_MAX_ENTRIES = 200_000
export const FAIL_CACHE_MAX_KEY_CHARS = 64_000_000
let failCacheMaxEntries = FAIL_CACHE_MAX_ENTRIES
let failCacheKeyChars = 0

/** Size of the negative cache left by the most recent `autoProve` call (for tests and diagnostics). */
export function autoProverCacheStats(): { entries: number, keyChars: number } {
    return { entries: failCache.size, keyChars: failCacheKeyChars }
}

function proveKey(entries: Entry[], goal: FormulaInfo, terms: Variable[], universalHitLimit: boolean): string {
    let anyFresh = goal.hasFresh
    if (!anyFresh) {
        for (let j = 0; j < entries.length; j++) {
            if (entries[j].hasFresh) { anyFresh = true; break }
        }
    }
    if (!anyFresh) {
        for (let j = 0; j < terms.length; j++) {
            if (isFreshVar(terms[j])) { anyFresh = true; break }
        }
    }

    const fm = anyFresh ? new Map<string, number>() : undefined
    const types = new Array<string>(entries.length)
    for (let j = 0; j < entries.length; j++) {
        const e = entries[j]
        types[j] = e.hasFresh ? canonicalSerialize(e.formula, fm) : e.canonNoFresh
    }
    types.sort()

    const goalStr = goal.hasFresh ? canonicalSerialize(goal.formula, fm) : goal.canonNoFresh

    const termIds = new Array<string>(terms.length)
    for (let j = 0; j < terms.length; j++) {
        const t = terms[j]
        if (fm !== undefined && isFreshVar(t)) {
            let fi = fm.get(t.id)
            if (fi === undefined) {
                fi = fm.size
                fm.set(t.id, fi)
            }
            termIds[j] = `~${fi}`
        } else {
            termIds[j] = t.id
        }
    }
    termIds.sort()

    const ulSuffix = universalHitLimit ? '|ul=1' : ''
    return `${termIds.join(';')}#${types.join(',')}|-${goalStr}|ed=${existseDepth}${ulSuffix}`
}

function cacheFailure(key: string, depth: number): null {
    if (!timedOut && proveCallCount <= PROVE_CALL_BUDGET) {
        const prev = failCache.get(key)
        if (prev === undefined) {
            if (failCache.size < failCacheMaxEntries && failCacheKeyChars + key.length <= FAIL_CACHE_MAX_KEY_CHARS) {
                failCache.set(key, depth)
                failCacheKeyChars += key.length
            }
        } else if (depth > prev) {
            failCache.set(key, depth)
        }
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
            const idx = parseInt(ast.id.substring(2), 10)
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

function generateFriendlyNames(used: Set<string>, count: number): string[] {
    const names: string[] = []
    for (let primes = 0; names.length < count; primes++) {
        const suffix = '\''.repeat(primes)
        for (const base of FRIENDLY_NAMES) {
            const candidate = `${base}${suffix}`
            if (!used.has(candidate)) {
                names.push(candidate)
                if (names.length >= count) break
            }
        }
    }
    return names
}

function renameEigenVars(proof: ProofLine[], problemCtx: Ctx, base: number): ProofLine[] {
    const eigenIds = new Set<string>()
    for (const line of proof) {
        collectEigenVarIds(line.statement, base, eigenIds)
    }
    if (eigenIds.size === 0) return proof

    const usedNames = new Set<string>()
    for (const [id, type] of ctxEntries(problemCtx)) {
        if (isIndividualType(type)) usedNames.add(id)
    }

    const sortedIds = [...eigenIds].sort((a, b) =>
        parseInt(a.substring(2), 10) - parseInt(b.substring(2), 10)
    )
    const friendlyNames = generateFriendlyNames(usedNames, sortedIds.length)

    let result = proof
    for (let idx = 0; idx < sortedIds.length; idx++) {
        const eigenVar = iv(parseInt(sortedIds[idx].substring(2), 10))
        const friendly = ov(friendlyNames[idx])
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

export interface AutoProveOptions {
    /** Upper bound on negative-cache entries; defaults to FAIL_CACHE_MAX_ENTRIES. */
    maxFailCacheEntries?: number
}

export function autoProve(inputSequent: Sequent, timeoutMs = 5000, options: AutoProveOptions = {}): ProofLine[] | null {
    if (proveInProgress) {
        throw new Error('autoProve is not reentrant: a proof search is already in progress')
    }
    proveInProgress = true
    try {
        const separated = separate_sequent_from_individuals_and_predicates(inputSequent)
        let problemCtx = separated[0]
        const mainSequent = separated[1]
        failCache.clear()
        failCacheKeyChars = 0
        failCacheMaxEntries = Math.max(0, options.maxFailCacheEntries ?? FAIL_CACHE_MAX_ENTRIES)

        varCounterBase = next_indexed_variable_in_sequent(mainSequent).get_index() + 100

        const problemCtxEntries = ctxEntries(problemCtx)
        const initialTerms: Variable[] = problemCtxEntries
            .filter(([, type]) => isIndividualType(type))
            .map(([id]) => ov(id))

        if (initialTerms.length === 0) {
            const hasPredicates = problemCtxEntries.some(([, type]) => !isIndividualType(type))
            if (hasPredicates) {
                const defaultIndividual = iv(varCounterBase - 1)
                problemCtx = problemCtx.add(defaultIndividual.id, i)
                initialTerms.push(defaultIndividual)
            }
        }

        const initialEntries: Entry[] = []
        for (const [id, type] of ctxEntries(mainSequent.assumptions)) {
            if (isMlAst(type)) {
                initialEntries.push(mkEntry(id, unwrapMlAst(type)))
            }
        }
        const initialGoal = mkFormulaInfo(unwrapMlAst(mainSequent.conclusion))

        const startTime = Date.now()
        proveCallCount = 0
        timedOut = false
        proveDeadline = startTime + timeoutMs

        for (let depth = 1; depth <= MAX_DEPTH; depth++) {
            if (isTimeExceeded()) break
            varCounter = varCounterBase
            existseDepth = 0
            const proofBody = prove(initialEntries, initialGoal, depth, initialTerms, false, false)
            if (proofBody !== null) {
                const withPremises = introduce_ctx(mainSequent.assumptions, proofBody)
                const fullProof = introduce_ctx(problemCtx, withPremises)
                try {
                    const linearProof = ast_to_proof(fullProof, mainSequent)
                    assert_linear_proof_is_valid(linearProof, mainSequent)
                    return renameEigenVars(linearProof, problemCtx, varCounterBase - 1)
                } catch (err) {
                    // The search produced a proof term that the linearizer or the validator rejects. That is
                    // a defect in one of them, not "no proof": say so instead of silently reporting failure.
                    console.error(`[auto-prover] proof found at depth ${depth} was rejected by the proof validator:`, err)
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
// Fast contradiction check (handles both goal = ⊥ and latent contradiction)
// ---------------------------------------------------------------------------
function findContradiction(entries: Entry[]): { negId: string, posId: string, arg: Ast } | null {
    const n = entries.length
    if (n < 2) return null
    if (n <= 12) {
        for (let j = 0; j < n; j++) {
            const e = entries[j]
            if (e.kind !== 'not') continue
            const targetKey = e.negArgKey!
            for (let k = 0; k < n; k++) {
                if (entries[k].exactKey === targetKey) {
                    return { negId: e.id, posId: entries[k].id, arg: e.arg1! }
                }
            }
        }
        return null
    }
    // O(N) hash lookup for larger contexts
    let hasNeg = false
    for (let j = 0; j < n; j++) {
        if (entries[j].kind === 'not') { hasNeg = true; break }
    }
    if (!hasNeg) return null
    const keyToId = new Map<string, string>()
    for (let j = 0; j < n; j++) {
        const e = entries[j]
        if (!keyToId.has(e.exactKey)) keyToId.set(e.exactKey, e.id)
    }
    for (let j = 0; j < n; j++) {
        const e = entries[j]
        if (e.kind !== 'not') continue
        const posId = keyToId.get(e.negArgKey!)
        if (posId !== undefined) {
            return { negId: e.id, posId, arg: e.arg1! }
        }
    }
    return null
}

// Check if a newly added single entry could trigger forward saturation on an already-saturated context
function isDecomposableEntry(e: Entry): boolean {
    if (e.kind === 'and' || e.kind === 'iff') return true
    if (e.kind === 'not' && e.arg1 !== undefined) {
        const inner = classifyFormula(e.arg1)
        return inner.kind === 'or' || inner.kind === 'not'
    }
    return false
}

function canTriggerSaturationOnAdd(added: Entry, existing: Entry[], termsLen: number): boolean {
    if (isDecomposableEntry(added)) return true
    if (added.kind === 'forall' && termsLen > 0) return true
    if (added.kind === 'imp') return true
    for (let j = 0; j < existing.length; j++) {
        if (existing[j].kind === 'imp') return true
    }
    return false
}

function hasAnyForall(entries: Entry[]): boolean {
    for (let j = 0; j < entries.length; j++) {
        if (entries[j].kind === 'forall') return true
    }
    return false
}

// ---------------------------------------------------------------------------
// Core recursive proof search
// ---------------------------------------------------------------------------
function prove(
    entries: Entry[],
    goal: FormulaInfo,
    depth: number,
    terms: Variable[],
    ctxSaturated: boolean,
    universalHitLimit: boolean
): Ast | null {
    if (timedOut || proveCallCount >= PROVE_CALL_BUDGET) return null
    proveCallCount++
    if ((proveCallCount & 255) === 0 && isTimeExceeded()) return null

    // 1. Closure: goal exactly matches an assumption (zero cost, works at any depth)
    const directId = findExactKey(entries, goal.exactKey)
    if (directId !== null) return ov(directId)

    // 2 & 2b. Contradiction (goal = ⊥) or latent contradiction (goal ≠ ⊥)
    const goalIsAbsurd = goal.kind === 'absurd'
    const contra = findContradiction(entries)
    if (contra !== null) {
        if (goalIsAbsurd) {
            return note(contra.arg, ov(contra.negId), ov(contra.posId))
        }
        const vNotG = freshVar()
        return dn(goal.formula,
            noti(not(goal.formula), la(vNotG, ml(not(goal.formula)),
                note(contra.arg, ov(contra.negId), ov(contra.posId))
            ))
        )
    }

    // Depth guard: no more recursive rules below this point
    if (depth <= 0) return null

    // Check negative cache: skip known-failed (context, goal) pairs
    const key = proveKey(entries, goal, terms, universalHitLimit)
    const cachedDepth = failCache.get(key)
    if (cachedDepth !== undefined && cachedDepth >= depth) return null

    // 3. Forward saturation: decompose conjunctions/biconditionals + instantiate universals (no depth cost)
    let effectiveEntries = entries
    let wrapSat: (body: Ast) => Ast = (b) => b
    let satHitUniversalLimit = universalHitLimit
    let satReusable = ctxSaturated

    if (!ctxSaturated) {
        const sat = saturateForward(entries, terms)
        if (timedOut) return null
        satHitUniversalLimit = sat.hitUniversalLimit
        satReusable = sat.reusable
        if (sat.changed) {
            effectiveEntries = sat.entries
            wrapSat = sat.wrap

            // Re-check closure on saturated ctx
            const satDirectId = findExactKey(effectiveEntries, goal.exactKey)
            if (satDirectId !== null) return wrapSat(ov(satDirectId))

            // Re-check contradiction on saturated ctx
            const satContra = findContradiction(effectiveEntries)
            if (satContra !== null) {
                if (goalIsAbsurd) {
                    return wrapSat(note(satContra.arg, ov(satContra.negId), ov(satContra.posId)))
                }
                const vNotG = freshVar()
                return wrapSat(dn(goal.formula,
                    noti(not(goal.formula), la(vNotG, ml(not(goal.formula)),
                        note(satContra.arg, ov(satContra.negId), ov(satContra.posId))
                    ))
                ))
            }
        }
    }

    // 4. If goal is ∃x.∀y... with no quick witness, try DN first.
    let dnTriedEarly = false
    if (goal.kind === 'exists' && goal.phi !== undefined && terms.length > 0) {
        const phi = goal.phi
        let allUniversal = true
        for (let ti = 0; ti < terms.length; ti++) {
            const instance = instantiateQuantifier(phi, terms[ti])
            if (!(instance instanceof Application && instance.head instanceof Constant && instance.head.id === 'forall')) {
                allUniversal = false
                break
            }
        }
        if (allUniversal) {
            let quickWitness = false
            for (let ti = terms.length - 1; ti >= 0; ti--) {
                const instance = instantiateQuantifier(phi, terms[ti])
                if (tryProveFromCtx(effectiveEntries, instance) !== null) {
                    quickWitness = true
                    break
                }
            }
            if (!quickWitness) {
                const dnResult = tryDn(effectiveEntries, goal, depth, terms, satReusable, satHitUniversalLimit)
                if (dnResult !== null) return wrapSat(dnResult)
                dnTriedEarly = true
            }
        }
    }

    // 5. Introduction rules (goal-directed)
    const introResult = tryIntro(effectiveEntries, goal, depth, terms, satReusable, satHitUniversalLimit)
    if (introResult !== null) return wrapSat(introResult)

    // 5b. Try DN before elimination when no implication's consequent matches the goal.
    let skipNonMatchingImpe = false
    if (!dnTriedEarly && !goalIsAbsurd) {
        let hasGoalMatchingImpe = false
        for (let j = 0; j < effectiveEntries.length; j++) {
            const e = effectiveEntries[j]
            if (e.kind === 'imp' && e.rightKey === goal.exactKey) {
                hasGoalMatchingImpe = true
                break
            }
        }
        if (!hasGoalMatchingImpe) {
            const dnResult = tryDn(effectiveEntries, goal, depth, terms, satReusable, satHitUniversalLimit)
            if (dnResult !== null) return wrapSat(dnResult)
            dnTriedEarly = true
            skipNonMatchingImpe = true
        }
    }

    // 6. Elimination rules (assumption-directed, may branch)
    const elimResult = tryElim(effectiveEntries, goal, depth, terms, skipNonMatchingImpe, satReusable, satHitUniversalLimit)
    if (elimResult !== null) return wrapSat(elimResult)

    // 7. Double negation elimination (classical last resort, skip if already tried)
    if (!dnTriedEarly) {
        const dnResult = tryDn(effectiveEntries, goal, depth, terms, satReusable, satHitUniversalLimit)
        if (dnResult !== null) return wrapSat(dnResult)
    }

    // All strategies exhausted — cache failure
    return cacheFailure(key, depth)
}

// ---------------------------------------------------------------------------
// Forward saturation: decompose conjunctions/biconditionals + instantiate universals + forward MP
// ---------------------------------------------------------------------------
interface SaturationResult {
    entries: Entry[]
    changed: boolean
    wrap: (body: Ast) => Ast
    hitUniversalLimit: boolean
    reusable: boolean
}

function tryProveFromCtx(entries: Entry[], formula: Ast, presentMap?: Map<string, string>): Ast | null {
    const fKey = exactSerialize(formula)
    if (presentMap !== undefined) {
        const id = presentMap.get(fKey)
        if (id !== undefined) return ov(id)
    } else {
        const id = findExactKey(entries, fKey)
        if (id !== null) return ov(id)
    }

    const cls = classifyFormula(formula)

    // Conjunction introduction
    if (cls.kind === 'and') {
        const lp = tryProveFromCtx(entries, cls.arg1!, presentMap)
        if (lp === null) return null
        const rp = tryProveFromCtx(entries, cls.arg2!, presentMap)
        if (rp === null) return null
        return andi(cls.arg1!, cls.arg2!, lp, rp)
    }

    // Implication: trivial (B provable) or vacuous (~A in ctx)
    if (cls.kind === 'imp') {
        const left = cls.arg1!
        const right = cls.arg2!
        const bProof = tryProveFromCtx(entries, right, presentMap)
        if (bProof !== null) {
            const dummy = freshVar()
            return impi(left, right, la(dummy, ml(left), bProof))
        }
        const leftKey = exactSerialize(left)
        for (let j = 0; j < entries.length; j++) {
            const e = entries[j]
            if (e.kind === 'not' && e.negArgKey === leftKey) {
                const vA = freshVar()
                const vNotB = freshVar()
                return impi(left, right, la(vA, ml(left),
                    dn(right, noti(not(right), la(vNotB, ml(not(right)),
                        note(left, ov(e.id), ov(vA.id))
                    )))
                ))
            }
        }
        return null
    }

    // Alpha-equivalent existential conversion: ∃y.Q(y) in ctx → ∃z.P(z)
    if (cls.kind === 'exists' && cls.phi !== undefined) {
        const goalPhi = cls.phi
        for (let j = 0; j < entries.length; j++) {
            const e = entries[j]
            if (e.kind !== 'exists' || e.phi === undefined) continue
            if (e.exactKey === fKey) continue
            if (!alphaEqual(e.formula, formula)) continue
            const ctxPhi = e.phi
            const w = freshVar()
            const vP = freshVar()
            const ctxInstance = instantiateQuantifier(ctxPhi, w)
            const goalInstance = instantiateQuantifier(goalPhi, w)
            if (!astEq(ctxInstance, goalInstance)) continue
            return existse(ctxPhi, formula, ov(e.id),
                la(w, i, la(vP, ml(ctxInstance),
                    existsi(goalPhi, w, ov(vP.id)))))
        }
    }

    return null
}

function saturateForward(entries: Entry[], terms: Variable[]): SaturationResult {
    // Quick check: if nothing can possibly be decomposed, instantiated, or fired by MP, exit immediately
    let couldDoAnything = false
    for (let j = 0; j < entries.length; j++) {
        const e = entries[j]
        if (isDecomposableEntry(e) || e.kind === 'imp' || (e.kind === 'forall' && terms.length > 0)) {
            couldDoAnything = true
            break
        }
    }
    if (!couldDoAnything) {
        return { entries, changed: false, wrap: (b) => b, hitUniversalLimit: false, reusable: true }
    }

    const work: Entry[] = entries.slice()
    const presentMap = new Map<string, string>()
    for (let j = 0; j < work.length; j++) {
        if (!presentMap.has(work[j].exactKey)) presentMap.set(work[j].exactKey, work[j].id)
    }

    const wrappers: ((body: Ast) => Ast)[] = []
    const generated = new Set<string>() // exactKey of universal instances already generated or seen
    const instantiatedPairs = new Set<string>()
    const MAX_UNIVERSAL_INSTANCES = 100
    const MAX_MP_FIRINGS = 100
    let universalInstCount = 0
    let mpCount = 0
    let changed = true

    const rebuildPresentMap = () => {
        presentMap.clear()
        for (let j = 0; j < work.length; j++) {
            if (!presentMap.has(work[j].exactKey)) presentMap.set(work[j].exactKey, work[j].id)
        }
    }

    while (changed) {
        changed = false
        if (isTimeExceeded()) break

        // Phase 1: Decompose conjunctions, biconditionals, ~(A ∨ B), ~~A
        let decomposed = false
        for (let j = 0; j < work.length; j++) {
            const e = work[j]
            if (e.kind === 'and') {
                const left = e.arg1!
                const right = e.arg2!
                const vL = freshVar()
                const vR = freshVar()
                const eL = mkEntry(vL.id, left)
                const eR = mkEntry(vR.id, right)
                const id = e.id
                work.splice(j, 1)
                work.push(eL, eR)
                rebuildPresentMap()
                wrappers.push((body: Ast) => flapp(
                    la(vL, ml(left), la(vR, ml(right), body)),
                    andel(left, right, ov(id)),
                    ander(left, right, ov(id))
                ))
                decomposed = true
                break
            }
            if (e.kind === 'iff') {
                const left = e.arg1!
                const right = e.arg2!
                const v = freshVar()
                const conjFormula = and(imp(left, right), imp(right, left))
                const conjType = ml(conjFormula)
                const eC = mkEntry(v.id, conjFormula)
                const id = e.id
                work.splice(j, 1)
                work.push(eC)
                rebuildPresentMap()
                wrappers.push((body: Ast) => flapp(
                    la(v, conjType, body),
                    dfl(left, right, ov(id))
                ))
                decomposed = true
                break
            }
            if (e.kind === 'not' && e.arg1 !== undefined) {
                const inner = classifyFormula(e.arg1)
                if (inner.kind === 'or') {
                    const left = inner.arg1!
                    const right = inner.arg2!
                    const vL = freshVar()
                    const vR = freshVar()
                    const tmpL = freshVar()
                    const tmpR = freshVar()
                    const eL = mkEntry(vL.id, not(left))
                    const eR = mkEntry(vR.id, not(right))
                    const id = e.id
                    work.splice(j, 1)
                    work.push(eL, eR)
                    rebuildPresentMap()
                    wrappers.push((body: Ast) => flapp(
                        la(vL, ml(not(left)), la(vR, ml(not(right)), body)),
                        noti(left, la(tmpL, ml(left), note(or(left, right), ov(id), oril(left, right, ov(tmpL.id))))),
                        noti(right, la(tmpR, ml(right), note(or(left, right), ov(id), orir(left, right, ov(tmpR.id)))))
                    ))
                    decomposed = true
                    break
                }
                if (inner.kind === 'not') {
                    const a = inner.arg1!
                    const v = freshVar()
                    const eA = mkEntry(v.id, a)
                    const id = e.id
                    work.splice(j, 1)
                    work.push(eA)
                    rebuildPresentMap()
                    wrappers.push((body: Ast) => flapp(
                        la(v, ml(a), body),
                        dn(a, ov(id))
                    ))
                    decomposed = true
                    break
                }
            }
        }
        if (decomposed) {
            changed = true
            continue
        }

        // Phase 2: Instantiate universals with available terms (dedup by exactKey so alpha-variants stay distinct)
        if (universalInstCount < MAX_UNIVERSAL_INSTANCES && terms.length > 0) {
            let instantiated = false
            for (let j = 0; j < work.length; j++) {
                if (timedOut) break
                const e = work[j]
                if (e.kind !== 'forall' || e.phi === undefined) continue
                const phi = e.phi
                const aId = e.id
                for (let ti = 0; ti < terms.length; ti++) {
                    if ((ti & 31) === 31 && isTimeExceeded()) break
                    const t = terms[ti]
                    const pairKey = `${aId}\0${t.id}`
                    if (instantiatedPairs.has(pairKey)) continue
                    instantiatedPairs.add(pairKey)

                    const instance = instantiateQuantifier(phi, t)
                    const instEntry = mkEntry('', instance)
                    if (generated.has(instEntry.exactKey)) continue
                    if (presentMap.has(instEntry.exactKey)) {
                        generated.add(instEntry.exactKey)
                        continue
                    }
                    generated.add(instEntry.exactKey)
                    const vInst = freshVar()
                    const finalEntry: Entry = { ...instEntry, id: vInst.id }
                    work.push(finalEntry)
                    presentMap.set(finalEntry.exactKey, vInst.id)
                    const instMl = ml(instance)
                    wrappers.push((body: Ast) => flapp(
                        la(vInst, instMl, body),
                        foralle(phi, t, ov(aId))
                    ))
                    universalInstCount++
                    instantiated = true
                    break
                }
                if (instantiated) break
            }
            if (instantiated) {
                changed = true
                continue
            }
        }

        // Phase 3: Forward modus ponens
        if (mpCount < MAX_MP_FIRINGS && !timedOut) {
            let fired = false
            for (let j = 0; j < work.length; j++) {
                const e = work[j]
                if (e.kind !== 'imp') continue
                const left = e.arg1!
                const right = e.arg2!
                if (presentMap.has(e.rightKey!)) continue
                const antProof = tryProveFromCtx(work, left, presentMap)
                if (antProof === null) continue
                const vB = freshVar()
                const eB = mkEntry(vB.id, right)
                const impId = e.id
                work.splice(j, 1)
                work.push(eB)
                rebuildPresentMap()
                const consMl = ml(right)
                wrappers.push((body: Ast) => flapp(
                    la(vB, consMl, body),
                    impe(left, right, ov(impId), antProof)
                ))
                mpCount++
                fired = true
                break
            }
            if (fired) {
                changed = true
                continue
            }
        }
    }

    const hitUniversalLimit = universalInstCount >= MAX_UNIVERSAL_INSTANCES
    const hitMpLimit = mpCount >= MAX_MP_FIRINGS
    // Saturation is only safely reusable (idempotent) when no cap/timeout hit and every
    // universal instance (newly generated or pre-existing) remains present in work.
    let allGeneratedPresent = true
    for (const gk of generated) {
        if (!presentMap.has(gk)) {
            allGeneratedPresent = false
            break
        }
    }
    const reusable = !hitUniversalLimit && !hitMpLimit && !timedOut && allGeneratedPresent
    if (wrappers.length === 0) {
        return { entries, changed: false, wrap: (b) => b, hitUniversalLimit, reusable }
    }

    return {
        entries: work,
        changed: true,
        hitUniversalLimit,
        reusable,
        wrap: (body: Ast) => {
            let result = body
            for (let j = wrappers.length - 1; j >= 0; j--) {
                result = wrappers[j](result)
            }
            return result
        }
    }
}

// ---------------------------------------------------------------------------
// Introduction rules (determined by the goal's main connective)
// ---------------------------------------------------------------------------
function tryIntro(
    entries: Entry[],
    goal: FormulaInfo,
    depth: number,
    terms: Variable[],
    satReusable: boolean,
    universalHitLimit: boolean
): Ast | null {
    switch (goal.kind) {
        case 'and': {
            const left = goal.arg1!
            const right = goal.arg2!
            const lp = prove(entries, mkFormulaInfo(left), depth - 1, terms, satReusable, universalHitLimit)
            if (lp === null) return null
            const rp = prove(entries, mkFormulaInfo(right), depth - 1, terms, satReusable, universalHitLimit)
            if (rp === null) return null
            return andi(left, right, lp, rp)
        }

        case 'imp': {
            const left = goal.arg1!
            const right = goal.arg2!
            const v = freshVar()
            const leftEntry = mkEntry(v.id, left)
            const newEntries = [...entries, leftEntry]
            const stillSat = satReusable && !canTriggerSaturationOnAdd(leftEntry, entries, terms.length)
            const body = prove(newEntries, mkFormulaInfo(right), depth - 1, terms, stillSat, universalHitLimit)
            if (body === null) return null
            return impi(left, right, la(v, ml(left), body))
        }

        case 'not': {
            const a = goal.arg1!
            const v = freshVar()
            const aEntry = mkEntry(v.id, a)
            const newEntries = [...entries, aEntry]
            const stillSat = satReusable && !canTriggerSaturationOnAdd(aEntry, entries, terms.length)
            const body = prove(newEntries, ABSURD_GOAL, depth - 1, terms, stillSat, universalHitLimit)
            if (body === null) return null
            return noti(a, la(v, ml(a), body))
        }

        case 'or': {
            const left = goal.arg1!
            const right = goal.arg2!
            const leftInfo = mkFormulaInfo(left)
            const rightInfo = mkFormulaInfo(right)
            const leftDirect = hasExactKey(entries, leftInfo.exactKey)
            const rightDirect = hasExactKey(entries, rightInfo.exactKey)
            if (rightDirect && !leftDirect) {
                const rp = prove(entries, rightInfo, depth - 1, terms, satReusable, universalHitLimit)
                if (rp !== null) return orir(left, right, rp)
                const lp = prove(entries, leftInfo, depth - 1, terms, satReusable, universalHitLimit)
                if (lp !== null) return oril(left, right, lp)
            } else {
                const lp = prove(entries, leftInfo, depth - 1, terms, satReusable, universalHitLimit)
                if (lp !== null) return oril(left, right, lp)
                const rp = prove(entries, rightInfo, depth - 1, terms, satReusable, universalHitLimit)
                if (rp !== null) return orir(left, right, rp)
            }
            return null
        }

        case 'iff': {
            const left = goal.arg1!
            const right = goal.arg2!
            const vLR = freshVar()
            const leftEntry = mkEntry(vLR.id, left)
            const ctxLR = [...entries, leftEntry]
            const satLR = satReusable && !canTriggerSaturationOnAdd(leftEntry, entries, terms.length)
            const lrBody = prove(ctxLR, mkFormulaInfo(right), depth - 1, terms, satLR, universalHitLimit)
            if (lrBody === null) return null
            const vRL = freshVar()
            const rightEntry = mkEntry(vRL.id, right)
            const ctxRL = [...entries, rightEntry]
            const satRL = satReusable && !canTriggerSaturationOnAdd(rightEntry, entries, terms.length)
            const rlBody = prove(ctxRL, mkFormulaInfo(left), depth - 1, terms, satRL, universalHitLimit)
            if (rlBody === null) return null
            return dfr(left, right, andi(
                imp(left, right), imp(right, left),
                impi(left, right, la(vLR, ml(left), lrBody)),
                impi(right, left, la(vRL, ml(right), rlBody))
            ))
        }

        case 'forall': {
            const phi = goal.phi!
            const freshV = freshVar()
            const instance = instantiateQuantifier(phi, freshV)
            const newTerms = [...terms, freshV]
            const stillSat = satReusable && !hasAnyForall(entries)
            const sub = prove(entries, mkFormulaInfo(instance), depth - 1, newTerms, stillSat, universalHitLimit)
            if (sub === null) return null
            return foralli(phi, la(freshV, i, sub))
        }

        case 'exists': {
            const phi = goal.phi!
            for (let ti = terms.length - 1; ti >= 0; ti--) {
                if (timedOut || proveCallCount >= PROVE_CALL_BUDGET) break
                const t = terms[ti]
                const instance = instantiateQuantifier(phi, t)
                const sub = prove(entries, mkFormulaInfo(instance), depth - 1, terms, satReusable, universalHitLimit)
                if (sub !== null) return existsi(phi, t, sub)
            }
            return null
        }

        default:
            return null
    }
}

// ---------------------------------------------------------------------------
// Impe antecedent feasibility: skip conjunction antecedents with missing atoms
// ---------------------------------------------------------------------------
function conjLeavesInCtx(entries: Entry[], formula: Ast): boolean {
    const cls = classifyFormula(formula)
    if (cls.kind === 'and') {
        return conjLeavesInCtx(entries, cls.arg1!) && conjLeavesInCtx(entries, cls.arg2!)
    }
    return hasExactKey(entries, exactSerialize(formula))
}

function shouldSkipImpe(entries: Entry[], antecedent: Ast): boolean {
    const cls = classifyFormula(antecedent)
    if (cls.kind !== 'and') return false
    return !conjLeavesInCtx(entries, antecedent)
}

// ---------------------------------------------------------------------------
// Elimination rules (determined by what's in the assumptions)
// ---------------------------------------------------------------------------
type ElimCandidate =
    | { kind: 'note', aId: string, arg: Ast, priority: number }
    | { kind: 'impe', aId: string, left: Ast, right: Ast, goalMatch: boolean, priority: number }
    | { kind: 'ore', aId: string, left: Ast, right: Ast, priority: number }
    | { kind: 'foralle', aId: string, phi: Lambda, priority: number }
    | { kind: 'existse', aId: string, phi: Lambda, priority: number }

function classifyElimCandidates(
    entries: Entry[],
    goal: FormulaInfo,
    skipNonMatchingImpe: boolean,
    includeForalle: boolean
): ElimCandidate[] {
    const candidates: ElimCandidate[] = []
    const goalIsAbsurd = goal.kind === 'absurd'
    const goalKey = goal.exactKey

    for (let j = 0; j < entries.length; j++) {
        const e = entries[j]
        switch (e.kind) {
            case 'not':
                if (goalIsAbsurd) {
                    candidates.push({ kind: 'note', aId: e.id, arg: e.arg1!, priority: 1 })
                }
                break
            case 'imp': {
                const goalMatch = e.rightKey === goalKey
                if (skipNonMatchingImpe && !goalMatch) break
                candidates.push({
                    kind: 'impe',
                    aId: e.id,
                    left: e.arg1!,
                    right: e.arg2!,
                    goalMatch,
                    priority: goalMatch ? 0 : 5
                })
                break
            }
            case 'or':
                candidates.push({
                    kind: 'ore',
                    aId: e.id,
                    left: e.arg1!,
                    right: e.arg2!,
                    priority: goalIsAbsurd ? 4 : 7
                })
                break
            case 'forall':
                if (includeForalle) {
                    candidates.push({ kind: 'foralle', aId: e.id, phi: e.phi!, priority: 6 })
                }
                break
            case 'exists': {
                if (existseDepth >= MAX_EXISTSE_PER_BRANCH) break
                const body = e.phi!.scope
                const bodyCls = classifyFormula(body)
                const productive = bodyCls.kind === 'imp' && hasExactKey(entries, exactSerialize(bodyCls.arg1!))
                candidates.push({
                    kind: 'existse',
                    aId: e.id,
                    phi: e.phi!,
                    priority: productive ? 2 : 3
                })
                break
            }
            default:
                break
        }
    }

    if (candidates.length > 1) {
        candidates.sort((a, b) => a.priority - b.priority)
    }
    return candidates
}

function tryElim(
    entries: Entry[],
    goal: FormulaInfo,
    depth: number,
    terms: Variable[],
    skipNonMatchingImpe: boolean,
    satReusable: boolean,
    universalHitLimit: boolean
): Ast | null {
    // Only skip foralle when saturation was completely reusable (all universals instantiated & none consumed)
    const candidates = classifyElimCandidates(entries, goal, skipNonMatchingImpe, !satReusable || universalHitLimit)

    for (let j = 0; j < candidates.length; j++) {
        if (timedOut || proveCallCount >= PROVE_CALL_BUDGET) break
        const c = candidates[j]
        let result: Ast | null = null

        if (c.kind === 'note') {
            const antProof = prove(entries, mkFormulaInfo(c.arg), depth - 1, terms, satReusable, universalHitLimit)
            if (antProof !== null) {
                result = note(c.arg, ov(c.aId), antProof)
            }
        }

        else if (c.kind === 'impe') {
            if (shouldSkipImpe(entries, c.left)) continue
            const ctxWithout = removeEntryById(entries, c.aId)
            const withoutSat = satReusable && !hasAnyForall(ctxWithout)
            const antProof = prove(ctxWithout, mkFormulaInfo(c.left), depth - 1, terms, withoutSat, universalHitLimit)
            if (antProof !== null) {
                const v = freshVar()
                const rightEntry = mkEntry(v.id, c.right)
                const ctxWithB = [...ctxWithout, rightEntry]
                const stillSat = withoutSat && !canTriggerSaturationOnAdd(rightEntry, ctxWithout, terms.length)
                const goalProof = prove(ctxWithB, goal, depth - 1, terms, stillSat, universalHitLimit)
                if (goalProof !== null) {
                    result = flapp(
                        la(v, ml(c.right), goalProof),
                        impe(c.left, c.right, ov(c.aId), antProof)
                    )
                }
            }
        }

        else if (c.kind === 'existse') {
            const freshV = freshVar()
            const vP = freshVar()
            const instance = instantiateQuantifier(c.phi, freshV)
            const instEntry = mkEntry(vP.id, instance)
            const ctxWithout = removeEntryById(entries, c.aId)
            const ctxExt = [...ctxWithout, instEntry]
            const newTerms = [...terms, freshV]
            const stillSat = satReusable && !hasAnyForall(ctxWithout) && !canTriggerSaturationOnAdd(instEntry, ctxWithout, newTerms.length)
            existseDepth++
            const goalProof = prove(ctxExt, goal, depth - 1, newTerms, stillSat, universalHitLimit)
            existseDepth--
            if (goalProof !== null) {
                result = existse(c.phi, goal.formula, ov(c.aId),
                    la(freshV, i, la(vP, ml(instance), goalProof)))
            }
        }

        else if (c.kind === 'foralle') {
            for (let ti = 0; ti < terms.length; ti++) {
                if (timedOut || proveCallCount >= PROVE_CALL_BUDGET) break
                const t = terms[ti]
                const instance = instantiateQuantifier(c.phi, t)
                const instKey = exactSerialize(instance)
                if (hasExactKey(entries, instKey)) continue
                const vInst = freshVar()
                const instEntry = mkEntry(vInst.id, instance)
                const ctxExt = [...entries, instEntry]
                const stillSat = satReusable && !canTriggerSaturationOnAdd(instEntry, entries, terms.length)
                const goalProof = prove(ctxExt, goal, depth - 1, terms, stillSat, universalHitLimit)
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
            const ctxWithout = removeEntryById(entries, c.aId)
            const withoutSat = satReusable && !hasAnyForall(ctxWithout)
            const vL = freshVar()
            const vR = freshVar()
            const leftEntry = mkEntry(vL.id, c.left)
            const ctxLeft = [...ctxWithout, leftEntry]
            const satL = withoutSat && !canTriggerSaturationOnAdd(leftEntry, ctxWithout, terms.length)
            const leftProof = prove(ctxLeft, goal, depth - 1, terms, satL, universalHitLimit)
            if (leftProof !== null) {
                const rightEntry = mkEntry(vR.id, c.right)
                const ctxRight = [...ctxWithout, rightEntry]
                const satR = withoutSat && !canTriggerSaturationOnAdd(rightEntry, ctxWithout, terms.length)
                const rightProof = prove(ctxRight, goal, depth - 1, terms, satR, universalHitLimit)
                if (rightProof !== null) {
                    result = ore(c.left, c.right, goal.formula, ov(c.aId),
                        la(vL, ml(c.left), leftProof),
                        la(vR, ml(c.right), rightProof))
                }
            }
        }

        if (result !== null) return result
    }

    return null
}

// ---------------------------------------------------------------------------
// Double negation elimination (fused classical RAA + direct ~~G fallback)
// ---------------------------------------------------------------------------
function tryDn(
    entries: Entry[],
    goal: FormulaInfo,
    depth: number,
    terms: Variable[],
    satReusable: boolean,
    universalHitLimit: boolean
): Ast | null {
    // Guard: don't apply DN if goal is ⊥ or already ~~X
    if (goal.kind === 'absurd') return null
    if (goal.kind === 'not' && goal.arg1 !== undefined && classifyFormula(goal.arg1).kind === 'not') {
        return null
    }

    const negGoal = not(goal.formula)
    const negKey = `(c:not@${goal.exactKey})`

    // Fast path: fused classical RAA (assume ~G, derive ⊥ at depth - 2).
    // Skipped for ~A because tryIntro(not) already tried A ⊢ ⊥ at depth - 1.
    if (depth >= 2 && goal.kind !== 'not') {
        if (hasExactKey(entries, negKey)) {
            const sub = prove(entries, ABSURD_GOAL, depth - 2, terms, satReusable, universalHitLimit)
            if (sub !== null) {
                const v = freshVar()
                return dn(goal.formula, noti(negGoal, la(v, ml(negGoal), sub)))
            }
        } else {
            const v = freshVar()
            const negEntry = mkEntry(v.id, negGoal)
            const newEntries = [...entries, negEntry]
            const stillSat = satReusable && !canTriggerSaturationOnAdd(negEntry, entries, terms.length)
            const sub = prove(newEntries, ABSURD_GOAL, depth - 2, terms, stillSat, universalHitLimit)
            if (sub !== null) {
                return dn(goal.formula, noti(negGoal, la(v, ml(negGoal), sub)))
            }
        }
    }

    // Fallback: if an implication in context has consequent ~~G, allow proving ~~G directly via elim.
    const nnKey = `(c:not@${negKey})`
    for (let j = 0; j < entries.length; j++) {
        if (entries[j].kind === 'imp' && entries[j].rightKey === nnKey) {
            const nnGoal = mkFormulaInfo(not(negGoal))
            const sub = prove(entries, nnGoal, depth - 1, terms, satReusable, universalHitLimit)
            if (sub !== null) return dn(goal.formula, sub)
            break
        }
    }

    return null
}
