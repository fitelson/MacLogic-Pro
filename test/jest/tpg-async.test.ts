type WorkerListener = (event: MessageEvent | ErrorEvent) => void

jest.mock('../../src/components/MacLogicConstructor/prover/tpg-worker-factory', () => ({
  createTpgWorker: () => new Worker('mock'),
}))

import {
  checkValidityAsync,
  resetTpgWorkerForTesting,
  TPG_MAIN_THREAD_TIMEOUT_GRACE_MS,
} from '../../src/components/MacLogicConstructor/prover/tpg-async'
import {
  clearValidityCache,
  validityCacheSize,
} from '../../src/components/MacLogicConstructor/prover/tpg-wrapper'
import type { TpgWorkerRequest } from '../../src/components/MacLogicConstructor/prover/tpg.worker'

class FakeWorker {
  static instances: FakeWorker[] = []
  readonly posted: TpgWorkerRequest[] = []
  readonly listeners = {
    message: new Set<WorkerListener>(),
    error: new Set<WorkerListener>(),
  }
  terminate = jest.fn()

  constructor() {
    FakeWorker.instances.push(this)
  }

  addEventListener(type: 'message' | 'error', listener: WorkerListener): void {
    this.listeners[type].add(listener)
  }

  removeEventListener(type: 'message' | 'error', listener: WorkerListener): void {
    this.listeners[type].delete(listener)
  }

  postMessage(message: TpgWorkerRequest): void {
    this.posted.push(message)
  }

  respond(data: unknown): void {
    const event = { data } as MessageEvent
    for (const listener of [...this.listeners.message]) listener(event)
  }

  fail(message: string): void {
    const event = { message } as ErrorEvent
    for (const listener of [...this.listeners.error]) listener(event)
  }
}

describe('checkValidityAsync (Web Worker transport)', () => {
  beforeEach(() => {
    jest.useRealTimers()
    FakeWorker.instances.length = 0
    Object.defineProperty(globalThis, 'Worker', { value: FakeWorker, configurable: true })
    resetTpgWorkerForTesting()
    clearValidityCache()
  })

  afterEach(() => {
    resetTpgWorkerForTesting()
  })

  test('correlates overlapping responses by requestId and caches definitive results', async () => {
    const first = checkValidityAsync('|= P', 5000)
    const second = checkValidityAsync('|= Q', 5000)
    const w = FakeWorker.instances[0]
    const [req1, req2] = w.posted

    expect(req1.type).toBe('check')
    expect(req2.type).toBe('check')

    w.respond({ requestId: req2.requestId, result: { valid: false, counterModel: { domain: [0], predicates: { Q: false }, predicateArities: { Q: 0 }, constants: {} } } })
    await expect(second).resolves.toMatchObject({ valid: false })

    let firstSettled = false
    void first.finally(() => { firstSettled = true })
    await Promise.resolve()
    expect(firstSettled).toBe(false)

    w.respond({ requestId: req1.requestId, result: { valid: true } })
    await expect(first).resolves.toMatchObject({ valid: true })
    expect(validityCacheSize()).toBe(2)

    // Subsequent identical lookup hits cache without posting to worker
    const postedBefore = w.posted.length
    await expect(checkValidityAsync('|= P', 5000)).resolves.toMatchObject({ valid: true })
    expect(w.posted.length).toBe(postedBefore)
  })

  test('posts abort to worker without caching and keeps worker alive', async () => {
    const controller = new AbortController()
    const p = checkValidityAsync('|= P', 5000, controller.signal)
    const w = FakeWorker.instances[0]
    const req = w.posted[0]

    controller.abort()

    await expect(p).resolves.toMatchObject({ valid: null, aborted: true })
    expect(w.posted).toContainEqual({ type: 'abort', requestId: req.requestId })
    expect(w.terminate).not.toHaveBeenCalled()
    expect(validityCacheSize()).toBe(0)
  })

  test('lets the worker report its own timeout without killing the worker', async () => {
    jest.useFakeTimers()
    const p = checkValidityAsync('|= P', 100)
    const w = FakeWorker.instances[0]

    // At the nominal timeout the main thread still waits for the worker's own answer.
    let settled = false
    void p.finally(() => { settled = true })
    jest.advanceTimersByTime(100)
    await Promise.resolve()
    expect(settled).toBe(false)
    expect(w.terminate).not.toHaveBeenCalled()

    w.respond({ requestId: w.posted[0].requestId, result: { valid: null, timeout: true } })
    await expect(p).resolves.toMatchObject({ valid: null, timeout: true })
    jest.advanceTimersByTime(TPG_MAIN_THREAD_TIMEOUT_GRACE_MS + 1000)
    expect(w.terminate).not.toHaveBeenCalled()
    expect(validityCacheSize()).toBe(0)

    // The same worker serves the next request.
    const next = checkValidityAsync('|= Q', 100)
    expect(FakeWorker.instances).toHaveLength(1)
    w.respond({ requestId: w.posted[1].requestId, result: { valid: true } })
    await expect(next).resolves.toMatchObject({ valid: true })
  })

  test('terminates a silent worker after the grace period and spawns a fresh worker on retry', async () => {
    jest.useFakeTimers()
    const p = checkValidityAsync('|= P', 100)
    const w1 = FakeWorker.instances[0]

    jest.advanceTimersByTime(100 + TPG_MAIN_THREAD_TIMEOUT_GRACE_MS - 1)
    expect(w1.terminate).not.toHaveBeenCalled()
    jest.advanceTimersByTime(1)
    await expect(p).resolves.toMatchObject({ valid: null, timeout: true })
    expect(w1.terminate).toHaveBeenCalledTimes(1)
    expect(validityCacheSize()).toBe(0)

    const retry = checkValidityAsync('|= P', 5000)
    expect(FakeWorker.instances).toHaveLength(2)
    const w2 = FakeWorker.instances[1]
    w2.respond({ requestId: w2.posted[0].requestId, result: { valid: true } })
    await expect(retry).resolves.toMatchObject({ valid: true })
  })

  test('recovers cleanly from worker error events without caching', async () => {
    const p = checkValidityAsync('|= P', 5000)
    const w1 = FakeWorker.instances[0]

    w1.fail('boom')
    await expect(p).resolves.toMatchObject({ valid: null, error: 'Prover error: boom' })
    expect(w1.terminate).toHaveBeenCalledTimes(1)
    expect(validityCacheSize()).toBe(0)

    const retry = checkValidityAsync('|= P', 5000)
    expect(FakeWorker.instances).toHaveLength(2)
    const w2 = FakeWorker.instances[1]
    w2.respond({ requestId: w2.posted[0].requestId, result: { valid: true } })
    await expect(retry).resolves.toMatchObject({ valid: true })
  })

  test('settles all concurrent requests on postMessage failure and keeps replacement worker clean', async () => {
    jest.useFakeTimers()
    const first = checkValidityAsync('|= P', 5000)
    const w1 = FakeWorker.instances[0]
    const origPost = w1.postMessage.bind(w1)
    w1.postMessage = () => { throw new Error('transport closed') }

    const second = checkValidityAsync('|= Q', 5000)
    await expect(first).resolves.toMatchObject({ valid: null, error: expect.stringContaining('transport closed') })
    await expect(second).resolves.toMatchObject({ valid: null, error: expect.stringContaining('transport closed') })
    expect(w1.terminate).toHaveBeenCalledTimes(1)
    w1.postMessage = origPost

    // Replacement worker solo timeout still hard-terminates cleanly
    const third = checkValidityAsync('|= R', 100)
    expect(FakeWorker.instances).toHaveLength(2)
    const w2 = FakeWorker.instances[1]
    jest.advanceTimersByTime(100 + TPG_MAIN_THREAD_TIMEOUT_GRACE_MS)
    await expect(third).resolves.toMatchObject({ valid: null, timeout: true })
    expect(w2.terminate).toHaveBeenCalledTimes(1)
  })

  test('falls back to an in-process check when Workers are unavailable', async () => {
    Object.defineProperty(globalThis, 'Worker', { value: undefined, configurable: true })
    await expect(checkValidityAsync('P, P → Q |= Q', 5000)).resolves.toMatchObject({ valid: true })
    await expect(checkValidityAsync('P |= Q', 5000)).resolves.toMatchObject({ valid: false })
    expect(FakeWorker.instances).toHaveLength(0)
    // Both paths share the one session cache.
    expect(validityCacheSize()).toBe(2)
  })
})
