// M11: importing the page-side TPG client must not load src/lib/tpg, whose array.js adds
// enumerable helpers to Array.prototype and replaces Array.prototype.toString.
// This file must not import anything else that loads the TPG library.
jest.mock('../../src/components/MacLogicConstructor/prover/tpg-worker-factory', () => ({
  createTpgWorker: () => { throw new Error('no worker in this test') },
}))

// The helpers array.js adds are enumerable, so they show up in every `for...in` over an array.
const enumerableArrayKeys = (): string[] => Object.keys(Array.prototype)

test('tpg-async and tpg-cache leave Array.prototype alone until the in-process fallback runs', async () => {
  expect(enumerableArrayKeys()).toEqual([])
  expect(String([1, 2])).toBe('1,2')

  const tpgAsync = await import('../../src/components/MacLogicConstructor/prover/tpg-async')
  const tpgCache = await import('../../src/components/MacLogicConstructor/prover/tpg-cache')
  await import('../../src/components/MacLogicConstructor/prover/ast-to-tpg')
  expect(enumerableArrayKeys()).toEqual([])
  expect(String([1, 2])).toBe('1,2')

  // A cached verdict is served without loading the library either.
  tpgCache.cacheValidityResult('|= P ∨ ¬P', { valid: true })
  await expect(tpgAsync.checkValidityAsync('|= P ∨ ¬P')).resolves.toEqual({ valid: true })
  expect(enumerableArrayKeys()).toEqual([])

  // Without a Worker the check runs in-process, and only then is the library loaded.
  Object.defineProperty(globalThis, 'Worker', { value: undefined, configurable: true })
  await expect(tpgAsync.checkValidityAsync('P |= P', 5000)).resolves.toMatchObject({ valid: true })
  expect(enumerableArrayKeys().length).toBeGreaterThan(0)
})
