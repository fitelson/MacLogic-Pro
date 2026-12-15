// TPG Prover Wrapper
// Provides an in-process Promise-based API and shared session cache for TPG validity checking.
// For browser UI usage off the main thread, see tpg-async.ts (checkValidityAsync).

import { ValidityResult } from './types';
import { runTpgCheck, validateSyntax } from './tpg-runner';
import { cacheValidityResult, getCachedValidity } from './tpg-cache';

export { validateSyntax };

// The session cache lives in tpg-cache.ts, which does not load the TPG library, so that the main
// thread can use the cache without importing this module. Re-exported here for existing callers.
export { cacheValidityResult, clearValidityCache, getCachedValidity, validityCacheSize } from './tpg-cache';

/**
 * Check if a sequent (in TPG input format) is valid in-process.
 */
export function checkValidity(
  inputString: string,
  timeout = 10000,
  signal?: AbortSignal
): Promise<ValidityResult> {
  const cached = getCachedValidity(inputString);
  if (cached) {
    return Promise.resolve(cached);
  }

  return runTpgCheck(inputString, timeout, signal).then((result) => {
    cacheValidityResult(inputString, result);
    return result;
  });
}

export function isTautology(
  formula: string,
  timeout = 30000
): Promise<ValidityResult> {
  return checkValidity(`|= ${formula}`, timeout);
}

export function isValidArgument(
  premises: string[],
  conclusion: string,
  timeout = 30000
): Promise<ValidityResult> {
  const input = premises.length > 0
    ? `${premises.join(', ')} |= ${conclusion}`
    : `|= ${conclusion}`;
  return checkValidity(input, timeout);
}
