import { Formula } from './formula';
import { Parser } from './parser';

export class Prover {
    constructor(initFormulas: Formula[], parser: Parser, accessibilityConstraints?: any[]);
    initFormulas: Formula[];
    pauseLength: number;
    status: (msg: string) => void;
    onfinished: (code: number) => void;
    start(): void;
    stop(): void;
    readonly counterModel: Model | null;
    readonly tree: any;
    readonly stopped: boolean;
}

export class Model {
    worlds: number[];
    domain: number[];
    predicates: Record<string, boolean | number[] | number[][]>;
    constants: Record<string, number>;
    functions: Record<string, number[][]>;
    getExtensions(): Record<string, any>;
    toString(): string;
}

export class ModelFinder {
    constructor(initFormulas: Formula[], parser: Parser);
    find(): Model | null;
}
