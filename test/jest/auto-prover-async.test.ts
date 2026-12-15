type WorkerListener = (event: MessageEvent | ErrorEvent) => void

jest.mock('../../src/components/MacLogicConstructor/auto-prover-worker-factory', () => ({
  createAutoProverWorker: () => new Worker('mock'),
}))

import { autoProveAsync } from '../../src/components/MacLogicConstructor/auto-prover-async'

class FakeWorker {
  static instances: FakeWorker[] = []
  readonly posted: unknown[] = []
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

  postMessage(message: unknown): void {
    this.posted.push(message)
  }

  respond(data: unknown): void {
    const event = { data } as MessageEvent
    for (const listener of [...this.listeners.message]) listener(event)
  }

  crash(message: string): void {
    const event = { message } as ErrorEvent
    for (const listener of [...this.listeners.error]) listener(event)
  }

  static latest(): FakeWorker {
    return FakeWorker.instances[FakeWorker.instances.length - 1]
  }
}

const lastRequestId = (worker: FakeWorker): number => (worker.posted[worker.posted.length - 1] as { requestId: number }).requestId
const proofOf = (statement: string) => [{ assumption_lines: [], line_number: 1, statement, reason: 'Premise', dependencies: [] }]

describe('autoProveAsync request correlation', () => {
  test('overlapping callers only accept the response with their request id', async () => {
    Object.defineProperty(globalThis, 'Worker', { value: FakeWorker, configurable: true })

    const first = autoProveAsync('A', 'A', 1000)
    const second = autoProveAsync('B', 'B', 1000)
    const fakeWorker = FakeWorker.instances[0]
    const [firstRequest, secondRequest] = fakeWorker.posted as Array<{ requestId: number }>
    const firstProof = [{ assumption_lines: [], line_number: 1, statement: 'A', reason: 'Premise', dependencies: [] }]
    const secondProof = [{ assumption_lines: [], line_number: 1, statement: 'B', reason: 'Premise', dependencies: [] }]

    fakeWorker.respond({ requestId: secondRequest.requestId, proof: secondProof })
    await expect(second.promise).resolves.toEqual(secondProof)

    let firstSettled = false
    void first.promise.finally(() => { firstSettled = true })
    await Promise.resolve()
    expect(firstSettled).toBe(false)

    fakeWorker.respond({ requestId: firstRequest.requestId, proof: firstProof })
    await expect(first.promise).resolves.toEqual(firstProof)
  })
})

describe('autoProveAsync in-flight bookkeeping (M10, L6)', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'Worker', { value: FakeWorker, configurable: true })
    jest.useFakeTimers()
  })

  afterEach(() => {
    jest.clearAllTimers()
    jest.useRealTimers()
  })

  test('watchdog rejects with TimeoutError at timeoutMs + 2000 ms and replaces the stalled worker', async () => {
    const stalled = autoProveAsync('A', 'A', 1000)
    const worker = FakeWorker.latest()
    const outcome = expect(stalled.promise).rejects.toMatchObject({ name: 'TimeoutError' })

    jest.advanceTimersByTime(2999)
    expect(worker.terminate).not.toHaveBeenCalled()
    jest.advanceTimersByTime(1)
    await outcome
    expect(worker.terminate).toHaveBeenCalledTimes(1)
    expect(worker.listeners.message.size).toBe(0)
    expect(worker.listeners.error.size).toBe(0)

    // A late answer from the dead worker is ignored, and the next request gets a fresh worker.
    worker.respond({ requestId: lastRequestId(worker), proof: proofOf('A') })
    const next = autoProveAsync('B', 'B', 1000)
    const fresh = FakeWorker.latest()
    expect(fresh).not.toBe(worker)
    fresh.respond({ requestId: lastRequestId(fresh), proof: proofOf('B') })
    await expect(next.promise).resolves.toEqual(proofOf('B'))
  })

  test('an answered request disarms its watchdog', async () => {
    const request = autoProveAsync('A', 'A', 1000)
    const worker = FakeWorker.latest()
    worker.respond({ requestId: lastRequestId(worker), proof: null })
    await expect(request.promise).resolves.toBeNull()
    jest.advanceTimersByTime(60_000)
    expect(worker.terminate).not.toHaveBeenCalled()
    // abort after completion does nothing
    request.abort()
    expect(worker.terminate).not.toHaveBeenCalled()
  })

  test('a worker error message rejects only its own request', async () => {
    const failing = autoProveAsync('A', 'A', 1000)
    const worker = FakeWorker.latest()
    const failingId = lastRequestId(worker)
    const other = autoProveAsync('B', 'B', 1000)
    const otherId = lastRequestId(worker)
    worker.respond({ requestId: failingId, proof: null, error: 'Failed to parse sequent' })
    await expect(failing.promise).rejects.toThrow('Failed to parse sequent')
    worker.respond({ requestId: otherId, proof: proofOf('B') })
    await expect(other.promise).resolves.toEqual(proofOf('B'))
    expect(worker.terminate).not.toHaveBeenCalled()
  })

  test('aborting one request rejects the other in-flight requests instead of stranding them', async () => {
    const first = autoProveAsync('A', 'A', 1000)
    const worker = FakeWorker.latest()
    const second = autoProveAsync('B', 'B', 1000)
    const third = autoProveAsync('C', 'C', 1000)
    expect(FakeWorker.latest()).toBe(worker)
    const outcomes = Promise.all([
      expect(first.promise).rejects.toMatchObject({ name: 'WorkerTerminatedError' }),
      expect(second.promise).rejects.toMatchObject({ name: 'AbortError', message: 'Auto-prove search aborted' }),
      expect(third.promise).rejects.toMatchObject({ name: 'WorkerTerminatedError' })
    ])

    second.abort()
    await outcomes
    expect(worker.terminate).toHaveBeenCalledTimes(1)

    // Aborting again, or aborting a request that was rejected with its worker, does nothing more.
    second.abort()
    first.abort()
    expect(worker.terminate).toHaveBeenCalledTimes(1)
    // No watchdog is left behind for the rejected requests.
    expect(jest.getTimerCount()).toBe(0)

    const next = autoProveAsync('D', 'D', 1000)
    const fresh = FakeWorker.latest()
    expect(fresh).not.toBe(worker)
    fresh.respond({ requestId: lastRequestId(fresh), proof: proofOf('D') })
    await expect(next.promise).resolves.toEqual(proofOf('D'))
  })

  test('a worker crash rejects every in-flight request', async () => {
    const first = autoProveAsync('A', 'A', 1000)
    const worker = FakeWorker.latest()
    const second = autoProveAsync('B', 'B', 1000)
    const outcomes = Promise.all([
      expect(first.promise).rejects.toThrow('boom'),
      expect(second.promise).rejects.toThrow('boom')
    ])
    worker.crash('boom')
    await outcomes
    expect(worker.terminate).toHaveBeenCalledTimes(1)
    expect(jest.getTimerCount()).toBe(0)
    // Aborting after the crash is a no-op.
    first.abort()
    expect(worker.terminate).toHaveBeenCalledTimes(1)
  })

  test('the watchdog for a queued request starts when the worker reaches it', async () => {
    const first = autoProveAsync('A', 'A', 1000)
    const worker = FakeWorker.latest()
    const firstId = lastRequestId(worker)
    const second = autoProveAsync('B', 'B', 1000)

    jest.advanceTimersByTime(2500)
    worker.respond({ requestId: firstId, proof: null })
    await expect(first.promise).resolves.toBeNull()

    // 3000 ms after it was posted the second request is still fine: the worker only just started on it.
    let secondSettled = false
    second.promise.catch(() => undefined).finally(() => { secondSettled = true })
    jest.advanceTimersByTime(2999)
    await Promise.resolve()
    expect(secondSettled).toBe(false)
    expect(worker.terminate).not.toHaveBeenCalled()

    const outcome = expect(second.promise).rejects.toMatchObject({ name: 'TimeoutError' })
    jest.advanceTimersByTime(1)
    await outcome
    expect(worker.terminate).toHaveBeenCalledTimes(1)
  })

  test('a stalled request takes the queued requests down with a distinct error', async () => {
    const first = autoProveAsync('A', 'A', 1000)
    const second = autoProveAsync('B', 'B', 5000)
    const outcomes = Promise.all([
      expect(first.promise).rejects.toMatchObject({ name: 'TimeoutError' }),
      expect(second.promise).rejects.toMatchObject({ name: 'WorkerTerminatedError' })
    ])
    jest.advanceTimersByTime(3000)
    await outcomes
    expect(jest.getTimerCount()).toBe(0)
  })
})
