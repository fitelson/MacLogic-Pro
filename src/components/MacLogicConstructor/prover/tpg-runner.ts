/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call */
// Core TPG execution logic (shared between Web Worker and in-process fallback).

import { Parser, Prover, Model, Formula } from '../../../lib/tpg/index';
import { ValidityResult, CountermodelData, ProofGuide, TPG_RESERVED_SYMBOL } from './types';

/**
 * Run a single TPG validity check directly in the current JS context.
 * Does not interact with the session cache.
 */
export function runTpgCheck(
  inputString: string,
  timeout = 10000,
  signal?: AbortSignal
): Promise<ValidityResult> {
  return new Promise((resolve) => {
    let settled = false;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let prover: Prover | null = null;
    let removeAbortListener: () => void = () => undefined;

    const finish = (result: ValidityResult) => {
      if (settled) return;
      settled = true;
      if (timeoutId !== undefined) clearTimeout(timeoutId);
      removeAbortListener();
      resolve(result);
    };

    const abort = () => {
      prover?.stop();
      finish({ valid: null, aborted: true });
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
      const parser = new Parser();
      let premises: unknown[];
      let conclusion: unknown;

      try {
        [premises, conclusion] = parser.parseInput(inputString);
      } catch (parseError) {
        finish({
          valid: null,
          error: `Parse error: ${String(parseError)}`
        });
        return;
      }

      // Record the symbols of the input now. The prover and the modelfinder register further symbols on
      // this parser later (Skolem constants and functions, Tseitin predicates); those are not the user's.
      const userSymbols = captureUserSymbols(parser);

      const initFormulas = premises.concat([(conclusion as { negate: () => Formula }).negate()]) as Formula[];
      prover = new Prover(initFormulas, parser, []);

      timeoutId = setTimeout(() => {
        prover?.stop();
        finish({
          valid: null,
          timeout: true
        });
      }, timeout);

      prover.onfinished = (treeClosed: number) => {
        if (treeClosed === 1) {
          const proofGuide = extractProofGuide(prover as Prover, userSymbols);
          finish({ valid: true, proofGuide });
        } else if (prover?.counterModel && prover.counterModel.domain && prover.counterModel.domain.length > 0) {
          const counterModel = extractCountermodelData(prover.counterModel, parser, userSymbols);
          finish({
            valid: false,
            counterModel
          });
        } else {
          finish({
            valid: null,
            timeout: true
          });
        }
      };

      prover.status = () => {
        // Progress callback intentionally unused
      };

      prover.start();
    } catch (error) {
      finish({
        valid: null,
        error: `Prover error: ${String(error)}`
      });
    }
  });
}

/** The predicate, constant and function symbols that occur in the input, as registered by the TPG parser. */
interface UserSymbols {
  predicates: Set<string>;
  constants: Set<string>;
  functions: Set<string>;
}

/**
 * Must be called right after `parser.parseInput`, before the Prover is created.
 * Every symbol of the input is the user's except the reserved `$` of the ⋏/⊤ encoding and `=`
 * (which only comes from the distinct-constants premises). No user letter is excluded: `I`, `Z` and
 * every other capital are ordinary MacLogic sentence and predicate letters.
 */
function captureUserSymbols(parser: Parser): UserSymbols {
  const ofType = (expressionType: string): Set<string> =>
    new Set(parser.getSymbols(expressionType).filter((sym) => sym !== TPG_RESERVED_SYMBOL));
  const predicates = ofType('predicate');
  predicates.delete('=');
  return { predicates, constants: ofType('individual constant'), functions: ofType('function symbol') };
}

function extractProofGuide(prover: unknown, userSymbols: UserSymbols): ProofGuide | undefined {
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
          if (predicate && userSymbols.predicates.has(predicate)) {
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

function extractCountermodelData(model: Model, parser: Parser, userSymbols: UserSymbols): CountermodelData {
  const extensions = model.getExtensions();

  const predicates: Record<string, boolean | number[] | number[][]> = {};
  const predicateArities: Record<string, number> = {};
  const constants: Record<string, number> = {};
  const functions: Record<string, number[][]> = {};

  const predSymbols = parser.getSymbols('predicate');
  for (const pred of predSymbols) {
    if (pred === '=' || pred === parser.R) continue;
    if (!userSymbols.predicates.has(pred)) continue;
    const ext = extensions[pred];
    if (ext !== undefined) {
      predicates[pred] = ext;
    }
    const arity = parser.arities[pred];
    if (typeof arity === 'number') {
      predicateArities[pred] = arity;
    }
  }

  const constSymbols = parser.getSymbols('individual constant');
  for (const cons of constSymbols) {
    if (cons === parser.w) continue;
    if (!userSymbols.constants.has(cons)) continue;
    const val = extensions[cons];
    if (typeof val === 'number') {
      constants[cons] = val;
    }
  }

  const funcSymbols = parser.getSymbols('function symbol');
  for (const func of funcSymbols) {
    if (!userSymbols.functions.has(func)) continue;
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

  if (parser.isModal && model.worlds && model.worlds.length > 0) {
    result.worlds = model.worlds;
  }

  if (Object.keys(functions).length > 0) {
    result.functions = functions;
  }

  return result;
}

/**
 * Synchronously parse a formula to check for syntax errors.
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
