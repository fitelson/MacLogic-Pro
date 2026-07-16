/**
 * Async wrapper for the auto-prover Web Worker.
 * Provides a Promise-based API with cancellation support.
 */

import type { AutoProveRequest, AutoProveResponse, SerializedProofLine } from './auto-prover.worker'
import { createAutoProverWorker } from './auto-prover-worker-factory'

let worker: Worker | null = null
let nextRequestId = 0

function getWorker(): Worker {
    if (worker === null) {
        worker = createAutoProverWorker()
    }
    return worker
}

/**
 * Run the auto-prover in a Web Worker.
 * Returns a Promise that resolves with the proof lines (or null if no proof found).
 * The returned object includes an `abort()` function to cancel the search.
 */
export function autoProveAsync(
    assumptions: string,
    conclusion: string,
    timeoutMs: number
): { promise: Promise<SerializedProofLine[] | null>; abort: () => void } {
    const w = getWorker()
    const requestId = ++nextRequestId
    let aborted = false
    let completed = false
    let rejectPromise: ((reason: Error) => void) | null = null
    let cleanup: (() => void) | null = null

    const promise = new Promise<SerializedProofLine[] | null>((resolve, reject) => {
        rejectPromise = reject
        const onMessage = (e: MessageEvent<AutoProveResponse>) => {
            if (e.data.requestId !== requestId) return
            cleanup?.()
            if (aborted) return
            completed = true
            if (e.data.error) {
                reject(new Error(e.data.error))
            } else {
                resolve(e.data.proof)
            }
        }

        const onError = (e: ErrorEvent) => {
            cleanup?.()
            if (aborted) return
            completed = true
            // Worker crashed — recreate it for next use
            w.terminate()
            if (worker === w) worker = null
            reject(new Error(e.message || 'Worker error'))
        }

        w.addEventListener('message', onMessage)
        w.addEventListener('error', onError)
        cleanup = () => {
            w.removeEventListener('message', onMessage)
            w.removeEventListener('error', onError)
        }

        const request: AutoProveRequest = { requestId, assumptions, conclusion, timeoutMs }
        w.postMessage(request)
    })

    const abort = () => {
        if (aborted || completed) return
        aborted = true
        cleanup?.()
        // Terminate and recreate the worker to stop the computation
        w.terminate()
        if (worker === w) worker = null
        const error = new Error('Auto-prove search aborted')
        error.name = 'AbortError'
        rejectPromise?.(error)
    }

    return { promise, abort }
}
