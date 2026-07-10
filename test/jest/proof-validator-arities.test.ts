import { ovlist } from 'coastline/src/lambda_pi/shorthands'
import { sequent } from 'coastline/src/construction/sequent'
import { mk_map } from 'coastline/src/map/RecursiveMap'
import { assert_linear_proof_is_valid } from '../../src/components/MacLogicConstructor/assert_linear_proof_is_valid'
import { ml } from '../../src/components/MacLogicConstructor/maclogic_shorthands'
import type { ProofLine } from '../../src/components/MacLogicConstructor/linear_proof2'

const [A] = ovlist('A')

describe('proof-validator dependency arities', () => {
  test.each([
    ['andi', 2],
    ['noti', 2],
    ['dn', 1],
    ['oril', 1],
    ['orir', 1],
    ['ore', 5],
    ['dfl', 1],
    ['dfr', 1],
  ])('%s rejects an extra dependency', (reason, expectedCount) => {
    const premise: ProofLine = {
      assumption_lines: [1],
      line_number: 1,
      reason: 'Premise',
      dependencies: [],
      statement: ml(A),
    }
    const malformed: ProofLine = {
      assumption_lines: [1],
      line_number: 2,
      reason,
      dependencies: Array.from({ length: expectedCount + 1 }, () => 1),
      statement: ml(A),
    }

    expect(() => assert_linear_proof_is_valid(
      [premise, malformed],
      sequent(mk_map(['A', ml(A)]), ml(A))
    )).toThrow(`expected number of dependencies ${expectedCount}`)
  })
})
