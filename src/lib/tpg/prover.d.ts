import { Formula } from './formula';
import { Parser } from './parser';
import { Model } from './modelfinder';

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
