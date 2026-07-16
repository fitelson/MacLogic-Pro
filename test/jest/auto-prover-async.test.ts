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
    for (const listener of this.listeners.message) listener(event)
  }
}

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
