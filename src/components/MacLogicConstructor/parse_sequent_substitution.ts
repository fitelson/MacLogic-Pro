import { Ctx } from 'coastline/src/logical_framework/ctx'
import { ProvenSequentSubstitution } from './construction_interaction'
import { InputParser } from './interfaces/input_parser'
import { is_proven_sequent, ProvenSequent } from './proven_sequent'

// The text for a rule letter that was left empty is the letter itself: `A` stays `A`.
const substitution_text = (variable_id: string, texts: { [variable_id: string]: string | undefined }): string => {
    const text = texts[variable_id]
    return text === undefined || text.trim().length === 0 ? variable_id : text
}

export type SequentSubstitutionElaboration<ParseError, ElaborationError> = {
    [variable_id: string]: ProvenSequent | ParseError | ElaborationError | undefined
}

/**
 * Parses and elaborates the text entered for each letter of a Sequent/Theorem rule, in the order of
 * `variable_ids`, with the application's own input parser. Each letter is elaborated in the ctx left by
 * the letters before it (starting from the problem's ctx), so a symbol cannot be used with two
 * different types. After the first letter that fails, the remaining letters are left `undefined`: they
 * have not been checked.
 *
 * This is the one source of truth for the Sequent/Theorem substitution dialog: what it marks as valid
 * here is exactly what is sent to the kernel by `proven_sequent_substitution_from_elaboration`.
 */
export const elaborate_sequent_substitution = <ParseError, ElaborationError>(
    input_parser: InputParser<ParseError, ElaborationError>,
    problem_ctx: Ctx,
    variable_ids: string[],
    texts: { [variable_id: string]: string | undefined }
): SequentSubstitutionElaboration<ParseError, ElaborationError> => {
    const elaborations: SequentSubstitutionElaboration<ParseError, ElaborationError> = {}
    let current_ctx = problem_ctx
    let failed = false
    for (const variable_id of variable_ids) {
        if (failed) {
            elaborations[variable_id] = undefined
            continue
        }
        const elaborated = input_parser.parse_and_elaborate_with_ctx(current_ctx, substitution_text(variable_id, texts))
        elaborations[variable_id] = elaborated
        if (is_proven_sequent(elaborated))
            current_ctx = elaborated.assumptions
        else
            failed = true
    }
    return elaborations
}

/**
 * The substitution to hand to the kernel, or `undefined` unless every letter elaborated.
 * There is no fallback to the bare letter: a letter whose text does not elaborate blocks the rule.
 */
export const proven_sequent_substitution_from_elaboration = (
    variable_ids: string[],
    elaborations: { [variable_id: string]: unknown }
): ProvenSequentSubstitution | undefined => {
    const substitution: ProvenSequentSubstitution = {}
    for (const variable_id of variable_ids) {
        const elaborated = elaborations[variable_id]
        if (!is_proven_sequent(elaborated))
            return undefined
        substitution[variable_id] = elaborated
    }
    return substitution
}

/** Convenience composition of the two functions above. */
export const parse_sequent_substitution = <ParseError, ElaborationError>(
    input_parser: InputParser<ParseError, ElaborationError>,
    problem_ctx: Ctx,
    variable_ids: string[],
    texts: { [variable_id: string]: string | undefined }
): ProvenSequentSubstitution | undefined =>
    proven_sequent_substitution_from_elaboration(variable_ids, elaborate_sequent_substitution(input_parser, problem_ctx, variable_ids, texts))
