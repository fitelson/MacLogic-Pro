// Every Sequent/Theorem rule the kernel will apply (SI/TI) must be a valid sequent according to the
// real TPG prover. This guards the signature against an unsound rule, and the AST → TPG conversion
// (including ⋏ in `efq`) against a conversion that makes a valid rule look invalid.
import { Sequent, sequent } from 'coastline/src/construction/sequent'
import { Ast } from 'coastline/src/lambda_pi/ast'
import { ov } from 'coastline/src/lambda_pi/shorthands'
import { is_constant } from 'coastline/src/lambda_pi/utilities'
import { mk_map } from 'coastline/src/map/RecursiveMap'
import { Sig2 } from 'coastline/src/logical_framework/sig2'
import { is_sequent_or_theorem_id, separate_propositions_assumptions_and_conclusion, sig } from '../../src/components/MacLogicConstructor/construction_interaction'
import { instantiate_rule_directly } from '../../src/components/MacLogicConstructor/instantiate_rule'
import { ml, not } from '../../src/components/MacLogicConstructor/maclogic_shorthands'
import { sequentToTpgInput } from '../../src/components/MacLogicConstructor/prover/ast-to-tpg'
import { checkValidity, clearValidityCache } from '../../src/components/MacLogicConstructor/prover/tpg-wrapper'

const sequent_and_theorem_rules = (): [string, Ast][] => {
    const rules: [string, Ast][] = []
    for (let s: Sig2 = sig; !s.is_empty(); s = s.tail()) {
        const [key, type] = s.head()
        if (is_constant(key) && is_sequent_or_theorem_id(key.id))
            rules.push([key.id, type])
    }
    return rules.sort(([a], [b]) => a.localeCompare(b))
}

const rule_instance = (rule: Ast, value_for: (letter: string) => Ast): Sequent => {
    const { propositions } = separate_propositions_assumptions_and_conclusion(rule)
    const substitution: { [letter: string]: Ast } = {}
    for (const { id } of propositions)
        substitution[id] = value_for(id)
    const [assumptions, conclusion] = instantiate_rule_directly(rule, substitution)
    return sequent(mk_map(...assumptions.map((a, index): [string, Ast] => [`$_${index}`, ml(a)])), ml(conclusion))
}

describe('TPG validity sweep over the Sequent/Theorem rules', () => {
    const rules = sequent_and_theorem_rules()

    beforeEach(() => clearValidityCache())

    test('the signature has all 51 rules', () => {
        expect(rules.length).toBe(51)
        expect(new Set(rules.map(([id]) => id)).size).toBe(51)
    })

    test.each(rules)('%s is valid with its own letters', async (_id, rule) => {
        const input = sequentToTpgInput(rule_instance(rule, (letter) => ov(letter)))
        const result = await checkValidity(input)
        expect({ input, valid: result.valid, error: result.error }).toEqual({ input, valid: true, error: undefined })
    })

    test.each(rules)('%s is valid with negated letters', async (_id, rule) => {
        const input = sequentToTpgInput(rule_instance(rule, (letter) => not(ov(letter))))
        const result = await checkValidity(input)
        expect({ input, valid: result.valid, error: result.error }).toEqual({ input, valid: true, error: undefined })
    })

    test('efq is sent to TPG with the reserved symbol for ⋏', () => {
        const efq = rules.find(([id]) => id === 'efq')
        if (efq === undefined) throw new Error('efq is missing from the signature')
        expect(sequentToTpgInput(rule_instance(efq[1], (letter) => ov(letter)))).toEqual('($ ∧ ¬$) |= A')
    })
})
