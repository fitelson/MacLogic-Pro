// Regression tests for the UI-logic findings of the 2026-12-15 code review:
// M2 (Sequent/Theorem substitution is built from the application parser's own elaboration, in rule
// order, with no fallback to the bare letter) and L15 (which countermodel constants need explaining).
import { Sequent } from 'coastline/src/construction/sequent'
import { ast_to_string } from 'coastline/src/lambda_pi/utilities'
import { interaction, MacLogicInput, MacLogicState } from '../../src/components/MacLogicConstructor/construction_interaction'
import { InteractionController } from '../../src/components/MacLogicConstructor/interaction_controller'
import { MacLogicIIInputerParser } from '../../src/components/MacLogicConstructor/interfaces/maclogic_ii_input_parser'
import { elaborate_sequent_substitution, parse_sequent_substitution, proven_sequent_substitution_from_elaboration } from '../../src/components/MacLogicConstructor/parse_sequent_substitution'
import { is_proven_sequent } from '../../src/components/MacLogicConstructor/proven_sequent'
import { conventionalElementName, constantsNeedingExplanation } from '../../src/components/MacLogicConstructor/prover/countermodel-constants'

const input_parser = new MacLogicIIInputerParser()

const problem = (assumptions: string, conclusion: string): Sequent => {
    const parsed = input_parser.parse_and_elaborate_sequent(assumptions, conclusion)
    if (!('assumptions' in parsed) || !('conclusion' in parsed))
        throw new Error(`Could not parse ${assumptions} ⊢ ${conclusion}: ${JSON.stringify(parsed)}`)
    return parsed
}

// Starts the problem and selects a Sequent/Theorem rule, leaving the substitution request pending.
const start_with_rule = (assumptions: string, conclusion: string, rule: string) => {
    const ic = new InteractionController<MacLogicState, MacLogicInput>(interaction)
    ic.step({ type: 'Problem', value: problem(assumptions, conclusion) })
    const state = ic.step({ type: 'Tactic', value: rule } as MacLogicInput)
    const request = state.request
    if (request === undefined || request.type !== 'SequentOrTheoremSubstitution')
        throw new Error(`Expected a SequentOrTheoremSubstitution request, got ${JSON.stringify(request?.type)}`)
    return { ic, state, variable_ids: request.variable_ids }
}

const substitution_strings = (sub: ReturnType<typeof parse_sequent_substitution>): { [id: string]: string } | undefined =>
    sub === undefined ? undefined : Object.fromEntries(Object.entries(sub).map(([id, ps]) => [id, ast_to_string(ps.proof)]))

describe('Sequent/Theorem substitution (M2)', () => {
    // Same expectations as the Cypress case 'disables the okay button when a substitution instance is invalid ...'.
    describe('C → D, ~D ⊢ ~C with mt', () => {
        const accepted = [['A', 'B'], ['C', 'D'], ['Ha', 'Hb'], ['', ''], ['A', ''], ['', 'A'], ['A', 'A']]
        const rejected = [['9i4jowfe', 'A'], ['A', '9i4jowfe'], ['Dd', 'C'], ['C', 'Dd'], ['Ha', 'Hab'], ['Hx', 'A'], ['Hx', '\\AxFa']]
        test.each(accepted)('accepts A := %p, B := %p', (A, B) => {
            const { state, variable_ids } = start_with_rule('C → D, ~D', '~C', 'mt')
            expect(variable_ids).toEqual(['A', 'B'])
            expect(parse_sequent_substitution(input_parser, state.problem_ctx, variable_ids, { A, B })).toBeDefined()
        })
        test.each(rejected)('rejects A := %p, B := %p', (A, B) => {
            const { state, variable_ids } = start_with_rule('C → D, ~D', '~C', 'mt')
            expect(parse_sequent_substitution(input_parser, state.problem_ctx, variable_ids, { A, B })).toBeUndefined()
        })
    })

    test('an empty or missing field stands for the letter itself', () => {
        const { state, variable_ids } = start_with_rule('C → D, ~D', '~C', 'mt')
        const from_empty = parse_sequent_substitution(input_parser, state.problem_ctx, variable_ids, { A: '  ' })
        expect(substitution_strings(from_empty)).toEqual({ A: 'A', B: 'B' })
    })

    test('primed letters and primed constants are substituted, not replaced by the bare letter', () => {
        const { state, variable_ids } = start_with_rule('A\' → Fa\', ~Fa\'', '~A\'', 'mt')
        const sub = parse_sequent_substitution(input_parser, state.problem_ctx, variable_ids, { A: 'A\'', B: 'Fa\'' })
        expect(substitution_strings(sub)).toEqual({ A: 'A\'', B: 'F a\'' })
    })

    test('the kernel accepts the primed substitution and the rule closes the problem', () => {
        const { ic, state, variable_ids } = start_with_rule('A\' → Fa\', ~Fa\'', '~A\'', 'mt')
        const sub = parse_sequent_substitution(input_parser, state.problem_ctx, variable_ids, { A: 'A\'', B: 'Fa\'' })
        if (sub === undefined) throw new Error('expected a substitution')
        const after = ic.step({ type: 'SequentOrTheoremSubstitution', value: sub })
        expect(after.error).toBeUndefined()
        expect(ic.last_error).toBeUndefined()
        expect(after.mode).toEqual('Finished')
    })

    test('letters are elaborated in rule order, each in the ctx left by the ones before it', () => {
        const { state, variable_ids } = start_with_rule('C → D, ~D', '~C', 'mt')
        // H is a 1-place predicate after A, so B := Hab (2-place) is the one that fails, whatever the key order.
        const elaborations = elaborate_sequent_substitution(input_parser, state.problem_ctx, variable_ids, { B: 'Hab', A: 'Ha' })
        expect(is_proven_sequent(elaborations.A)).toBe(true)
        expect(is_proven_sequent(elaborations.B)).toBe(false)
        expect(elaborations.B).toBeDefined()
        expect(proven_sequent_substitution_from_elaboration(variable_ids, elaborations)).toBeUndefined()
    })

    test('letters after the first failure are left unchecked, and nothing is substituted', () => {
        const { state, variable_ids } = start_with_rule('C → D, ~D', '~C', 'mt')
        const elaborations = elaborate_sequent_substitution(input_parser, state.problem_ctx, variable_ids, { A: '9i4jowfe', B: 'C' })
        expect(is_proven_sequent(elaborations.A)).toBe(false)
        expect(elaborations.B).toBeUndefined()
        expect(proven_sequent_substitution_from_elaboration(variable_ids, elaborations)).toBeUndefined()
    })

    test('a symbol cannot change type against the problem ctx', () => {
        const { state, variable_ids } = start_with_rule('C → D, ~D', '~C', 'mt')
        expect(parse_sequent_substitution(input_parser, state.problem_ctx, variable_ids, { A: 'Cc', B: 'D' })).toBeUndefined()
        expect(parse_sequent_substitution(input_parser, state.problem_ctx, variable_ids, { A: 'B', B: 'Bc' })).toBeUndefined()
    })
})

describe('countermodel constants (L15)', () => {
    const greek = (n: number) => ['α', 'β', 'γ', 'δ'][n] ?? `d${n}`

    test('conventional names', () => {
        expect(conventionalElementName('a')).toEqual('α')
        expect(conventionalElementName('c')).toEqual('γ')
        expect(conventionalElementName('a\'')).toBeUndefined()
        expect(conventionalElementName('ab')).toBeUndefined()
    })

    test('plain constants that follow a ↦ α, b ↦ β need no explanation', () => {
        expect(constantsNeedingExplanation({ a: 0, b: 1 }, greek)).toEqual([])
        expect(constantsNeedingExplanation({}, greek)).toEqual([])
    })

    test('primed constants are always explained', () => {
        expect(constantsNeedingExplanation({ a: 0, 'a\'': 1 }, greek)).toEqual([{ name: 'a\'', element: 'β' }])
    })

    test('a plain constant shown under another letter is explained', () => {
        expect(constantsNeedingExplanation({ c: 0 }, greek)).toEqual([{ name: 'c', element: 'α' }])
        expect(constantsNeedingExplanation({ b: 0, a: 0 }, greek)).toEqual([{ name: 'b', element: 'α' }])
    })
})
