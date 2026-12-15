// M8: a proof that the validator rejects must be reported, not silently turned into "no proof".
jest.mock('../../src/components/MacLogicConstructor/assert_linear_proof_is_valid', () => ({
  assert_linear_proof_is_valid: () => { throw new Error('forced validator rejection') },
}))

import { autoProve } from '../../src/components/MacLogicConstructor/auto_prover'
import { MacLogicIIInputerParser } from '../../src/components/MacLogicConstructor/interfaces/maclogic_ii_input_parser'
import { is_sequent } from 'coastline/src/construction/sequent'

test('autoProve logs the validator error and still returns null', () => {
  const parsed = new MacLogicIIInputerParser().parse_and_elaborate_sequent('A, B', 'A & B')
  if (!is_sequent(parsed)) throw new Error('could not parse the test sequent')
  const errors = jest.spyOn(console, 'error').mockImplementation(() => undefined)
  try {
    expect(autoProve(parsed, 2000)).toBeNull()
    expect(errors).toHaveBeenCalled()
    const [message, cause] = errors.mock.calls[0] as [string, Error]
    expect(message).toContain('rejected by the proof validator')
    expect(cause.message).toBe('forced validator rejection')
  } finally {
    errors.mockRestore()
  }
})
