import { Application, Ast, Constant } from 'coastline/src/lambda_pi/ast'

// Assumes beta-normal MacLogic formula ASTs (as produced by elaboration and proof search).
export const unwrap_ml = (ast: Ast): Ast => {
    if (ast instanceof Application && ast.head instanceof Constant && ast.head.id === 'ml') {
        return ast.arg
    }
    throw new Error('Expected ml-wrapped Ast')
}
