export class Formula {
    type: string;
    toString(): string;
    negate(): NegatedFormula;
}

export class AtomicFormula extends Formula {
    predicate: string;
    terms: any[];
    constructor(predicate: string, terms?: any[]);
}

export class BinaryFormula extends Formula {
    operator: string;
    sub1: Formula;
    sub2: Formula;
    constructor(operator: string, sub1: Formula, sub2: Formula);
}

export class NegatedFormula extends Formula {
    operand: Formula;
    constructor(operand: Formula);
}

export class QuantifiedFormula extends Formula {
    quantifier: string;
    variable: string;
    matrix: Formula;
    constructor(quantifier: string, variable: string, matrix: Formula);
}

export class ModalFormula extends Formula {
    operator: string;
    operand: Formula;
    constructor(operator: string, operand: Formula);
}
