import { defined, last } from 'coastline/src/utilities'
import { Sequent, sequent } from 'coastline/src/construction/sequent'
import { Application, Ast, Constant, Lambda, Pi, Variable } from 'coastline/src/lambda_pi/ast'
import { to_beta_normal_form } from 'coastline/src/lambda_pi/to_beta_normal_form'
import { ast_to_string, is_application, is_constant, is_lambda, is_pi, is_variable, vs_in } from 'coastline/src/lambda_pi/utilities'
import { Ctx, display_ctx } from 'coastline/src/logical_framework/ctx'
import { Env } from 'coastline/src/logical_framework/env'
import { SequentMap } from 'coastline/src/logical_framework/sequent_map'
import { is_kind_sort, Sort } from 'coastline/src/logical_framework/sort'
import { display_sort_error, is_sort_error, UndeclaredConstant, UndeclaredVariable } from 'coastline/src/logical_framework/sort_errors'
import { synthesize } from 'coastline/src/logical_framework/synthesize_type'
import { MapLookupKeyNotFound, mk_map } from 'coastline/src/map/RecursiveMap'
import { sig } from './construction_interaction'
import { ml_wrapped } from './ml_wrapped'
import { syntactic_equality } from 'coastline/src/lambda_pi/syntactic_equality'
import { substitute } from 'coastline/src/lambda_pi/substitute'
import { con, ov } from 'coastline/src/lambda_pi/shorthands'
import { separate_normalized_application } from 'coastline/src/lambda_pi/separate_normalized_constant_application'
import { beta_eta_equality } from 'coastline/src/lambda_pi/beta_eta_equality'
import { free_variables } from 'coastline/src/lambda_pi/free_variables'
import { new_variable } from 'coastline/src/lambda_pi/new_variable'

type ProofInfo = { reason: string, child_sequents: Sequent[] }
export type ProofLine = { assumption_lines: number[], line_number: number, reason: string, dependencies: number[], statement: Ast }
export type ProofLineWithStatement<T> = Omit<ProofLine, 'statement'> & { statement: T }

function exactAstKey(ast: Ast): string {
    if (ast instanceof Variable) return `v:${ast.id}`
    if (ast instanceof Constant) return `c:${ast.id}`
    if (ast instanceof Application) return `(${exactAstKey(ast.head)}@${exactAstKey(ast.arg)})`
    if (ast instanceof Lambda) return `L:${ast.bound.id}:${exactAstKey(ast.type)}.${exactAstKey(ast.scope)}`
    return ast_to_string(ast)
}

function ctxEntriesIter(ctx: Ctx): [string, Ast][] {
    const out: [string, Ast][] = []
    let cur: Ctx = ctx
    while (!cur.is_empty()) {
        out.push(cur.head())
        cur = cur.tail()
    }
    return out.reverse()
}

interface FastSequentEntry<V> {
    key: Sequent
    value: V
    uniqueAssumptions: boolean
}

class FastSequentMap<V> {
    readonly entries: FastSequentEntry<V>[] = []
    private readonly buckets = new Map<string, FastSequentEntry<V>[]>()

    private describeKey(s: Sequent): { keyStr: string, uniqueAssumptions: boolean } {
        const raw: string[] = []
        let cur: Ctx = s.assumptions
        while (!cur.is_empty()) {
            raw.push(exactAstKey(cur.head()[1]))
            cur = cur.tail()
        }
        raw.sort()
        let uniqueAssumptions = true
        const uniq: string[] = []
        for (let i = 0; i < raw.length; i++) {
            if (i === 0 || raw[i] !== raw[i - 1]) {
                uniq.push(raw[i])
            } else {
                uniqueAssumptions = false
            }
        }
        return {
            keyStr: `${raw.length}:${uniq.join(',')}|-${exactAstKey(s.conclusion)}`,
            uniqueAssumptions
        }
    }

    get(s: Sequent): V | undefined {
        const { keyStr, uniqueAssumptions } = this.describeKey(s)
        const bucket = this.buckets.get(keyStr)
        if (bucket === undefined) return undefined
        for (let i = 0; i < bucket.length; i++) {
            const entry = bucket[i]
            if (uniqueAssumptions && entry.uniqueAssumptions) return entry.value
            if (SequentMap.sequent_equals_sequent(s, entry.key)) return entry.value
        }
        return undefined
    }

    // Position in `entries` of the entry this map treats as equal to `s`, or -1.
    indexOf(s: Sequent): number {
        const { keyStr, uniqueAssumptions } = this.describeKey(s)
        const bucket = this.buckets.get(keyStr)
        if (bucket === undefined) return -1
        for (let i = 0; i < bucket.length; i++) {
            const entry = bucket[i]
            if ((uniqueAssumptions && entry.uniqueAssumptions) || SequentMap.sequent_equals_sequent(s, entry.key))
                return this.entries.indexOf(entry)
        }
        return -1
    }

    setIfAbsent(s: Sequent, value: V): void {
        const { keyStr, uniqueAssumptions } = this.describeKey(s)
        let bucket = this.buckets.get(keyStr)
        if (bucket !== undefined) {
            for (let i = 0; i < bucket.length; i++) {
                const entry = bucket[i]
                if (uniqueAssumptions && entry.uniqueAssumptions) return
                if (SequentMap.sequent_equals_sequent(s, entry.key)) return
            }
        } else {
            bucket = []
            this.buckets.set(keyStr, bucket)
        }
        const entry: FastSequentEntry<V> = { key: s, value, uniqueAssumptions }
        bucket.push(entry)
        this.entries.push(entry)
    }

    set(s: Sequent, value: V): void {
        const { keyStr, uniqueAssumptions } = this.describeKey(s)
        let bucket = this.buckets.get(keyStr)
        if (bucket !== undefined) {
            for (let i = 0; i < bucket.length; i++) {
                const entry = bucket[i]
                if ((uniqueAssumptions && entry.uniqueAssumptions) || SequentMap.sequent_equals_sequent(s, entry.key)) {
                    entry.value = value
                    return
                }
            }
        } else {
            bucket = []
            this.buckets.set(keyStr, bucket)
        }
        const entry: FastSequentEntry<V> = { key: s, value, uniqueAssumptions }
        bucket.push(entry)
        this.entries.push(entry)
    }
}

/* parameter */ const is_relevant_type = (type: Sort): boolean => !is_kind_sort(type) && ml_wrapped(type)
const lambda_sequent = (l: Lambda): Sequent => sequent(mk_map([l.bound.id, l.type]), l.type)

const is_proof_let_redex = (ast: Ast): ast is Application & { head: Lambda } =>
    is_application(ast) && is_lambda(ast.head) && is_relevant_type(ast.head.type)

function hasFreeVar(ast: Ast, id: string): boolean {
    if (ast instanceof Variable) return ast.id === id
    if (ast instanceof Application) return hasFreeVar(ast.head, id) || hasFreeVar(ast.arg, id)
    if (ast instanceof Lambda || ast instanceof Pi) {
        if (hasFreeVar(ast.type, id)) return true
        if (ast.bound.id === id) return false
        return hasFreeVar(ast.scope, id)
    }
    return false
}

function containsLambda(ast: Ast): boolean {
    if (ast instanceof Lambda) return true
    if (ast instanceof Application) return containsLambda(ast.head) || containsLambda(ast.arg)
    if (ast instanceof Pi) return containsLambda(ast.type) || containsLambda(ast.scope)
    return false
}

function hasVarHeadedApp(ast: Ast): boolean {
    if (ast instanceof Application) {
        if (ast.head instanceof Variable) return true
        return hasVarHeadedApp(ast.head) || hasVarHeadedApp(ast.arg)
    }
    if (ast instanceof Lambda || ast instanceof Pi) {
        return hasVarHeadedApp(ast.type) || hasVarHeadedApp(ast.scope)
    }
    return false
}

// Beta-normalizes formula/predicate/term redexes while keeping proof-level let-redexes
// `(λv: ml(T). body) arg` unexpanded so shared derivations stay linear instead of blowing up
// exponentially on multi-use variables.
function normalize_preserving_proof_lets(ast: Ast): Ast {
    if (ast instanceof Application) {
        const nh = normalize_preserving_proof_lets(ast.head)
        const na = normalize_preserving_proof_lets(ast.arg)
        if (is_lambda(nh)) {
            if (is_relevant_type(nh.type)) {
                return (nh === ast.head && na === ast.arg) ? ast : new Application(nh, na)
            }
            return normalize_preserving_proof_lets(substitute(nh.bound, na, nh.scope))
        }
        if (is_proof_let_redex(nh)) {
            // Float trailing argument `na` inside the let body: `((λv: ml(T). body) letArg) na`
            // becomes `(λv': ml(T). normalize(body' na)) letArg`, alpha-renaming `v` if needed.
            let bound = nh.head.bound
            let body = nh.head.scope
            if (hasFreeVar(na, bound.id)) {
                const fresh = new_variable([...vs_in(nh.head), ...vs_in(na)], bound)
                body = substitute(bound, fresh, body)
                bound = fresh
            }
            const floatedBody = normalize_preserving_proof_lets(new Application(body, na))
            return new Application(new Lambda(bound, nh.head.type, floatedBody), nh.arg)
        }
        return (nh === ast.head && na === ast.arg) ? ast : new Application(nh, na)
    }
    if (ast instanceof Lambda) {
        const nt = normalize_preserving_proof_lets(ast.type)
        const ns = normalize_preserving_proof_lets(ast.scope)
        return (nt === ast.type && ns === ast.scope) ? ast : new Lambda(ast.bound, nt, ns)
    }
    if (ast instanceof Pi) {
        const nt = normalize_preserving_proof_lets(ast.type)
        const ns = normalize_preserving_proof_lets(ast.scope)
        return (nt === ast.type && ns === ast.scope) ? ast : new Pi(ast.bound, nt, ns)
    }
    return ast
}

interface RuleSigParam {
    id: string
    isProof: boolean
}

interface RuleSigInfo {
    params: RuleSigParam[]
    retType: Ast
    needsNorm: boolean
}

// Only the 17 basic natural-deduction rules use the signature fast path; every one of them
// is verified line-by-line by `assert_linear_proof_is_valid`. Derived rules (ds, mt, qs1-4,
// avu/ave, dem*, sdn_*, ...) fall through to `synthesize` so ill-typed derived-rule terms
// still raise a Sort Error even though the linear validator does not check derived rules.
const FAST_PATH_BASIC_RULES = new Set([
    'andi', 'andel', 'ander', 'impi', 'impe', 'noti', 'note',
    'oril', 'orir', 'ore', 'dn', 'dfl', 'dfr',
    'foralli', 'foralle', 'existsi', 'existse'
])

const ruleSigCache = new Map<string, RuleSigInfo | null>()

function isProofParamType(paramType: Ast): boolean {
    let cur = paramType
    while (is_pi(cur)) {
        cur = cur.scope
    }
    return is_relevant_type(cur)
}

function getRuleSigInfo(id: string): RuleSigInfo | null {
    if (!FAST_PATH_BASIC_RULES.has(id)) return null
    const cached = ruleSigCache.get(id)
    if (cached !== undefined) return cached
    const sigType = sig.lookup(con(id))
    if (!defined(sigType) || is_kind_sort(sigType) || !is_pi(sigType)) {
        ruleSigCache.set(id, null)
        return null
    }
    const params: RuleSigParam[] = []
    let cur: Ast = sigType
    while (is_pi(cur)) {
        params.push({ id: cur.bound.id, isProof: isProofParamType(cur.type) })
        cur = cur.scope
    }
    if (!is_relevant_type(cur)) {
        ruleSigCache.set(id, null)
        return null
    }
    for (let i = 0; i < params.length; i++) {
        if (params[i].isProof && hasFreeVar(cur, params[i].id)) {
            ruleSigCache.set(id, null)
            return null
        }
    }
    const info: RuleSigInfo = { params, retType: cur, needsNorm: hasVarHeadedApp(cur) }
    ruleSigCache.set(id, info)
    return info
}

function simultaneousSubst(ast: Ast, env: Map<string, Ast>, shadowed?: Set<string>): Ast {
    if (ast instanceof Variable) {
        if (shadowed !== undefined && shadowed.has(ast.id)) return ast
        return env.get(ast.id) ?? ast
    }
    if (ast instanceof Application) {
        const nh = simultaneousSubst(ast.head, env, shadowed)
        const na = simultaneousSubst(ast.arg, env, shadowed)
        return (nh === ast.head && na === ast.arg) ? ast : new Application(nh, na)
    }
    if (ast instanceof Lambda || ast instanceof Pi) {
        const nt = simultaneousSubst(ast.type, env, shadowed)
        let bound = ast.bound
        let scope = ast.scope
        let captures = false
        for (const val of env.values()) {
            if (hasFreeVar(val, bound.id)) {
                captures = true
                break
            }
        }
        if (captures) {
            const avoid: Variable[] = [...vs_in(ast)]
            for (const val of env.values()) avoid.push(...vs_in(val))
            const fresh = new_variable(avoid, bound)
            scope = substitute(bound, fresh, scope)
            bound = fresh
        }
        const nextShadowed = new Set(shadowed)
        nextShadowed.add(bound.id)
        const ns = simultaneousSubst(scope, env, nextShadowed)
        if (nt === ast.type && ns === ast.scope && bound === ast.bound) return ast
        return ast instanceof Lambda ? new Lambda(bound, nt, ns) : new Pi(bound, nt, ns)
    }
    return ast
}

function instantiateRuleConclusion(info: RuleSigInfo, args: Ast[]): Ast {
    const env = new Map<string, Ast>()
    for (let i = 0; i < info.params.length; i++) {
        if (!info.params[i].isProof) {
            env.set(info.params[i].id, args[i])
        }
    }
    const inst = simultaneousSubst(info.retType, env)
    return info.needsNorm ? to_beta_normal_form(inst) : inst
}

function unwindApplication(ast: Application): { head: Ast, args: Ast[] } {
    const revArgs: Ast[] = []
    let cur: Ast = ast
    while (is_application(cur)) {
        revArgs.push(cur.arg)
        cur = cur.head
    }
    revArgs.reverse()
    return { head: cur, args: revArgs }
}

// qs2 and qs4 conclude `forall/exists (λ$x_1. not (phi $x_1))`, where `$x_1` is the bound name
// written in the signature. Give the line phi's own bound variable instead, so the generated
// name never reaches a displayed proof or a name-sensitive comparison.
const qs_result_quantifier: { [reason: string]: string } = { qs2: 'forall', qs4: 'exists' }
const rename_qs_result_bound_variable = (reason: string, args: Ast[], type: Ast): Ast => {
    const quantifier = qs_result_quantifier[reason]
    const phi = args[0]
    if (!defined(quantifier) || !defined(phi) || !is_lambda(phi))
        return type
    // type should look like `ml (quantifier (λb. scope))`.
    if (!is_application(type) || !is_application(type.arg))
        return type
    const quantified = type.arg
    const body = quantified.arg
    if (!is_constant(quantified.head) || quantified.head.id !== quantifier || !is_lambda(body))
        return type
    if (body.bound.id === phi.bound.id)
        return type
    if (free_variables([], body.scope).some((fv) => fv.id === phi.bound.id))
        return type
    return new Application(type.head, new Application(quantified.head,
        new Lambda(phi.bound, body.type, substitute(body.bound, phi.bound, body.scope))))
}

// Keyed by exactAstKey(ml(formula)) -> [varId, ml(formula)].
type FreeAssumptions = Map<string, [string, Ast]>
const EMPTY_ASSUMPTIONS: FreeAssumptions = new Map()

interface InvestigateResult {
    sequents: Sequent[]
    freeAssumptions: FreeAssumptions
}

interface LetThunk {
    ast: Ast
    ctx: Ctx
    asmCtx: Ctx
    letEnv: LetEnv
    evaluated: InvestigateResult | null
}

type LetEnv = { id: string, thunk: LetThunk | undefined, next: LetEnv } | null

function lookupLet(env: LetEnv, id: string): LetThunk | undefined {
    let cur = env
    while (cur !== null) {
        if (cur.id === id) return cur.thunk
        cur = cur.next
    }
    return undefined
}

function hasLet(env: LetEnv, id: string): boolean {
    let cur = env
    while (cur !== null) {
        if (cur.id === id) return cur.thunk !== undefined
        cur = cur.next
    }
    return false
}

function findNewestEquivalentInCtx(ctx: Ctx, type: Ast): [string, Ast] | undefined {
    let cur = ctx
    while (!cur.is_empty()) {
        const entry = cur.head()
        if (is_relevant_type(entry[1]) && beta_eta_equality(entry[1], type)) {
            return entry
        }
        cur = cur.tail()
    }
    return undefined
}

function mergeAssumptions(target: FreeAssumptions, source: FreeAssumptions): void {
    for (const [k, v] of source) {
        if (!target.has(k)) target.set(k, v)
    }
}

function ctxFromAssumptions(assumptions: FreeAssumptions): Ctx {
    if (assumptions.size === 0) return mk_map()
    let result: Ctx = mk_map()
    for (const [id, type] of assumptions.values()) {
        result = result.add(id, type)
    }
    return result
}

const investigate_with_ctx = (
    proof_map: FastSequentMap<ProofInfo>,
    ctx: Ctx,
    asmCtx: Ctx,
    letEnv: LetEnv,
    ast: Ast
): InvestigateResult => {
    // Evaluate proof-level let-redexes call-by-need: bind each arg as a memoized thunk so
    // unused bindings are skipped, first use preserves normal-order line numbering, and
    // repeated uses reuse the already-emitted sequent in O(1).
    if (is_proof_let_redex(ast)) {
        let cur: Ast = ast
        let curCtx = ctx
        let curLetEnv = letEnv
        while (is_proof_let_redex(cur)) {
            const lam = cur.head
            const thunk: LetThunk = { ast: cur.arg, ctx: curCtx, asmCtx, letEnv: curLetEnv, evaluated: null }
            curLetEnv = { id: lam.bound.id, thunk, next: curLetEnv }
            curCtx = curCtx.add(lam.bound.id, lam.type)
            cur = lam.scope
        }
        return investigate_with_ctx(proof_map, curCtx, asmCtx, curLetEnv, cur)
    }
    if (is_variable(ast)) {
        const thunk = lookupLet(letEnv, ast.id)
        if (thunk !== undefined) {
            if (thunk.evaluated === null) {
                thunk.evaluated = investigate_with_ctx(proof_map, thunk.ctx, thunk.asmCtx, thunk.letEnv, thunk.ast)
            }
            return thunk.evaluated
        }
        const lookedUp = ctx.lookup(ast.id)
        if (lookedUp instanceof MapLookupKeyNotFound) {
            throw new Error(`Sort Error:\n${JSON.stringify(display_sort_error(new UndeclaredVariable(ast)))}\nCtx:${JSON.stringify(display_ctx(ctx))}`)
        }
        if (is_relevant_type(lookedUp)) {
            let resolvedId = ast.id
            let resolvedType = lookedUp
            if (containsLambda(lookedUp)) {
                // Resolve only against real premise/assumption binders (`asmCtx`), never
                // let-bound variables, so an alpha-variant forward step cannot hijack a
                // premise/assumption lookup.
                const newest = findNewestEquivalentInCtx(asmCtx, lookedUp)
                if (newest !== undefined) {
                    resolvedId = newest[0]
                    resolvedType = newest[1]
                }
            }
            const freeAssumptions: FreeAssumptions = new Map([[exactAstKey(resolvedType), [resolvedId, resolvedType]]])
            return { sequents: [sequent(mk_map([resolvedId, resolvedType]), resolvedType)], freeAssumptions }
        }
        return { sequents: [sequent(mk_map(), lookedUp)], freeAssumptions: EMPTY_ASSUMPTIONS }
    }
    if (is_constant(ast)) {
        const lookedUp = sig.lookup(ast)
        if (!defined(lookedUp)) {
            throw new Error(`Sort Error:\n${JSON.stringify(display_sort_error(new UndeclaredConstant(ast)))}\nCtx:${JSON.stringify(display_ctx(ctx))}`)
        }
        return { sequents: [sequent(mk_map(), lookedUp)], freeAssumptions: EMPTY_ASSUMPTIONS }
    }
    if (is_application(ast)) {
        const { head, args } = unwindApplication(ast)
        if (is_constant(head)) {
            const ruleInfo = getRuleSigInfo(head.id)
            if (ruleInfo !== null && args.length === ruleInfo.params.length) {
                const rawType = instantiateRuleConclusion(ruleInfo, args)
                const type = rename_qs_result_bound_variable(head.id, args, rawType)
                const child_sequents: Sequent[] = []
                const freeAssumptions: FreeAssumptions = new Map()
                for (let i = 0; i < args.length; i++) {
                    if (!ruleInfo.params[i].isProof) continue
                    const argResult = investigate_with_ctx(proof_map, ctx, asmCtx, letEnv, args[i])
                    mergeAssumptions(freeAssumptions, argResult.freeAssumptions)
                    for (let j = 0; j < argResult.sequents.length; j++) {
                        if (is_relevant_type(argResult.sequents[j].conclusion)) {
                            child_sequents.push(argResult.sequents[j])
                        }
                    }
                }
                const ast_sequent = sequent(ctxFromAssumptions(freeAssumptions), type)
                proof_map.setIfAbsent(ast_sequent, { reason: head.id, child_sequents })
                return { sequents: [ast_sequent], freeAssumptions }
            }
        }
        // Fallback for derived rules, non-rule applications, or partial/ill-typed terms.
        const type = synthesize(new Env(sig, ctx, mk_map()), ast)
        if (is_sort_error(type))
            throw new Error(`Sort Error:\n${JSON.stringify(display_sort_error(type))}\nCtx:${JSON.stringify(display_ctx(ctx))}`)
        if (!is_relevant_type(type))
            return { sequents: [sequent(mk_map(), type)], freeAssumptions: EMPTY_ASSUMPTIONS }
        const sep = separate_normalized_application(ast)
        const child_sequents: Sequent[] = []
        const freeAssumptions: FreeAssumptions = new Map()
        for (let i = 0; i < sep.args.length; i++) {
            const argResult = investigate_with_ctx(proof_map, ctx, asmCtx, letEnv, sep.args[i])
            mergeAssumptions(freeAssumptions, argResult.freeAssumptions)
            for (let j = 0; j < argResult.sequents.length; j++) {
                if (is_relevant_type(argResult.sequents[j].conclusion)) {
                    child_sequents.push(argResult.sequents[j])
                }
            }
        }
        const ast_sequent = sequent(ctxFromAssumptions(freeAssumptions), rename_qs_result_bound_variable(sep.head.id, sep.args, type))
        proof_map.setIfAbsent(ast_sequent, { reason: sep.head.id, child_sequents })
        return { sequents: [ast_sequent], freeAssumptions }
    }
    if (is_lambda(ast)) {
        const assumption_sequent = lambda_sequent(ast)
        const relevant = is_relevant_type(ast.type)
        if (relevant) {
            proof_map.setIfAbsent(assumption_sequent, { reason: 'Assumption', child_sequents: [] })
        }
        const childLetEnv: LetEnv = hasLet(letEnv, ast.bound.id)
            ? { id: ast.bound.id, thunk: undefined, next: letEnv }
            : letEnv
        const nextAsmCtx = relevant ? asmCtx.add(ast.bound.id, ast.type) : asmCtx
        const scopeResult = investigate_with_ctx(proof_map, ctx.add(ast.bound.id, ast.type), nextAsmCtx, childLetEnv, ast.scope)
        if (!relevant)
            return scopeResult
        const dischargedKey = exactAstKey(ast.type)
        let nextAssumptions: FreeAssumptions
        if (scopeResult.freeAssumptions.has(dischargedKey)) {
            nextAssumptions = new Map(scopeResult.freeAssumptions)
            nextAssumptions.delete(dischargedKey)
        } else {
            nextAssumptions = scopeResult.freeAssumptions
        }
        return { sequents: [assumption_sequent, ...scopeResult.sequents], freeAssumptions: nextAssumptions }
    }
    throw new Error(`Can't investigate this Ast:\n${ast_to_string(ast)}`)
}

export const ast_to_proof = (ast: Ast, target_sequent: Sequent): ProofLine[] => {
    const nf = normalize_preserving_proof_lets(ast)
    const proof_map = new FastSequentMap<ProofInfo>()

    // Returns the sequent proved by the body under the premises: the root of the proof.
    const investigate_premises = (ctx: Ctx, asmCtx: Ctx, inner_ast: Ast): Sequent | undefined => {
        if (is_lambda(inner_ast)) {
            const new_ctx = ctx.add(inner_ast.bound.id, inner_ast.type)
            if (is_relevant_type(inner_ast.type)) {
                const duplicated_premise = ctxEntriesIter(ctx).find(([, type]) => syntactic_equality(type, inner_ast.type))
                if (defined(duplicated_premise))
                    return investigate_premises(new_ctx, asmCtx, substitute(ov(duplicated_premise[0]), inner_ast.bound, inner_ast.scope))
                proof_map.setIfAbsent(lambda_sequent(inner_ast), { reason: 'Premise', child_sequents: [] })
                return investigate_premises(new_ctx, asmCtx.add(inner_ast.bound.id, inner_ast.type), inner_ast.scope)
            }
            return investigate_premises(new_ctx, asmCtx, inner_ast.scope)
        }
        const body_sequents = investigate_with_ctx(proof_map, ctx, asmCtx, null, inner_ast).sequents
        return body_sequents[body_sequents.length - 1]
    }

    // The proof ends at the line for the root sequent, not at the first line that happens to
    // equal the target sequent: with an unused or duplicated premise the root's minimal ctx is
    // smaller than the target's, and no line ever equals the target.
    const root_sequent = investigate_premises(mk_map(), mk_map(), nf)
    const proof = system_proof_from_proof_info_map(proof_map, root_sequent)
    if (proof.length > 0 && beta_eta_equality(last(proof).statement, target_sequent.conclusion)) {
        proof[proof.length - 1] = { ...last(proof), statement: target_sequent.conclusion }
    }
    return proof
}

type ProofMap = { [line_number: number]: ProofLine }

const prune_proof = (proof: ProofLine[], root_line_number: number): ProofLine[] => {
    const proof_map: ProofMap = {}
    for (let i = 0; i < proof.length; i++) {
        proof_map[proof[i].line_number] = proof[i]
    }

    const reachable = new Set<number>()
    const stack: number[] = [root_line_number]
    while (stack.length > 0) {
        const ln = stack.pop()!
        if (reachable.has(ln)) continue
        const current_line = proof_map[ln]
        if (!defined(current_line))
            throw new Error(`Line number ${ln} does not occur in the given proof`)
        reachable.add(ln)
        for (let i = 0; i < current_line.dependencies.length; i++) {
            const dep = current_line.dependencies[i]
            if (!reachable.has(dep)) stack.push(dep)
        }
    }
    for (let i = 0; i < proof.length; i++) {
        if (proof[i].reason === 'Premise') {
            reachable.add(proof[i].line_number)
        }
    }

    const new_proof: ProofLine[] = []
    let shift_down_by = 0
    const line_number_map: { [line_number: number]: number } = {}
    for (let i = 0; i < proof.length; i++) {
        const pl = proof[i]
        if (reachable.has(pl.line_number)) {
            const mapped_ln = pl.line_number - shift_down_by
            line_number_map[pl.line_number] = mapped_ln
            new_proof.push({
                ...pl,
                assumption_lines: pl.assumption_lines.map((aln) => line_number_map[aln]),
                line_number: mapped_ln,
                dependencies: pl.dependencies.map((dln) => line_number_map[dln])
            })
        } else {
            shift_down_by++
        }
    }
    return new_proof
}

const system_proof_from_proof_info_map = (i2: FastSequentMap<ProofInfo>, root_sequent: Sequent | undefined): ProofLine[] => {
    if (i2.entries.length === 0)
        return []
    // The root is the first line that derives the root sequent (an earlier derivation of the
    // same sequent inside a detour is reused). Premises are always registered before any other
    // line, but the root can itself be a premise, so keep every premise as well.
    const found_root_index = defined(root_sequent) ? i2.indexOf(root_sequent) : -1
    const root_index = found_root_index === -1 ? i2.entries.length - 1 : found_root_index
    let last_index = root_index
    for (let index = root_index + 1; index < i2.entries.length; index++)
        if (i2.entries[index].value.reason === 'Premise')
            last_index = index
    const assumptions_map: { [id: string]: number } = {}
    const proof_so_far: ProofLine[] = []
    const line_number_map = new FastSequentMap<number>()
    for (let index = 0; index <= last_index; index++) {
        const { key: seq, value: proof_info } = i2.entries[index]
        const new_line_number = index + 1
        const seq_entries = ctxEntriesIter(seq.assumptions)
        if (proof_info.reason === 'Premise' || proof_info.reason === 'Assumption') {
            assumptions_map[exactAstKey(seq_entries[0][1])] = new_line_number
        }
        line_number_map.set(seq, new_line_number)
        const assumption_lines: number[] = seq_entries
            .map(([, type]) => assumptions_map[exactAstKey(type)] ?? -1)
            .sort((a, b) => a - b)
        const dependencies: number[] = proof_info.child_sequents.map((cs) => line_number_map.get(cs) ?? -1)
        proof_so_far.push({
            assumption_lines,
            reason: proof_info.reason,
            line_number: new_line_number,
            dependencies,
            statement: seq.conclusion
        })
    }
    return prune_proof(proof_so_far, root_index + 1)
}

export type ProofLineDisplay = { as: string, ln: number, statement: string, reason: string }
const display_proof_line = <T>(line: ProofLineWithStatement<T>, statement_to_string: (s: T) => string, reason_map?: (reason: string) => string): ProofLineDisplay => ({
    as: line.assumption_lines.map((a) => a === undefined ? 'undefined' : a).join(','),
    ln: line.line_number,
    statement: statement_to_string(line.statement),
    reason: `${line.dependencies.join(',')}${line.dependencies.length === 0 ? '' : ' '}${defined(reason_map) ? reason_map(line.reason) : line.reason}`
})

export function display_proof(proof: ProofLine[], statement_to_string?: (s: Ast) => string, reason_map?: (reason: string) => string): ProofLineDisplay[]
export function display_proof<T>(proof: ProofLineWithStatement<T>[], statement_to_string: (s: T) => string, reason_map?: (reason: string) => string): ProofLineDisplay[]
export function display_proof<T>(proof: ProofLineWithStatement<T>[], statement_to_string?: (s: T) => string, reason_map?: (reason: string) => string): ProofLineDisplay[] {
    const renderStatement = statement_to_string ?? ((statement: T) => ast_to_string(statement as Ast))
    return proof.map((line) => display_proof_line(line, renderStatement, reason_map))
}
