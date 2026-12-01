import { Formula } from './formula';
import { Parser } from './parser';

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
    constructor(initFormulas: Formula[], parser: Parser, accessibilityConstraints?: Formula[], s5?: boolean);
    model: Model;
    nextStep(): boolean;
}
