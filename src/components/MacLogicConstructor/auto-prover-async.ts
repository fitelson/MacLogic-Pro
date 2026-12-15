/**
 * Async wrapper for the auto-prover Web Worker.
 * Provides a Promise-based API with cancellation support.
 *
 * One worker is shared by all callers and handles its requests in the order they were posted.
 * Every in-flight request is recorded against the worker it was posted to, so that when the worker
 * goes away (crash, abort of one request, watchdog) every other caller is rejected instead of being
 * left with a promise that never settles.
 */

import type { AutoProveRequest, AutoProveResponse, SerializedProofLine } from './auto-prover.worker'
import { createAutoProverWorker } from './auto-prover-worker-factory'

/** How long past its own timeout a request may stay unanswered before the worker counts as stalled. */
export const AUTO_PROVE_WATCHDOG_GRACE_MS = 2000

interface PendingRequest {
    resolve: (proof: SerializedProofLine[] | null) => void
    reject: (reason: Error) => void
    timeoutMs: number
}

interface WorkerSession {
    worker: Worker
    /** In-flight requests on this worker, by request id. */
    pending: Map<number, PendingRequest>
    /** Request ids in the order the worker will process them. */
    order: number[]
    watchdog: ReturnType<typeof setTimeout> | null
    watchdogFor: number | null
    onMessage: (e: MessageEvent<AutoProveResponse>) => void
    onError: (e: ErrorEvent) => void
}

let session: WorkerSession | null = null
let nextRequestId = 0

function namedError(name: string, message: string): Error {
    const error = new Error(message)
    error.name = name
    return error
}

function clearWatchdog(s: WorkerSession): void {
    if (s.watchdog !== null) clearTimeout(s.watchdog)
    s.watchdog = null
    s.watchdogFor = null
}

/**
 * Terminates the worker of a session and rejects every request still in flight on it.
 * `errorFor` chooses the rejection for each request id.
 */
function endSession(s: WorkerSession, errorFor: (requestId: number) => Error): void {
    clearWatchdog(s)
    s.worker.removeEventListener('message', s.onMessage)
    s.worker.removeEventListener('error', s.onError)
    s.worker.terminate()
    if (session === s) session = null
    const stranded = [...s.pending.entries()]
    s.pending.clear()
    s.order = []
    for (const [requestId, request] of stranded) request.reject(errorFor(requestId))
}

/**
 * The worker's own timeout is only polled inside the proof search. Parsing, linearisation and
 * validation are outside it, so a request can stall without ever answering. The watchdog covers the
 * request the worker is working on (the oldest one) and gives up `timeoutMs + grace` after it started.
 */
function armWatchdog(s: WorkerSession): void {
    const head = s.order[0]
    if (head === s.watchdogFor) return
    clearWatchdog(s)
    if (head === undefined) return
    const request = s.pending.get(head)
    if (request === undefined) return
    s.watchdogFor = head
    s.watchdog = setTimeout(() => {
        endSession(s, (requestId) => requestId === head
            ? namedError('TimeoutError', `Auto-prove search timed out: no answer from the worker after ${request.timeoutMs + AUTO_PROVE_WATCHDOG_GRACE_MS} ms`)
            : namedError('WorkerTerminatedError', 'Auto-prove worker was restarted because another search stalled'))
    }, request.timeoutMs + AUTO_PROVE_WATCHDOG_GRACE_MS)
}

/** Removes a request from the session's books and returns it, or undefined if it is no longer in flight. */
function takeRequest(s: WorkerSession, requestId: number): PendingRequest | undefined {
    const request = s.pending.get(requestId)
    if (request === undefined) return undefined
    s.pending.delete(requestId)
    s.order = s.order.filter((id) => id !== requestId)
    armWatchdog(s)
    return request
}

function getSession(): WorkerSession {
    if (session !== null) return session
    const s: WorkerSession = {
        worker: createAutoProverWorker(),
        pending: new Map(),
        order: [],
        watchdog: null,
        watchdogFor: null,
        onMessage: (e) => {
            const request = takeRequest(s, e.data.requestId)
            if (request === undefined) return
            if (e.data.error) {
                request.reject(new Error(e.data.error))
            } else {
                request.resolve(e.data.proof)
            }
        },
        onError: (e) => {
            // The worker crashed: nothing posted to it will be answered. Recreate it on next use.
            endSession(s, () => new Error(e.message || 'Worker error'))
        }
    }
    s.worker.addEventListener('message', s.onMessage)
    s.worker.addEventListener('error', s.onError)
    session = s
    return s
}

/**
 * Run the auto-prover in a Web Worker.
 * Returns a Promise that resolves with the proof lines (or null if no proof found).
 * The returned object includes an `abort()` function to cancel the search.
 *
 * The promise rejects with an `AbortError` after `abort()`, with a `TimeoutError` if the worker has
 * not answered `timeoutMs + AUTO_PROVE_WATCHDOG_GRACE_MS` after it started on the request, and with
 * another error if the worker crashed or was terminated on behalf of a different request.
 */
export function autoProveAsync(
    assumptions: string,
    conclusion: string,
    timeoutMs: number
): { promise: Promise<SerializedProofLine[] | null>; abort: () => void } {
    const s = getSession()
    const requestId = ++nextRequestId

    const promise = new Promise<SerializedProofLine[] | null>((resolve, reject) => {
        s.pending.set(requestId, { resolve, reject, timeoutMs })
        s.order.push(requestId)
        armWatchdog(s)
        const request: AutoProveRequest = { requestId, assumptions, conclusion, timeoutMs }
        try {
            s.worker.postMessage(request)
        } catch (error) {
            takeRequest(s, requestId)
            reject(error instanceof Error ? error : new Error(String(error)))
        }
    })

    const abort = () => {
        // Already answered, aborted, or rejected along with its worker.
        if (!s.pending.has(requestId)) return
        // A posted request cannot be recalled, so stopping the computation means terminating the worker.
        // Any other request in flight on it is rejected too, rather than left waiting forever.
        endSession(s, (id) => id === requestId
            ? namedError('AbortError', 'Auto-prove search aborted')
            : namedError('WorkerTerminatedError', 'Auto-prove worker was terminated because another search was aborted'))
    }

    return { promise, abort }
}
