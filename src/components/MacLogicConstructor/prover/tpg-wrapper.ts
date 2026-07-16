/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call */
// TPG Prover Wrapper
// Provides a Promise-based API for validity checking using TPG

import { Parser, Prover, Model, Formula } from '../../../lib/tpg/index';
import { ValidityResult, CountermodelData, ProofGuide } from './types';

/**
 * Maximum number of entries in the validity cache before it is cleared.
 */
const CACHE_MAX_SIZE = 1000;

/**
 * Session cache for validity results.
 * Avoids re-running expensive proof searches for the same problem.
 * Keyed by TPG input string.
 */
const validityCache = new Map<string, ValidityResult>();

/**
 * Clear the validity cache (e.g., when starting a new session).
 */
export function clearValidityCache(): void {
  validityCache.clear();
}

/** @internal Exposed so regression tests can verify transient results are not cached. */
export function validityCacheSize(): number {
  return validityCache.size;
}

/**
 * Check if a sequent (in TPG input format) is valid.
 *
 * @param inputString - TPG format: "Premise1, Premise2 |= Conclusion" or "|= Formula"
 * @param timeout - Maximum time in milliseconds before aborting (default: 30000)
 * @returns Promise resolving to ValidityResult
 *
 * @example
 * // Check if modus ponens is valid
 * const result = await checkValidity('P, P → Q |= Q');
 * console.log(result.valid); // true
 *
 * @example
 * // Check if an invalid argument is invalid
 * const result = await checkValidity('P |= Q');
 * console.log(result.valid); // false
 * console.log(result.counterModel); // { domain: [0], predicates: { P: true, Q: false } }
 */
export function checkValidity(
  inputString: string,
  timeout = 10000,  // 10 second default timeout
  signal?: AbortSignal
): Promise<ValidityResult> {
  // Check cache first - avoid re-running expensive proof searches
  const cached = validityCache.get(inputString);
  if (cached) {
    return Promise.resolve(cached);
  }

  return new Promise((resolve) => {
    let settled = false;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let prover: Prover | null = null;
    let removeAbortListener: () => void = () => undefined;

    const finish = (result: ValidityResult, cache: boolean) => {
      if (settled) return;
      settled = true;
      if (timeoutId !== undefined) clearTimeout(timeoutId);
      removeAbortListener();
      // If the cache has grown too large, clear it to prevent unbounded memory use
      if (cache && validityCache.size >= CACHE_MAX_SIZE) {
        validityCache.clear();
      }
      if (cache) validityCache.set(inputString, result);
      resolve(result);
    };

    const abort = () => {
      prover?.stop();
      finish({ valid: null, aborted: true }, false);
    };

    if (signal) {
      if (signal.aborted) {
        abort();
        return;
      }
      signal.addEventListener('abort', abort, { once: true });
      removeAbortListener = () => signal.removeEventListener('abort', abort);
    }

    try {
      // Parse the input
      const parser = new Parser();
      let premises: unknown[];
      let conclusion: unknown;

      try {
        [premises, conclusion] = parser.parseInput(inputString);
      } catch (parseError) {
        finish({
          valid: null,
          error: `Parse error: ${String(parseError)}`
        }, false);
        return;
      }

      // Build initial formulas: premises + negated conclusion
      // This is the standard tableau method: prove by contradiction
      // eslint-disable-next-line @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access
      const initFormulas = premises.concat([(conclusion as { negate: () => Formula }).negate()]) as Formula[];

      // Create and configure the prover
      prover = new Prover(initFormulas, parser, []);

      // Set up timeout - return unknown (null) status instead of false
      timeoutId = setTimeout(() => {
        prover?.stop();
        finish({
          valid: null,  // null means unknown
          timeout: true
        }, false);
      }, timeout);

      // Set up completion callback
      prover.onfinished = (treeClosed: number) => {
        if (treeClosed === 1) {
          // Tree closed = proof found = sequent is valid
          const proofGuide = extractProofGuide(prover as Prover);
          finish({ valid: true, proofGuide }, true);
        } else {
          // Tree open = need to check if DPLL found a valid countermodel
          if (prover?.counterModel && prover.counterModel.domain && prover.counterModel.domain.length > 0) {
            // DPLL found a valid finite countermodel
            const counterModel = extractCountermodelData(prover.counterModel, parser);
            finish({
              valid: false,
              counterModel
            }, true);
          } else {
            // No valid countermodel found - DPLL couldn't find finite model
            // This typically means the formula requires an infinite countermodel
            finish({
              valid: null,
              timeout: true  // Reusing timeout flag to indicate "unknown"
            }, false);
          }
        }
      };

      // Optional: status updates (could be used for progress reporting)
      prover.status = () => {
        // Could emit status events here
      };

      // Start the proof search
      prover.start();

    } catch (error) {
      finish({
        valid: null,
        error: `Prover error: ${String(error)}`
      }, false);
    }
  });
}

/**
 * Check if a symbol is an internal symbol introduced by the prover/modelfinder
 * that should not be shown in the countermodel display.
 */
function isInternalSymbol(sym: string): boolean {
  // Z-prefixed symbols are our internal contradiction/tautology markers
  if (sym.startsWith('Z')) return true;
  // Single letter 'I' is used internally by TPG's modelfinder
  if (sym === 'I') return true;
  return false;
}

/**
 * Extract a proof guide from a closed TPG tableau tree.
 * Collects unique atom predicate names from literal nodes across all closed branches,
 * and term instantiation hints from gamma (universal) expansion nodes.
 */
function extractProofGuide(prover: unknown): ProofGuide | undefined {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const p = prover as any;
    const tree = p.tree;
    if (!tree || !tree.closedBranches) return undefined;

    const atomSet = new Set<string>();

    for (const branch of tree.closedBranches) {
      if (branch.literals) {
        for (const literalNode of branch.literals) {
          const formula = literalNode.formula;
          let predicate: string | undefined;
          if (formula.operator === '¬' && formula.sub && formula.sub.predicate) {
            predicate = formula.sub.predicate;
          } else if (formula.predicate) {
            predicate = formula.predicate;
          }
          if (predicate && !isInternalSymbol(predicate) && predicate !== '=') {
            atomSet.add(predicate);
          }
        }
      }
    }

    if (atomSet.size === 0) return undefined;
    return { atoms: [...atomSet].sort() };
  } catch {
    return undefined;
  }
}

/**
 * Extract structured countermodel data from TPG's Model object.
 */
function extractCountermodelData(model: Model, parser: Parser): CountermodelData {
  const extensions = model.getExtensions();

  const predicates: Record<string, boolean | number[] | number[][]> = {};
  const predicateArities: Record<string, number> = {};
  const constants: Record<string, number> = {};
  const functions: Record<string, number[][]> = {};

  // Process predicates
  const predSymbols = parser.getSymbols('predicate');
  for (const pred of predSymbols) {
    if (pred === '=' || pred === parser.R) continue; // Skip identity and accessibility
    // Skip internal symbols introduced by the prover/modelfinder
    if (isInternalSymbol(pred)) continue;
    const ext = extensions[pred];
    if (ext !== undefined) {
      predicates[pred] = ext;
    }
    // Record arity from parser (available even when extension is empty)
    const arity = parser.arities[pred];
    if (typeof arity === 'number') {
      predicateArities[pred] = arity;
    }
  }

  // Process constants
  const constSymbols = parser.getSymbols('individual constant');
  for (const cons of constSymbols) {
    if (cons === parser.w) continue; // Skip world constant
    if (isInternalSymbol(cons)) continue;
    const val = extensions[cons];
    if (typeof val === 'number') {
      constants[cons] = val;
    }
  }

  // Process function symbols
  const funcSymbols = parser.getSymbols('function symbol');
  for (const func of funcSymbols) {
    if (isInternalSymbol(func)) continue;
    const ext = extensions[func];
    if (Array.isArray(ext)) {
      functions[func] = ext as number[][];
    }
  }

  const result: CountermodelData = {
    domain: model.domain,
    predicates,
    predicateArities,
    constants
  };

  // Add worlds if modal
  if (parser.isModal && model.worlds && model.worlds.length > 0) {
    result.worlds = model.worlds;
  }

  // Add functions if any
  if (Object.keys(functions).length > 0) {
    result.functions = functions;
  }

  return result;
}

/**
 * Synchronously parse a formula to check for syntax errors.
 * Useful for validation before running the full prover.
 *
 * @param inputString - Formula or sequent in TPG format
 * @returns null if valid, error message string if invalid
 */
export function validateSyntax(inputString: string): string | null {
  try {
    const parser = new Parser();
    parser.parseInput(inputString);
    return null;
  } catch (error) {
    return String(error);
  }
}

/**
 * Check if a formula string represents a tautology (valid with no premises).
 *
 * @param formula - Single formula string
 * @param timeout - Maximum time in milliseconds
 */
export function isTautology(
  formula: string,
  timeout = 30000
): Promise<ValidityResult> {
  return checkValidity(`|= ${formula}`, timeout);
}

/**
 * Check if an argument form is valid.
 *
 * @param premises - Array of premise formula strings
 * @param conclusion - Conclusion formula string
 * @param timeout - Maximum time in milliseconds
 */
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
