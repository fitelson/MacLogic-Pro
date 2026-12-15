// Session cache of TPG validity verdicts.
// This module must not import the TPG library (src/lib/tpg), directly or indirectly: it is loaded on
// the main thread, and src/lib/tpg/array.js changes Array.prototype wherever it is loaded.

import type { ValidityResult } from './types';

const CACHE_MAX_SIZE = 1000;
const validityCache = new Map<string, ValidityResult>();

/** @internal Shared by tpg-async.ts and tpg-wrapper.ts so worker and in-process checks use one session cache. */
export function getCachedValidity(inputString: string): ValidityResult | undefined {
  return validityCache.get(inputString);
}

/** @internal Only definitive valid/invalid verdicts are cached. */
export function cacheValidityResult(inputString: string, result: ValidityResult): void {
  if (result.valid === true || result.valid === false) {
    if (validityCache.size >= CACHE_MAX_SIZE) {
      validityCache.clear();
    }
    validityCache.set(inputString, result);
  }
}

export function clearValidityCache(): void {
  validityCache.clear();
}

/** @internal Exposed so regression tests can verify transient results are not cached. */
export function validityCacheSize(): number {
  return validityCache.size;
}
