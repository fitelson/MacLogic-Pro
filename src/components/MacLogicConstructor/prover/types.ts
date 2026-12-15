// Types for TPG validity checking integration

/**
 * The 0-place symbol that stands for "some proposition" in the TPG encoding of ⋏ and ⊤:
 * ⋏ is sent as `($ ∧ ¬$)` and ⊤ as `($ ∨ ¬$)`. TPG's parser accepts `$` as a proposition letter and
 * MacLogic's parser can never produce it, so it cannot clash with a user symbol. It is the only
 * symbol of the input that is hidden from countermodels.
 */
export const TPG_RESERVED_SYMBOL = '$';

export interface ProofGuide {
  atoms: string[];  // Atom names to LEM-cut on (from TPG closed tableau)
}

export interface ValidityResult {
  valid: boolean | null;  // null means unknown (timeout)
  counterModel?: CountermodelData;
  proofGuide?: ProofGuide;  // Guide for auto-prover when valid
  error?: string;
  timeout?: boolean;
  aborted?: boolean;
}

export interface CountermodelData {
  domain: number[];
  worlds?: number[];
  predicates: Record<string, boolean | number[] | number[][]>;
  predicateArities?: Record<string, number>;
  constants: Record<string, number>;
  functions?: Record<string, number[][]>;
}

export type ProverStatus = 'idle' | 'running' | 'finished' | 'timeout' | 'error';
