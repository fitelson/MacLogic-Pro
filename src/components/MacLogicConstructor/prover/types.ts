// Types for TPG validity checking integration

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
