import { defined, last } from 'coastline/src/utilities'
import { Sequent, sequent } from 'coastline/src/construction/sequent'
import { Application, Ast, Constant, Lambda, Variable } from 'coastline/src/lambda_pi/ast'
import { to_beta_normal_form } from 'coastline/src/lambda_pi/to_beta_normal_form'
import { ast_to_string, is_application, is_constant, is_lambda, is_variable } from 'coastline/src/lambda_pi/utilities'
import { Ctx, display_ctx } from 'coastline/src/logical_framework/ctx'
import { Env } from 'coastline/src/logical_framework/env'
import { SequentMap } from 'coastline/src/logical_framework/sequent_map'
import { is_kind_sort, Sort } from 'coastline/src/logical_framework/sort'
import { display_sort_error, is_sort_error } from 'coastline/src/logical_framework/sort_errors'
import { strengthen_ctx } from 'coastline/src/logical_framework/strengthen_ctx'
import { synthesize } from 'coastline/src/logical_framework/synthesize_type'
import { mk_map } from 'coastline/src/map/RecursiveMap'
import { sig } from './construction_interaction'
import { use_newest_variables } from 'coastline/src/construction/use_newest_variables'
import { ml_wrapped } from './ml_wrapped'
import { syntactic_equality } from 'coastline/src/lambda_pi/syntactic_equality'
import { substitute } from 'coastline/src/lambda_pi/substitute'
import { ov } from 'coastline/src/lambda_pi/shorthands'
import { separate_normalized_application } from 'coastline/src/lambda_pi/separate_normalized_constant_application'
import { beta_eta_equality } from 'coastline/src/lambda_pi/beta_eta_equality'
import { free_variables } from 'coastline/src/lambda_pi/free_variables'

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

function mkMapIter(entries: [string, Ast][]): Ctx {
    let result: Ctx = mk_map()
    for (let i = 0; i < entries.length; i++) {
        result = result.add(entries[i][0], entries[i][1])
    }
    return result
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
const compute_minimal_ctx = (as_map: { [id: string]: string }, ctx: Ctx, ast: Ast): Ctx => mkMapIter(
    ctxEntriesIter(strengthen_ctx(ctx, ast))
        .filter(([, type]) => is_relevant_type(type))
        .map<[string, Ast]>(([id, type]) => [as_map[id] ?? id, type])
)
const lambda_sequent = (l: Lambda): Sequent => sequent(mk_map([l.bound.id, l.type]), l.type)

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

const investigate_with_ctx = (
    proof_map: FastSequentMap<ProofInfo>,
    canon_as_map: FastSequentMap<string>,
    as_map: { [id: string]: string },
    ctx: Ctx,
    ast: Ast
): Sequent[] => {
    const minimal_ctx = compute_minimal_ctx(as_map, ctx, ast)
    const type = synthesize(new Env(sig, ctx, mk_map()), ast)
    if (is_sort_error(type))
        throw new Error(`Sort Error:\n${JSON.stringify(display_sort_error(type))}\nCtx:${JSON.stringify(display_ctx(ctx))}`)
    if (is_variable(ast) || is_constant(ast)) {
        return [sequent(minimal_ctx, type)]
    } else if (is_application(ast)) {
        if (!is_relevant_type(type))
            return [sequent(minimal_ctx, type)]
        const { head, args } = separate_normalized_application(ast)
        const ast_sequent = sequent(minimal_ctx, rename_qs_result_bound_variable(head.id, args, type))
        const child_sequents: Sequent[] = []
        for (let i = 0; i < args.length; i++) {
            const arg_seqs = investigate_with_ctx(proof_map, canon_as_map, as_map, ctx, args[i])
            for (let j = 0; j < arg_seqs.length; j++) {
                if (is_relevant_type(arg_seqs[j].conclusion)) {
                    child_sequents.push(arg_seqs[j])
                }
            }
        }
        proof_map.setIfAbsent(ast_sequent, { reason: head.id, child_sequents })
        return [ast_sequent]
    } else if (is_lambda(ast)) {
        const assumption_sequent = lambda_sequent(ast)
        const existing_ref = canon_as_map.get(assumption_sequent)
        const assumption_ref = exactAstKey(assumption_sequent.conclusion)
        if (existing_ref !== undefined) {
            as_map[assumption_ref] = existing_ref
        } else {
            canon_as_map.setIfAbsent(assumption_sequent, assumption_ref)
            as_map[assumption_ref] = assumption_ref
        }
        const relevant = is_relevant_type(ast.type)
        if (relevant) {
            proof_map.setIfAbsent(assumption_sequent, { reason: 'Assumption', child_sequents: [] })
        }
        const scope_sequents = investigate_with_ctx(proof_map, canon_as_map, as_map, ctx.add(ast.bound.id, ast.type), ast.scope)
        if (!relevant)
            return scope_sequents
        return [assumption_sequent, ...scope_sequents]
    }
    throw new Error(`Can't investigate this Ast:\n${ast_to_string(ast)}`)
}

export const ast_to_proof = (ast: Ast, target_sequent: Sequent): ProofLine[] => {
    const nf = to_beta_normal_form(ast)
    // we want the most recently declared variables used so that the minimal ctxs from lambdas don't include variables with
    // types equivalent to the types most recently declared.
    /* parameterized (the call to ml_wrapped is at least) */ const mr = use_newest_variables(mk_map(), nf, ml_wrapped)
    const proof_map = new FastSequentMap<ProofInfo>()
    const canon_as_map = new FastSequentMap<string>()
    const as_map: { [id: string]: string } = {}

    // Returns the sequent proved by the body under the premises: the root of the proof.
    const investigate_premises = (ctx: Ctx, inner_ast: Ast): Sequent | undefined => {
        if (is_lambda(inner_ast)) {
            const new_ctx = ctx.add(inner_ast.bound.id, inner_ast.type)
            if (is_relevant_type(inner_ast.type)) {
                const duplicated_premise = ctxEntriesIter(ctx).find(([, type]) => syntactic_equality(type, inner_ast.type))
                if (defined(duplicated_premise))
                    return investigate_premises(new_ctx, substitute(ov(duplicated_premise[0]), inner_ast.bound, inner_ast.scope))
                proof_map.setIfAbsent(lambda_sequent(inner_ast), { reason: 'Premise', child_sequents: [] })
            }
            return investigate_premises(new_ctx, inner_ast.scope)
        }
        const body_sequents = investigate_with_ctx(proof_map, canon_as_map, as_map, ctx, inner_ast)
        return body_sequents[body_sequents.length - 1]
    }

    // The proof ends at the line for the root sequent, not at the first line that happens to
    // equal the target sequent: with an unused or duplicated premise the root's minimal ctx is
    // smaller than the target's, and no line ever equals the target.
    const root_sequent = investigate_premises(mk_map(), mr)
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
