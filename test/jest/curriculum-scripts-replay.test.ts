// Replays the Cypress curriculum scripts (test/cypress/support/maclogic_problem_test_scripts.ts)
// against the kernel, without a browser: every curriculum problem must have a script, and every
// script must finish its problem with a proof the linear validator accepts. Dialog answers are built
// the way the dialogs build them (Sequent/Theorem substitution through `parse_sequent_substitution`).
import { la, ov } from 'coastline/src/lambda_pi/shorthands'
import { ast_to_string } from 'coastline/src/lambda_pi/utilities'
import { root_directory } from '../../src/assets/maclogic_problems'
import { assert_linear_proof_is_valid } from '../../src/components/MacLogicConstructor/assert_linear_proof_is_valid'
import { interaction, MacLogicInput, MacLogicState } from '../../src/components/MacLogicConstructor/construction_interaction'
import { InteractionController } from '../../src/components/MacLogicConstructor/interaction_controller'
import { MacLogicIIInputerParser } from '../../src/components/MacLogicConstructor/interfaces/maclogic_ii_input_parser'
import { i, pred } from '../../src/components/MacLogicConstructor/maclogic_shorthands'
import { parse_sequent_substitution } from '../../src/components/MacLogicConstructor/parse_sequent_substitution'
import { is_problem_description, is_problem_directory, ProblemCommand, ProblemDescription, ProblemEntry } from '../../src/components/MacLogicConstructor/problem_browser'
import { is_proven_sequent } from '../../src/components/MacLogicConstructor/proven_sequent'
import { problem_test_scripts } from '../cypress/support/maclogic_problem_test_scripts'

const input_parser = new MacLogicIIInputerParser()

type CurriculumProblem = { path: string, description: ProblemDescription, scripts: ProblemCommand[][] | undefined }

const curriculum_problems = (entry: ProblemEntry, prefix: string): CurriculumProblem[] => {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name
    if (is_problem_directory(entry))
        return entry.entries.flatMap((e) => curriculum_problems(e, path))
    if (is_problem_description(entry))
        return [{ path, description: entry, scripts: entry.test_scripts ?? problem_test_scripts[path] }]
    throw new Error(`Unrecognized ProblemEntry at ${path}`)
}

// The kernel input a dialog would send for this script command, given the state the dialog is shown in.
const input_for_command = (command: ProblemCommand, state: MacLogicState): MacLogicInput => {
    if (command.type === 'SequentOrTheoremSubstitution') {
        const request = state.request
        if (request === undefined || request.type !== 'SequentOrTheoremSubstitution')
            throw new Error(`No Sequent/Theorem substitution was requested (request: ${JSON.stringify(request?.type)})`)
        const sub = parse_sequent_substitution(input_parser, state.problem_ctx, request.variable_ids, Object.fromEntries(command.value))
        if (sub === undefined)
            throw new Error(`The substitution ${JSON.stringify(command.value)} does not elaborate, so OK would be disabled`)
        return { type: 'SequentOrTheoremSubstitution', value: sub }
    }
    if (command.type === 'QuantifierShiftSubstitution') {
        const scope = input_parser.parse_ast(command.value.scope)
        if (input_parser.is_parse_error(scope))
            throw new Error(`Cannot parse the scope ${command.value.scope}`)
        const elaborated = input_parser.elaborate_ast_with_sort(state.problem_ctx, la(ov(command.value.variable), i, scope), pred(1))
        if (!is_proven_sequent(elaborated))
            throw new Error(`Cannot elaborate the scope ${command.value.scope}`)
        return { type: 'QuantifierShiftSubstitution', value: elaborated }
    }
    return command as MacLogicInput
}

const replay = (description: ProblemDescription, script: ProblemCommand[]): MacLogicState => {
    const start = input_parser.parse_and_elaborate_sequent(description.assumptions, description.conclusion)
    if (!('assumptions' in start) || !('conclusion' in start))
        throw new Error(`Cannot parse ${description.assumptions} ⊢ ${description.conclusion}`)
    const ic = new InteractionController<MacLogicState, MacLogicInput>(interaction)
    let state = ic.step({ type: 'Problem', value: start })
    script.forEach((command, index) => {
        state = ic.step(input_for_command(command, state))
        if (state.error !== undefined)
            throw new Error(`Command ${index} (${JSON.stringify(command)}) was refused: ${state.error.type}`)
    })
    return state
}

describe('curriculum test scripts', () => {
    const problems = curriculum_problems(root_directory, '')

    test('the curriculum is not empty', () => {
        expect(problems.length).toBeGreaterThan(200)
    })

    test('every curriculum problem has at least one non-empty test script', () => {
        const without_script = problems
            .filter(({ scripts }) => scripts === undefined || scripts.length === 0 || scripts.some((script) => script.length === 0))
            .map(({ path }) => path)
        expect(without_script).toEqual([])
    })

    test('every script key names a curriculum problem', () => {
        const paths = new Set(problems.map(({ path }) => path))
        expect(Object.keys(problem_test_scripts).filter((key) => !paths.has(key))).toEqual([])
    })

    const cases = problems.flatMap(({ path, description, scripts }) =>
        (scripts ?? []).map((script, index): [string, ProblemDescription, ProblemCommand[]] => [`${path} #${index}`, description, script]))

    test.each(cases)('%s finishes with a valid proof', (_name, description, script) => {
        const state = replay(description, script)
        expect(state.mode).toEqual('Finished')
        expect(state.request).toBeUndefined()
        if (state.proof === undefined || state.main_problem === undefined)
            throw new Error('The finished state has no proof')
        assert_linear_proof_is_valid(state.proof, state.main_problem)
        // No generated name may reach a displayed proof line (H2).
        for (const line of state.proof)
            expect(ast_to_string(line.statement)).not.toContain('$')
    })
})
