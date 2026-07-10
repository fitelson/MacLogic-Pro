import { AutoProofRequestGuard, getAutoProofDrawerBounds } from '../../src/layouts/auto-proof-lifecycle'

describe('AutoProofRequestGuard', () => {
  test('invalidates and aborts an old search before a new search begins', () => {
    const guard = new AutoProofRequestGuard()
    const abort = jest.fn()
    const first = guard.begin()
    expect(guard.attachAbort(first, abort)).toBe(true)

    const second = guard.begin()

    expect(abort).toHaveBeenCalledTimes(1)
    expect(guard.isCurrent(first)).toBe(false)
    expect(guard.isCurrent(second)).toBe(true)
  })

  test('immediately aborts work attached with a stale token', () => {
    const guard = new AutoProofRequestGuard()
    const stale = guard.begin()
    guard.cancel()
    const abort = jest.fn()

    expect(guard.attachAbort(stale, abort)).toBe(false)
    expect(abort).toHaveBeenCalledTimes(1)
  })
})

describe('getAutoProofDrawerBounds', () => {
  test('does not reserve hidden drawers below the breakpoint', () => {
    expect(getAutoProofDrawerBounds(600, true)).toEqual({ left: 0, right: 600 })
  })

  test('reserves visible desktop drawers without producing inverted bounds', () => {
    expect(getAutoProofDrawerBounds(1200, true)).toEqual({ left: 300, right: 900 })
    expect(getAutoProofDrawerBounds(700, true)).toEqual({ left: 300, right: 400 })
  })
})
