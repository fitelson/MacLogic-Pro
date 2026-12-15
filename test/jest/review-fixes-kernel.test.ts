// Regression tests for the kernel findings of the 2026-12-15 code review
// (H1 unused/duplicate premises + detour, H2 `$x_1` from qs2/qs4,
// H3 controller recovery after a throw, L1 eigenvariable leak, L2, L3).
import { Sequent, sequent } from 'coastline/src/construction/sequent'
import { Ast } from 'coastline/src/lambda_pi/ast'
import { app, imv, iv, la, ov, ovlist } from 'coastline/src/lambda_pi/shorthands'
import { ast_to_string } from 'coastline/src/lambda_pi/utilities'
import { mk_map } from 'coastline/src/map/RecursiveMap'
import { sub_problem } from 'coastline/src/construction/check_proof_insert'
import { interaction, MacLogicInput, MacLogicState } from '../../src/components/MacLogicConstructor/construction_interaction'
import { InteractionController } from '../../src/components/MacLogicConstructor/interaction_controller'
import { MacLogicIIInputerParser } from '../../src/components/MacLogicConstructor/interfaces/maclogic_ii_input_parser'
import { and, exists, forall, i, ml, not, pred } from '../../src/components/MacLogicConstructor/maclogic_shorthands'
import { proven_sequent } from '../../src/components/MacLogicConstructor/proven_sequent'
import { HideAssumption, hide_assumptions_in_problems } from '../../src/components/MacLogicConstructor/assumption_hiding_proof_insert'
import { assert_linear_proof_is_valid } from '../../src/components/MacLogicConstructor/assert_linear_proof_is_valid'
import { Continue, RunSerially, StartInteraction, Update, UserInput, WaitFor, While } from 'coastline/src/interaction/interaction'

const input_parser = new MacLogicIIInputerParser()

const problem = (assumptions: string, conclusion: string): Sequent => {
    const parsed = input_parser.parse_and_elaborate_sequent(assumptions, conclusion)
    if (!('assumptions' in parsed) || !('conclusion' in parsed))
        throw new Error(`Could not parse ${assumptions} ⊢ ${conclusion}: ${JSON.stringify(parsed)}`)
    return parsed
}

const sequent_strings = (s: Sequent): string[] =>
    [...s.assumptions.entries().map(([id, type]) => `${id}: ${ast_to_string(type)}`), ast_to_string(s.conclusion)]

// No sub-problem shown to the user (and sent to TPG / Auto Prove) may contain a generated name like `$x_1`.
const expect_no_generated_names_in_problems = (state: MacLogicState) => {
    for (const { sequent: s } of state.problem_stack)
        for (const text of sequent_strings(s))
            expect(text.replace(/\$_\d+/g, '')).not.toContain('$')
}

const run = (start: Sequent, inputs: MacLogicInput[]): { ic: InteractionController<MacLogicState, MacLogicInput>, state: MacLogicState } => {
    const ic = new InteractionController(interaction)
    let state = ic.step({ type: 'Problem', value: start })
    expect_no_generated_names_in_problems(state)
    for (const input of inputs) {
        state = ic.step(input)
        expect_no_generated_names_in_problems(state)
    }
    // A finished proof must also pass the linear validator when checked from outside the interaction.
    if (state.proof !== undefined)
        assert_linear_proof_is_valid(state.proof, state.main_problem!)
    return { ic, state }
}

const proof_strings = (state: MacLogicState): string[] =>
    (state.proof ?? []).map((line) => `${line.assumption_lines.join(',')} | ${ast_to_string(line.statement)} | ${line.dependencies.join(',')} ${line.reason}`)

const [x] = ovlist('x')
const F = (t: Ast) => app(ov('F'), t)
const F_phi = proven_sequent(mk_map(['F', pred(1)]), la(x, i, F(x)), pred(1))

describe('H1: unused or duplicated premises plus a detour', () => {
    const detour: MacLogicInput[] = [
        { type: 'Tactic', value: 'dn' },
        { type: 'Tactic', value: 'noti' },
        { type: 'Tactic', value: 'note' },
        { type: 'Tactic', value: 'andi' }
    ]

    test('A, B ⊢ A & B (control: no unused premise)', () => {
        const { state } = run(problem('A, B', 'A & B'), detour)
        expect(state.proof).toBeDefined()
        expect(ast_to_string(state.proof![state.proof!.length - 1].statement)).toEqual('ml (and A B)')
    })

    test('A, B, D ⊢ A & B (unused premise)', () => {
        const { state } = run(problem('A, B, D', 'A & B'), detour)
        expect(state.proof).toBeDefined()
        const proof = state.proof!
        expect(ast_to_string(proof[proof.length - 1].statement)).toEqual('ml (and A B)')
        expect(proof.filter((line) => line.reason === 'Premise').map((line) => ast_to_string(line.statement)))
            .toEqual(['ml A', 'ml B', 'ml D'])
        expect(proof[proof.length - 1].reason).toEqual('andi')
    })

    test('A, B, A ⊢ A & B (duplicated premise)', () => {
        const { state } = run(problem('A, B, A', 'A & B'), detour)
        expect(state.proof).toBeDefined()
        const proof = state.proof!
        expect(ast_to_string(proof[proof.length - 1].statement)).toEqual('ml (and A B)')
        expect(proof.filter((line) => line.reason === 'Premise').map((line) => ast_to_string(line.statement)))
            .toEqual(['ml A', 'ml B'])
    })

    test('A, D ⊢ A (conclusion is a premise, with an unused premise)', () => {
        const { state } = run(problem('A, D', 'A'), [])
        expect(state.proof).toBeDefined()
    })
})

describe('H2: qs2/qs4 never expose the signature variable $x_1', () => {
    const no_generated_names = (state: MacLogicState) => {
        for (const line of proof_strings(state))
            expect(line).not.toContain('$')
    }

    test('⊢ ~(∀x)Fx → (∃x)~Fx by impi, qs4', () => {
        const { state } = run(problem('', '~(∀x)Fx → (∃x)~Fx'), [
            { type: 'Tactic', value: 'impi' },
            { type: 'Tactic', value: 'qs4' },
            { type: 'QuantifierShiftSubstitution', value: F_phi }
        ])
        expect(state.proof).toBeDefined()
        no_generated_names(state)
        expect(proof_strings(state)).toContain(`1 | ${ast_to_string(ml(exists(x, not(F(x)))))} | 1 qs4`)
    })

    test('⊢ ~(∃x)Fx → (∀x)~Fx by impi, qs2', () => {
        const { state } = run(problem('', '~(∃x)Fx → (∀x)~Fx'), [
            { type: 'Tactic', value: 'impi' },
            { type: 'Tactic', value: 'qs2' },
            { type: 'QuantifierShiftSubstitution', value: F_phi }
        ])
        expect(state.proof).toBeDefined()
        no_generated_names(state)
    })

    test('~(∃x)Fx ⊢ ~Fa by qs2, foralle a: line 2 is displayed with the bound variable x', () => {
        const { state } = run(problem('~(∃x)Fx', '~Fa'), [
            { type: 'Tactic', value: 'qs2' },
            { type: 'QuantifierShiftSubstitution', value: F_phi },
            { type: 'Tactic', value: 'foralle' },
            { type: 'AnyFreeVariable', value: 'a' }
        ])
        expect(state.proof).toBeDefined()
        no_generated_names(state)
        expect(ast_to_string(state.proof![1].statement)).toEqual(ast_to_string(ml(forall(x, not(F(x))))))
    })

    test('~(∀x)Fx ⊢ (∃x)~Fx & (∃x)~Fx by andi, qs4, qs4 (QS line used under andi)', () => {
        const { state } = run(problem('~(∀x)Fx', '(∃x)~Fx & (∃x)~Fx'), [
            { type: 'Tactic', value: 'andi' },
            { type: 'Tactic', value: 'qs4' },
            { type: 'QuantifierShiftSubstitution', value: F_phi },
            { type: 'Tactic', value: 'qs4' },
            { type: 'QuantifierShiftSubstitution', value: F_phi }
        ])
        expect(state.proof).toBeDefined()
        no_generated_names(state)
        expect(ast_to_string(state.proof![state.proof!.length - 1].statement))
            .toEqual(ast_to_string(ml(and(exists(x, not(F(x))), exists(x, not(F(x)))))))
    })
})

describe('H3: InteractionController survives an exception thrown by the interaction', () => {
    test('a throwing input leaves the previous state in place and the controller usable', () => {
        const ic = new InteractionController(interaction)
        ic.step({ type: 'Problem', value: problem('A, B', 'A & B') })
        const before = ic.state
        // The interaction expects a Tactic here, so this input throws inside the generator.
        expect(() => ic.step({ type: 'ConfirmCompleted' } as MacLogicInput)).toThrow(/Expected 'Tactic'/)
        expect(ic.last_error).toBeInstanceOf(Error)
        expect(ic.state).toBeDefined()
        expect(ic.state.mode).toEqual('EnterTactic')
        expect(sequent_strings(ic.state.problem_stack[0].sequent)).toEqual(sequent_strings(before.problem_stack[0].sequent))
        // Before the fix the next call returned `undefined`.
        const after = ic.step({ type: 'Tactic', value: 'andi' })
        expect(after).toBeDefined()
        expect(after.proof).toBeDefined()
        expect(ic.last_error).toBeUndefined()
    })

    test('undo and redo stacks are rebuilt by the recovery', () => {
        const ic = new InteractionController(interaction)
        ic.step({ type: 'Problem', value: problem('A & B', 'B & A') })
        ic.step({ type: 'Tactic', value: 'ande' })
        ic.step({ type: 'Tactic', value: 'andi' })
        ic.undo()
        expect(ic.state.can_undo).toBe(true)
        expect(ic.state.can_redo).toBe(true)
        const stack_before = ic.state.problem_stack.map(({ sequent: s }) => sequent_strings(s))
        expect(() => ic.step({ type: 'ConfirmCompleted' } as MacLogicInput)).toThrow()
        expect(ic.state.can_undo).toBe(true)
        expect(ic.state.can_redo).toBe(true)
        expect(ic.state.problem_stack.map(({ sequent: s }) => sequent_strings(s))).toEqual(stack_before)
        expect(ic.redo().proof).toBeDefined()
        expect(ic.undo().proof).toBeUndefined()
        expect(ic.undo().can_undo).toBe(false)
        expect(ic.undo()).toBeDefined()
    })

    test('undo, redo and forgetful_undo never yield an undefined state after a throw', () => {
        const ic = new InteractionController(interaction)
        ic.step({ type: 'Problem', value: problem('A', 'A & A') })
        expect(() => ic.step({ type: 'UnifyingAssumption', value: 0 })).toThrow()
        expect(ic.undo()).toBeDefined()
        expect(ic.redo()).toBeDefined()
        expect(ic.forgetful_undo()).toBeDefined()
        expect(ic.step({ type: 'Tactic', value: 'andi' }).proof).toBeDefined()
    })

    test('an interaction that throws while it is being replayed freezes on the last valid state', () => {
        let updates = 0
        const flaky = StartInteraction<{ n: number }, number>({ n: 0 }, While(() => true, RunSerially([
            WaitFor(UserInput((state, input) => {
                if (input < 0) throw new Error('negative')
                return Continue({ n: state.n + input })
            })),
            // Not deterministic on purpose: throws the second time the first input is processed.
            Update((state) => { if (++updates === 3) throw new Error('replay failed'); return state })
        ])))
        const ic = new InteractionController(flaky)
        expect(ic.step(1)).toEqual({ n: 1 })
        expect(ic.step(2)).toEqual({ n: 3 })
        expect(() => ic.step(-1)).toThrow('negative')
        expect(ic.state).toEqual({ n: 3 })
        expect(ic.step(5)).toEqual({ n: 3 })
        expect(ic.undo()).toEqual({ n: 3 })
        expect(ic.restart()).toEqual({ n: 0 })
        expect(ic.step(4)).toEqual({ n: 4 })
    })

    test('restart clears the history', () => {
        const ic = new InteractionController(interaction)
        ic.step({ type: 'Problem', value: problem('A', 'A & A') })
        ic.restart()
        expect(() => ic.step({ type: 'Tactic', value: 'andi' })).toThrow(/Expected 'Problem'/)
        expect(ic.state.mode).toEqual(ic.restart().mode)
        expect(ic.step({ type: 'Problem', value: problem('A', 'A & A') }).mode).toEqual('EnterTactic')
    })
})

describe('L1: QS/AV tactics keep branch-local eigenvariables out of problem_ctx', () => {
    const [a, y] = ovlist('a', 'y')
    const R = (s: Ast, t: Ast) => app(app(ov('R'), s), t)

    test('(∀x)(∀y)~Rxy ⊢ (∀x)~(∃y)Rxy by foralli (a), qs1', () => {
        const ic = new InteractionController(interaction)
        ic.step({ type: 'Problem', value: problem('(∀x)(∀y)~Rxy', '(∀x)~(∃y)Rxy') })
        expect(ic.state.problem_ctx.entries().map(([id]) => id)).toEqual(['R'])
        let state = ic.step({ type: 'Tactic', value: 'foralli' })
        if (state.request?.type !== 'UnusedFreeVariable')
            throw new Error('Expected a request for an unused variable')
        state = ic.step({ type: 'UnusedFreeVariable', value: state.request.possible_names.indexOf('a') })
        ic.step({ type: 'Tactic', value: 'qs1' })
        state = ic.step({
            type: 'QuantifierShiftSubstitution',
            value: proven_sequent(mk_map<Ast>(['R', pred(2)], ['a', i]), la(y, i, R(a, y)), pred(1))
        })
        expect(state.problem_ctx.entries().map(([id]) => id)).toEqual(['R'])
        // Finish: (∀y)~Ray from the premise by ∀E with a.
        ic.step({ type: 'Tactic', value: 'foralle' })
        state = ic.step({ type: 'AnyFreeVariable', value: 'a' })
        expect(state.problem_ctx.entries().map(([id]) => id)).toEqual(['R'])
        expect(state.proof).toBeDefined()
        assert_linear_proof_is_valid(state.proof!, state.main_problem!)
        for (const line of proof_strings(state))
            expect(line).not.toContain('$')
    })
})

describe('L2: hide_assumptions_in_problems emits each sub-problem exactly once', () => {
    const [A, B, C] = ovlist('A', 'B', 'C')
    const sp = sub_problem(imv(0), sequent(mk_map<Ast>([iv(0).id, ml(A)], [iv(1).id, ml(B)]), ml(C)))

    test('no hidden assumptions keeps the sub-problem', () => {
        const out = hide_assumptions_in_problems([HideAssumption(ml(C), [])], [sp])
        expect(out.length).toEqual(1)
        expect(out[0].sequent.assumptions.entries().map(([id]) => id)).toEqual([iv(0).id, iv(1).id])
    })

    test('two hidden assumptions give one sub-problem with both removed', () => {
        const out = hide_assumptions_in_problems([HideAssumption(ml(C), [iv(0), iv(1)])], [sp])
        expect(out.length).toEqual(1)
        expect(out[0].sequent.assumptions.entries()).toEqual([])
    })

    test('a hidden assumption that is not present still throws', () => {
        expect(() => hide_assumptions_in_problems([HideAssumption(ml(C), [iv(7)])], [sp])).toThrow()
    })
})

describe('L3: UnifyingAssumptionOrConclusion index bound', () => {
    test('the conclusion index is rejected by the bound check when the conclusion does not unify', () => {
        const ic = new InteractionController(interaction)
        ic.step({ type: 'Problem', value: problem('A ↔ B, B ↔ C', 'A') })
        const state = ic.step({ type: 'Tactic', value: 'df' })
        expect(state.request?.type).toEqual('UnifyingAssumptionOrConclusion')
        expect(() => ic.step({ type: 'UnifyingAssumptionOrConclusion', value: 2 })).toThrow(/out of bounds: 2 is not within \[0, 2\)/)
        // and the controller is still on the request
        expect(ic.state.request?.type).toEqual('UnifyingAssumptionOrConclusion')
        expect(ic.step({ type: 'UnifyingAssumptionOrConclusion', value: 1 }).request).toBeUndefined()
    })

    test('the conclusion index is accepted when the conclusion unifies', () => {
        const ic = new InteractionController(interaction)
        ic.step({ type: 'Problem', value: problem('A ↔ B', 'B ↔ A') })
        ic.step({ type: 'Tactic', value: 'df' })
        expect(ic.step({ type: 'UnifyingAssumptionOrConclusion', value: 1 }).request).toBeUndefined()
    })
})
