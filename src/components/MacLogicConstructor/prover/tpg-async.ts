/**
 * Async Web Worker client for TPG validity checking.
 * Runs TPG off the main thread in the browser, using the session cache in
 * tpg-cache.ts and falling back to in-process checkValidity if Workers are
 * unavailable.
 *
 * This module is imported by the page. It must not statically import
 * tpg-wrapper.ts or tpg-runner.ts: they load src/lib/tpg, whose array.js adds
 * enumerable helpers to Array.prototype and replaces its toString. With a
 * Worker that code only ever runs inside the worker; the in-process fallback
 * loads it on demand.
 */

import type { ValidityResult } from './types';
import { getCachedValidity, cacheValidityResult } from './tpg-cache';
import { createTpgWorker } from './tpg-worker-factory';
import type { TpgWorkerRequest, TpgWorkerResponse } from './tpg.worker';

interface WorkerState {
  worker: Worker;
  pending: Map<number, (result: ValidityResult) => void>;
  onMessage: (e: MessageEvent<TpgWorkerResponse>) => void;
  onError: (e: ErrorEvent) => void;
}

let currentWorkerState: WorkerState | null = null;
let nextRequestId = 0;

/**
 * The worker stops a check itself when `timeout` elapses and answers "timeout". The main-thread timer
 * is only a backstop for a worker that does not answer at all, so it waits this much longer: it started
 * before the worker loaded and dequeued the request, and with no grace it would always fire first and
 * kill and recreate a healthy worker on every ordinary timeout.
 */
export const TPG_MAIN_THREAD_TIMEOUT_GRACE_MS = 500;

/** In-process check for environments without Web Workers. Loads the TPG library on first use. */
async function checkValidityInProcess(inputString: string, timeout: number, signal?: AbortSignal): Promise<ValidityResult> {
  try {
    const wrapper = await import('./tpg-wrapper');
    return await wrapper.checkValidity(inputString, timeout, signal);
  } catch (error) {
    return { valid: null, error: `Prover error: ${String(error)}` };
  }
}

function terminateWorkerState(state: WorkerState, errorResult?: ValidityResult): void {
  state.worker.removeEventListener('message', state.onMessage);
  state.worker.removeEventListener('error', state.onError);
  state.worker.terminate();
  if (currentWorkerState === state) {
    currentWorkerState = null;
  }
  if (errorResult !== undefined && state.pending.size > 0) {
    const callbacks = [...state.pending.values()];
    state.pending.clear();
    for (const settle of callbacks) {
      settle(errorResult);
    }
  } else {
    state.pending.clear();
  }
}

function getWorkerState(): WorkerState | null {
  if (typeof Worker === 'undefined') return null;
  if (currentWorkerState === null) {
    let worker: Worker;
    try {
      worker = createTpgWorker();
    } catch {
      return null;
    }
    const pending = new Map<number, (result: ValidityResult) => void>();
    const onMessage = (e: MessageEvent<TpgWorkerResponse>) => {
      const settle = pending.get(e.data.requestId);
      if (settle !== undefined) {
        pending.delete(e.data.requestId);
        settle(e.data.result);
      }
    };
    const onError = (e: ErrorEvent) => {
      terminateWorkerState(state, {
        valid: null,
        error: `Prover error: ${e.message || 'Worker error'}`
      });
    };
    const state: WorkerState = { worker, pending, onMessage, onError };
    worker.addEventListener('message', onMessage);
    worker.addEventListener('error', onError);
    currentWorkerState = state;
  }
  return currentWorkerState;
}

/** @internal Exposed so unit tests can reset worker state between tests. */
export function resetTpgWorkerForTesting(): void {
  if (currentWorkerState !== null) {
    terminateWorkerState(currentWorkerState);
  }
}

export function checkValidityAsync(
  inputString: string,
  timeout = 10000,
  signal?: AbortSignal
): Promise<ValidityResult> {
  const cached = getCachedValidity(inputString);
  if (cached) {
    return Promise.resolve(cached);
  }

  if (signal?.aborted) {
    return Promise.resolve({ valid: null, aborted: true });
  }

  const state = getWorkerState();
  if (state === null) {
    return checkValidityInProcess(inputString, timeout, signal);
  }

  return new Promise((resolve) => {
    const requestId = ++nextRequestId;
    let settled = false;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let removeAbortListener: () => void = () => undefined;

    const cleanup = () => {
      state.pending.delete(requestId);
      if (timeoutId !== undefined) {
        clearTimeout(timeoutId);
        timeoutId = undefined;
      }
      removeAbortListener();
    };

    const finish = (result: ValidityResult) => {
      if (settled) return;
      settled = true;
      cleanup();
      cacheValidityResult(inputString, result);
      resolve(result);
    };

    state.pending.set(requestId, finish);

    const onAbort = () => {
      if (settled) return;
      const abortMsg: TpgWorkerRequest = { type: 'abort', requestId };
      try {
        state.worker.postMessage(abortMsg);
      } catch {
        // Worker may already be terminated
      }
      finish({ valid: null, aborted: true });
    };

    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
      removeAbortListener = () => signal.removeEventListener('abort', onAbort);
    }

    timeoutId = setTimeout(() => {
      if (settled) return;
      const shouldHardKill = state.pending.size <= 1;
      finish({ valid: null, timeout: true });
      if (shouldHardKill) {
        terminateWorkerState(state);
      } else {
        const abortMsg: TpgWorkerRequest = { type: 'abort', requestId };
        try {
          state.worker.postMessage(abortMsg);
        } catch {
          // Worker may already be terminated
        }
      }
    }, timeout + TPG_MAIN_THREAD_TIMEOUT_GRACE_MS);

    const request: TpgWorkerRequest = { type: 'check', requestId, inputString, timeout };
    try {
      state.worker.postMessage(request);
    } catch (error) {
      terminateWorkerState(state, {
        valid: null,
        error: `Prover error: ${String(error)}`
      });
    }
  });
}
