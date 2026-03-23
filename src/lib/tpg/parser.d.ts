export class Parser {
    constructor();
    R: string;
    w: string;
    isModal: boolean;
    arities: Record<string, number>;
    parseFormula(str: string): any;
    parseAccessibilityFormula(str: string): any;
    parseInput(str: string): any;
    getSymbols(type: string): string[];
    registerExpression(type: string, symbol: string, precedence: number, arity?: number): void;
}
