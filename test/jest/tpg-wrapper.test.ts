const parserParseInput = jest.fn()
const proverInstances: MockProver[] = []
let proverStartError: Error | null = null

class MockParser {
  R = 'R'
  w = 'w'
  isModal = false
  arities: Record<string, number> = {}

  parseInput(input: string): unknown[] {
    return parserParseInput(input) as unknown[]
  }

  getSymbols(): string[] {
    return []
  }
}

class MockProver {
  onfinished: (treeClosed: number) => void = () => undefined
  status: (status: string) => void = () => undefined
  stop = jest.fn()
  tree = { closedBranches: [] }
  counterModel = null

  constructor() {
    proverInstances.push(this)
  }

  start(): void {
    if (proverStartError) throw proverStartError
  }
}

jest.mock('../../src/lib/tpg/index', () => ({
  Parser: MockParser,
  Prover: MockProver,
}))

import {
  checkValidity,
  clearValidityCache,
  validityCacheSize,
} from '../../src/components/MacLogicConstructor/prover/tpg-wrapper'

describe('TPG validity result semantics', () => {
  beforeEach(() => {
    jest.useRealTimers()
    parserParseInput.mockReset()
    parserParseInput.mockReturnValue([[], { negate: () => ({}) }])
    proverInstances.length = 0
    proverStartError = null
    clearValidityCache()
  })

  test('reports parser infrastructure errors as unknown and does not cache them', async () => {
    parserParseInput.mockImplementation(() => { throw new Error('bad parser') })

    const result = await checkValidity('broken')

    expect(result.valid).toBeNull()
    expect(result.error).toContain('Parse error')
    expect(validityCacheSize()).toBe(0)
  })

  test('reports prover infrastructure errors as unknown and does not cache them', async () => {
    proverStartError = new Error('prover crashed')

    const result = await checkValidity('|= P')

    expect(result.valid).toBeNull()
    expect(result.error).toContain('Prover error')
    expect(validityCacheSize()).toBe(0)
  })

  test('does not cache a timeout, so a longer retry starts a new prover', async () => {
    jest.useFakeTimers()
    const first = checkValidity('|= P', 5)
    jest.advanceTimersByTime(5)
    await expect(first).resolves.toMatchObject({ valid: null, timeout: true })
    expect(validityCacheSize()).toBe(0)

    const retry = checkValidity('|= P', 5000)
    expect(proverInstances).toHaveLength(2)
    jest.advanceTimersByTime(5000)
    await expect(retry).resolves.toMatchObject({ valid: null, timeout: true })
  })

  test('caches definitive results', async () => {
    const first = checkValidity('|= P')
    proverInstances[0].onfinished(1)
    await expect(first).resolves.toMatchObject({ valid: true })

    await expect(checkValidity('|= P')).resolves.toMatchObject({ valid: true })
    expect(proverInstances).toHaveLength(1)
    expect(validityCacheSize()).toBe(1)
  })

  test('stops and settles an aborted search without caching it', async () => {
    const controller = new AbortController()
    const result = checkValidity('|= P', 5000, controller.signal)

    controller.abort()

    await expect(result).resolves.toMatchObject({ valid: null, aborted: true })
    expect(proverInstances[0].stop).toHaveBeenCalledTimes(1)
    expect(validityCacheSize()).toBe(0)
  })

  test('does not start a prover for an already-aborted signal', async () => {
    const controller = new AbortController()
    controller.abort()

    await expect(checkValidity('|= P', 5000, controller.signal))
      .resolves.toMatchObject({ valid: null, aborted: true })
    expect(proverInstances).toHaveLength(0)
  })
})
