import { Application, Ast, Constant } from 'coastline/src/lambda_pi/ast';

// Assumes beta-normal MacLogic formula ASTs (as produced by elaboration and proof search).
export const ml_wrapped = (ast: Ast): boolean =>
  ast instanceof Application && ast.head instanceof Constant && ast.head.id === 'ml';
