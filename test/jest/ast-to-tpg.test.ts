import { app, con, ov } from 'coastline/src/lambda_pi/shorthands'
import { is_sequent, sequent } from 'coastline/src/construction/sequent'
import { mk_map } from 'coastline/src/map/RecursiveMap'
import { Parser } from '../../src/lib/tpg'
import { ml, pred } from '../../src/components/MacLogicConstructor/maclogic_shorthands'
import { astToTpgString, sequentToTpgInput } from '../../src/components/MacLogicConstructor/prover/ast-to-tpg'
import { MacLogicIIInputerParser } from '../../src/components/MacLogicConstructor/interfaces/maclogic_ii_input_parser'
import { TPG_RESERVED_SYMBOL } from '../../src/components/MacLogicConstructor/prover/types'
import { checkValidity, clearValidityCache } from '../../src/components/MacLogicConstructor/prover/tpg-wrapper'

describe('TPG conversion edge cases', () => {
  beforeEach(clearValidityCache)

  test('preserves and parses primed predicate and individual names', async () => {
    const primedAtom = app(ov("P'"), ov("a'"))
    const input = sequentToTpgInput(sequent(mk_map(['h', ml(primedAtom)]), ml(primedAtom)))

    expect(input).toBe("P'a' |= P'a'")
    expect(() => new Parser().parseInput(input)).not.toThrow()
    await expect(checkValidity(input, 1000)).resolves.toMatchObject({ valid: true })
  })

  test('continues to parse numbered predicate and individual names', async () => {
    const input = 'P12a3 |= P12a3'

    expect(() => new Parser().parseInput(input)).not.toThrow()
    await expect(checkValidity(input, 1000)).resolves.toMatchObject({ valid: true })
  })

  test('skips predicate-type context declarations', () => {
    const atom = app(ov('F'), ov('a'))
    const input = sequentToTpgInput(sequent(
      mk_map(['F', pred(1)], ['h', ml(atom)]),
      ml(atom)
    ))

    expect(input).toBe('Fa |= Fa')
  })
})

// H5 and H6 of the 2026-12-15 review. ⋏ used to be sent as `(Zfalsum ∧ ¬Zfalsum)`, which TPG reads
// as the predicate Z applied to the terms f, a, l, s, u, m.
describe('⋏ and ⊤ are encoded with the reserved 0-place symbol', () => {
  beforeEach(clearValidityCache)

  const tpgInput = (assumptions: string, conclusion: string): string => {
    const parsed = new MacLogicIIInputerParser().parse_and_elaborate_sequent(assumptions, conclusion)
    if (!is_sequent(parsed)) throw new Error(`could not parse ${assumptions} ⊢ ${conclusion}`)
    return sequentToTpgInput(parsed)
  }

  test('the encoding itself', () => {
    expect(TPG_RESERVED_SYMBOL).toBe('$')
    expect(astToTpgString(con('absurd'))).toBe('($ ∧ ¬$)')
    expect(astToTpgString(ml(con('absurd')))).toBe('($ ∧ ¬$)')
    expect(astToTpgString(con('taut'))).toBe('($ ∨ ¬$)')
    expect(tpgInput('A', '⋏')).toBe('A |= ($ ∧ ¬$)')
    expect(tpgInput('A → ⋏', '~A')).toBe('(A → ($ ∧ ¬$)) |= ¬A')
    expect(tpgInput('(∀u)Fu', '⋏')).toBe('∀uFu |= ($ ∧ ¬$)')
    for (const input of ['A |= ($ ∧ ¬$)', '|= ($ ∨ ¬$)', '∀uFu |= ($ ∧ ¬$)', '∀sFs, ¬Fa |= ($ ∧ ¬$)', 'Z |= ($ ∧ ¬$)'])
      expect(() => new Parser().parseInput(input)).not.toThrow()
  })

  test('(∀u)Fu ⊢ ⋏ is checked (bound u is no longer mistaken for a term of the encoding)', async () => {
    const r = await checkValidity(tpgInput('(∀u)Fu', '⋏'), 5000)
    expect(r.error).toBeUndefined()
    expect(r.valid).toBe(false)
    expect(Object.keys(r.counterModel!.predicates)).toEqual(['F'])
    expect(r.counterModel!.constants).toEqual({})
  })

  test('(∀s)Fs, ~Fa ⊢ ⋏ is valid', async () => {
    const r = await checkValidity(tpgInput('(∀s)Fs, ~Fa', '⋏'), 5000)
    expect(r.error).toBeUndefined()
    expect(r.valid).toBe(true)
  })

  test('Z ⊢ ⋏ has the countermodel Z = true (no arity clash with the encoding)', async () => {
    const r = await checkValidity(tpgInput('Z', '⋏'), 5000)
    expect(r.error).toBeUndefined()
    expect(r.valid).toBe(false)
    expect(r.counterModel!.predicates).toEqual({ Z: true })
    expect(r.counterModel!.constants).toEqual({})
  })

  test('A ⊢ ⋏ stays propositional: no spurious constants and no reserved symbol in the model', async () => {
    const r = await checkValidity(tpgInput('A', '⋏'), 5000)
    expect(r.valid).toBe(false)
    expect(r.counterModel!.predicates).toEqual({ A: true })
    expect(r.counterModel!.predicateArities).toEqual({ A: 0 })
    expect(r.counterModel!.constants).toEqual({})
    expect(JSON.stringify(r.counterModel)).not.toContain('$')
  })

  test('⋏ behaves as a contradiction and ⊤ as a tautology', async () => {
    await expect(checkValidity(tpgInput('A, ~A', '⋏'), 5000)).resolves.toMatchObject({ valid: true })
    await expect(checkValidity(tpgInput('⋏', 'A'), 5000)).resolves.toMatchObject({ valid: true })
    await expect(checkValidity(tpgInput('A → ⋏', '~A'), 5000)).resolves.toMatchObject({ valid: true })
    await expect(checkValidity(tpgInput('~⋏', 'A'), 5000)).resolves.toMatchObject({ valid: false })
    await expect(checkValidity(`|= ${astToTpgString(con('taut'))}`, 5000)).resolves.toMatchObject({ valid: true })
    await expect(checkValidity(`${astToTpgString(con('taut'))} |= A`, 5000)).resolves.toMatchObject({ valid: false })
  })
})
