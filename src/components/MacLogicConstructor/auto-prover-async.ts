/**
 * Async wrapper for the auto-prover Web Worker.
 * Provides a Promise-based API with cancellation support.
 */

import type { AutoProveRequest, AutoProveResponse, SerializedProofLine } from './auto-prover.worker'

let worker: Worker | null = null

function getWorker(): Worker {
    if (worker === null) {
        worker = new Worker(new URL('./auto-prover.worker.ts', import.meta.url))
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
    let aborted = false

    const promise = new Promise<SerializedProofLine[] | null>((resolve, reject) => {
        const onMessage = (e: MessageEvent<AutoProveResponse>) => {
            w.removeEventListener('message', onMessage)
            w.removeEventListener('error', onError)
            if (aborted) return
            if (e.data.error) {
                reject(new Error(e.data.error))
            } else {
                resolve(e.data.proof)
            }
        }

        const onError = (e: ErrorEvent) => {
            w.removeEventListener('message', onMessage)
            w.removeEventListener('error', onError)
            if (aborted) return
            // Worker crashed — recreate it for next use
            worker?.terminate()
            worker = null
            reject(new Error(e.message || 'Worker error'))
        }

        w.addEventListener('message', onMessage)
        w.addEventListener('error', onError)

        const request: AutoProveRequest = { assumptions, conclusion, timeoutMs }
        w.postMessage(request)
    })

    const abort = () => {
        aborted = true
        // Terminate and recreate the worker to stop the computation
        worker?.terminate()
        worker = null
    }

    return { promise, abort }
}
