// AST to TPG String Converter
// Converts MacLogic's lambda-pi AST formulas to TPG input format

import { Ast, Application, Constant, Lambda, Variable } from 'coastline/src/lambda_pi/ast';
import { Sequent } from 'coastline/src/construction/sequent';
import { ml_wrapped } from '../ml_wrapped';
import { unwrap_ml } from '../unwrap_ml';
import { is_pi } from 'coastline/src/lambda_pi/utilities';
import { TPG_RESERVED_SYMBOL } from './types';

/**
 * Convert a MacLogic AST formula to TPG input string format.
 * TPG expects formulas using these operators: ∧ ∨ → ↔ ¬ ∀ ∃
 */
export function astToTpgString(ast: Ast): string {
  // Unwrap ml(...) wrapper if present
  const unwrapped = ml_wrapped(ast) ? unwrap_ml(ast) : ast;

  if (unwrapped instanceof Constant) {
    if (unwrapped.id === 'absurd') {
      // Convert absurd (⋏) to a contradiction that TPG understands.
      // A multi-letter name such as `Zfalsum` does not work: TPG predicates are one character, so it
      // would be read as the predicate `Z` applied to the terms f, a, l, s, u, m.
      return `(${TPG_RESERVED_SYMBOL} ∧ ¬${TPG_RESERVED_SYMBOL})`;
    }
    if (unwrapped.id === 'taut') {
      // Convert taut to a tautology that TPG understands
      return `(${TPG_RESERVED_SYMBOL} ∨ ¬${TPG_RESERVED_SYMBOL})`;
    }
    return capitalizeFirst(unwrapped.id);
  }

  if (unwrapped instanceof Application) {
    const head = unwrapped.head;
    if (head instanceof Constant) {
      if (head.id === 'not') {
        return `¬${wrapIfComplex(astToTpgString(unwrapped.arg))}`;
      }
      if (head.id === 'forall') {
        if (unwrapped.arg instanceof Lambda) {
          return `∀${unwrapped.arg.bound.id}${wrapIfComplex(astToTpgString(unwrapped.arg.scope))}`;
        }
        throw new Error('Unsupported forall AST: expected lambda quantifier body');
      }
      if (head.id === 'exists') {
        if (unwrapped.arg instanceof Lambda) {
          return `∃${unwrapped.arg.bound.id}${wrapIfComplex(astToTpgString(unwrapped.arg.scope))}`;
        }
        throw new Error('Unsupported exists AST: expected lambda quantifier body');
      }
    } else if (head instanceof Application && head.head instanceof Constant) {
      const op = head.head.id;
      if (op === 'and') return `(${astToTpgString(head.arg)} ∧ ${astToTpgString(unwrapped.arg)})`;
      if (op === 'or') return `(${astToTpgString(head.arg)} ∨ ${astToTpgString(unwrapped.arg)})`;
      if (op === 'imp') return `(${astToTpgString(head.arg)} → ${astToTpgString(unwrapped.arg)})`;
      if (op === 'iff') return `(${astToTpgString(head.arg)} ↔ ${astToTpgString(unwrapped.arg)})`;
    }
  }

  return atomicToTpg(unwrapped);
}

/**
 * Convert an atomic formula (predicate application or propositional variable) to TPG format.
 */
function atomicToTpg(ast: Ast): string {
  // Check if it's a simple variable (propositional letter)
  if (ast instanceof Variable) {
    // Capitalize for TPG format (propositional letters are uppercase)
    return capitalizeFirst(ast.id);
  }

  // Check if it's an application (predicate with arguments)
  if (ast instanceof Application) {
    const { head, args } = flattenApplication(ast);

    if (head instanceof Variable) {
      const predName = capitalizeFirst(head.id);
      if (args.length === 0) {
        // Propositional letter
        return predName;
      }
      // Predicate with terms
      const termStr = args.map(termToTpg).join('');
      return predName + termStr;
    }

    if (head instanceof Constant) {
      // Shouldn't reach here for standard formulas after unify_clauses
      return capitalizeFirst(head.id);
    }
  }

  // Fallback: treat as propositional letter
  if (ast instanceof Constant) {
    return capitalizeFirst(ast.id);
  }

  throw new Error(`Cannot convert AST to TPG format: ${JSON.stringify(ast)}`);
}

/**
 * Convert a term to TPG format.
 * Individual constants are lowercase, variables are lowercase.
 */
function termToTpg(term: Ast): string {
  if (term instanceof Variable) {
    return term.id.toLowerCase();
  }

  if (term instanceof Constant) {
    return term.id.toLowerCase();
  }

  if (term instanceof Application) {
    const { head, args } = flattenApplication(term);
    if (head instanceof Variable || head instanceof Constant) {
      const funcName = (head instanceof Variable ? head.id : head.id).toLowerCase();
      if (args.length > 0) {
        return `${funcName}(${args.map(termToTpg).join(',')})`;
      }
      return funcName;
    }
  }

  return String(term);
}

/**
 * Flatten nested applications into head + args.
 */
function flattenApplication(app: Ast): { head: Ast; args: Ast[] } {
  const args: Ast[] = [];
  let current: Ast = app;
  while (current instanceof Application) {
    args.unshift(current.arg);
    current = current.head;
  }
  return { head: current, args };
}

/**
 * Wrap string in parentheses if it contains operators (is complex).
 */
function wrapIfComplex(s: string): string {
  // Already has outer parens or is atomic
  if (s.startsWith('(') || s.startsWith('∀') || s.startsWith('∃') || s.startsWith('¬')) {
    return s;
  }
  // Contains operators - needs wrapping
  if (s.includes('∧') || s.includes('∨') || s.includes('→') || s.includes('↔')) {
    return `(${s})`;
  }
  return s;
}

/**
 * Capitalize the first character of a string.
 */
function capitalizeFirst(s: string): string {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Extract all individual constants from an AST.
 * Constants are lowercase letters (possibly with primes, e.g. a, a', a'') that appear as terms in predicates.
 */
function extractConstants(ast: Ast, boundVars: Set<string> = new Set()): Set<string> {
  const constants = new Set<string>();

  // Unwrap ml(...) wrapper if present
  const unwrapped = ml_wrapped(ast) ? unwrap_ml(ast) : ast;

  // Handle variables (could be propositional or individual constant)
  if (unwrapped instanceof Variable) {
    // Lowercase letter (possibly with primes, e.g. a, a', a'') not bound by a quantifier = individual constant
    const id = unwrapped.id;
    if (/^[a-z]'*$/.test(id) && !boundVars.has(id)) {
      constants.add(id);
    }
    return constants;
  }

  // Handle constants
  if (unwrapped instanceof Constant) {
    return constants; // Logical constants like 'absurd', 'taut' are not individual constants
  }

  // Handle applications (predicates, connectives, quantifiers)
  if (unwrapped instanceof Application) {
    // Check for quantifiers which bind variables
    if (
      unwrapped.head instanceof Constant &&
      (unwrapped.head.id === 'forall' || unwrapped.head.id === 'exists') &&
      unwrapped.arg instanceof Lambda
    ) {
      const newBoundVars = new Set(boundVars);
      newBoundVars.add(unwrapped.arg.bound.id);
      return extractConstants(unwrapped.arg.scope, newBoundVars);
    }

    // For other applications, recurse into head and arg
    const headConstants = extractConstants(unwrapped.head, boundVars);
    const argConstants = extractConstants(unwrapped.arg, boundVars);
    for (const c of headConstants) constants.add(c);
    for (const c of argConstants) constants.add(c);
  }

  return constants;
}

/**
 * Generate inequality constraints for all pairs of constants.
 * Returns strings like "¬(a = b)" for TPG format.
 */
function generateInequalityConstraints(constants: Set<string>): string[] {
  const constraints: string[] = [];
  const sortedConstants = [...constants].sort();

  for (let i = 0; i < sortedConstants.length; i++) {
    for (let j = i + 1; j < sortedConstants.length; j++) {
      // TPG format for inequality: ¬(a = b) or just a ≠ b
      constraints.push(`¬(${sortedConstants[i]} = ${sortedConstants[j]})`);
    }
  }

  return constraints;
}

/**
 * Convert a MacLogic Sequent to TPG input format.
 * Format: "Premise1, Premise2, ... |= Conclusion"
 *
 * Automatically adds inequality constraints for all distinct constants
 * to enforce the standard interpretation where a≠b, a≠c, b≠c, etc.
 */
/**
 * Check if an AST is an internal type declaration rather than a formula.
 * Internal types like 'i' (individual type) and 'o' (proposition type) should be skipped.
 */
function isInternalType(ast: Ast): boolean {
  if (is_pi(ast)) return true;
  if (ast instanceof Constant) {
    // 'i' is the individual type, 'o' is the proposition type
    return ast.id === 'i' || ast.id === 'o';
  }
  return false;
}

export function sequentToTpgInput(sequent: Sequent): string {
  const premises: string[] = [];

  // Collect all constants from the sequent
  const allConstants = new Set<string>();

  // Convert assumptions from Ctx (RecursiveMap) to TPG premise strings
  // The assumptions map variable names to their types (formulas being assumed)
  for (const [, ast] of sequent.assumptions.entries()) {
    // Skip internal type declarations (i, o) - only include actual formulas
    if (isInternalType(ast)) {
      continue;
    }
    // Each assumption is a formula (type o)
    premises.push(astToTpgString(ast));
    // Extract constants from this assumption
    for (const c of extractConstants(ast)) {
      allConstants.add(c);
    }
  }

  const conclusion = astToTpgString(sequent.conclusion);

  // Extract constants from the conclusion
  for (const c of extractConstants(sequent.conclusion)) {
    allConstants.add(c);
  }

  // Add inequality constraints for distinct constants (standard interpretation)
  const inequalityConstraints = generateInequalityConstraints(allConstants);
  premises.push(...inequalityConstraints);

  if (premises.length === 0) {
    // No premises - just the conclusion (tautology check)
    return `|= ${conclusion}`;
  }

  return `${premises.join(', ')} |= ${conclusion}`;
}

/**
 * Check if an AST contains any quantifiers (∀ or ∃).
 */
function astHasQuantifiers(ast: Ast): boolean {
  // Unwrap ml(...) wrapper if present
  const unwrapped = ml_wrapped(ast) ? unwrap_ml(ast) : ast;

  if (unwrapped instanceof Application) {
    const head = unwrapped.head;
    if (head instanceof Constant) {
      if (head.id === 'forall' || head.id === 'exists') {
        return true;
      }
      if (head.id === 'not') {
        return astHasQuantifiers(unwrapped.arg);
      }
    } else if (head instanceof Application && head.head instanceof Constant) {
      const op = head.head.id;
      if (op === 'and' || op === 'or' || op === 'imp' || op === 'iff') {
        return astHasQuantifiers(head.arg) || astHasQuantifiers(unwrapped.arg);
      }
    }
  }

  return false;
}

/**
 * Check if a Sequent contains any quantifiers in its assumptions or conclusion.
 */
export function sequentHasQuantifiers(sequent: Sequent): boolean {
  // Check assumptions
  for (const [, ast] of sequent.assumptions.entries()) {
    if (isInternalType(ast)) continue;
    if (astHasQuantifiers(ast)) return true;
  }

  // Check conclusion
  return astHasQuantifiers(sequent.conclusion);
}

/**
 * Convert raw assumption and conclusion strings to TPG input format.
 * This is useful when you have the parsed S structures but not a full Sequent.
 */
export function stringsToTpgInput(assumptions: string[], conclusion: string): string {
  if (assumptions.length === 0) {
    return `|= ${conclusion}`;
  }
  return `${assumptions.join(', ')} |= ${conclusion}`;
}
