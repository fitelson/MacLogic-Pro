import { app, ov } from 'coastline/src/lambda_pi/shorthands'
import { sequent } from 'coastline/src/construction/sequent'
import { mk_map } from 'coastline/src/map/RecursiveMap'
import { Parser } from '../../src/lib/tpg'
import { ml, pred } from '../../src/components/MacLogicConstructor/maclogic_shorthands'
import { sequentToTpgInput } from '../../src/components/MacLogicConstructor/prover/ast-to-tpg'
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
