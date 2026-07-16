import { app, ovlist } from 'coastline/src/lambda_pi/shorthands'
import { sequent } from 'coastline/src/construction/sequent'
import { mk_map } from 'coastline/src/map/RecursiveMap'
import { assert_linear_proof_is_valid } from '../../src/components/MacLogicConstructor/assert_linear_proof_is_valid'
import { exists, forall, ml } from '../../src/components/MacLogicConstructor/maclogic_shorthands'
import type { ProofLine } from '../../src/components/MacLogicConstructor/linear_proof2'

const [A, P, x, y, a] = ovlist('A', 'P', 'x', 'y', 'a')
const binaryP = (left: typeof x, right: typeof x) => app(app(P, left), right)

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

describe('proof-validator quantifier side conditions', () => {
  test('rejects forall introduction when the eigenvariable remains free in the conclusion', () => {
    const premiseStatement = ml(forall(y, binaryP(y, y)))
    const proof: ProofLine[] = [
      { assumption_lines: [1], line_number: 1, reason: 'Premise', dependencies: [], statement: premiseStatement },
      { assumption_lines: [1], line_number: 2, reason: 'foralle', dependencies: [1], statement: ml(binaryP(a, a)) },
      { assumption_lines: [1], line_number: 3, reason: 'foralli', dependencies: [2], statement: ml(forall(x, binaryP(x, a))) },
    ]

    expect(() => assert_linear_proof_is_valid(
      proof,
      sequent(mk_map(['h', premiseStatement]), ml(forall(x, binaryP(x, a))))
    )).toThrow('eigenvariable a occurs in the generalized conclusion')
  })

  test('accepts universal elimination from a vacuous quantified formula', () => {
    const premiseStatement = ml(forall(x, A))
    const proof: ProofLine[] = [
      { assumption_lines: [1], line_number: 1, reason: 'Premise', dependencies: [], statement: premiseStatement },
      { assumption_lines: [1], line_number: 2, reason: 'foralle', dependencies: [1], statement: ml(A) },
    ]

    expect(() => assert_linear_proof_is_valid(
      proof,
      sequent(mk_map(['h', premiseStatement]), ml(A))
    )).not.toThrow()
  })

  test('accepts universal introduction with a vacuous binder', () => {
    const premiseStatement = ml(A)
    const conclusion = ml(forall(x, A))
    const proof: ProofLine[] = [
      { assumption_lines: [1], line_number: 1, reason: 'Premise', dependencies: [], statement: premiseStatement },
      { assumption_lines: [1], line_number: 2, reason: 'foralli', dependencies: [1], statement: conclusion },
    ]

    expect(() => assert_linear_proof_is_valid(
      proof,
      sequent(mk_map(['h', premiseStatement]), conclusion)
    )).not.toThrow()
  })

  test('accepts existential introduction with a vacuous binder', () => {
    const premiseStatement = ml(A)
    const conclusion = ml(exists(x, A))
    const proof: ProofLine[] = [
      { assumption_lines: [1], line_number: 1, reason: 'Premise', dependencies: [], statement: premiseStatement },
      { assumption_lines: [1], line_number: 2, reason: 'existsi', dependencies: [1], statement: conclusion },
    ]

    expect(() => assert_linear_proof_is_valid(
      proof,
      sequent(mk_map(['h', premiseStatement]), conclusion)
    )).not.toThrow()
  })
})
