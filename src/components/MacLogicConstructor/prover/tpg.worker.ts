/**
 * Web Worker for TPG validity checking — keeps the main UI thread responsive
 * during long first-order tableau/modelfinder searches.
 */

import { runTpgCheck } from './tpg-runner';
import type { ValidityResult } from './types';

export type TpgWorkerRequest =
  | { type: 'check'; requestId: number; inputString: string; timeout: number }
  | { type: 'abort'; requestId: number };

export interface TpgWorkerResponse {
  requestId: number;
  result: ValidityResult;
}

const activeControllers = new Map<number, AbortController>();

self.onmessage = (e: MessageEvent<TpgWorkerRequest>) => {
  const msg = e.data;
  if (msg.type === 'abort') {
    const controller = activeControllers.get(msg.requestId);
    if (controller) {
      activeControllers.delete(msg.requestId);
      controller.abort();
    }
    return;
  }

  const { requestId, inputString, timeout } = msg;
  const controller = new AbortController();
  activeControllers.set(requestId, controller);

  void runTpgCheck(inputString, timeout, controller.signal).then((result) => {
    activeControllers.delete(requestId);
    const response: TpgWorkerResponse = { requestId, result };
    self.postMessage(response);
  });
};
