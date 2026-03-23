import { Ctx } from 'coastline/src/logical_framework/ctx';
import { Ast, Lambda, Variable } from 'coastline/src/lambda_pi/ast';
import { app, con, func_type, mvlist, type_k } from 'coastline/src/lambda_pi/shorthands';
import { mk_map } from 'coastline/src/map/RecursiveMap';
import { absurd, and, iff, imp, not, o, or, pred, prop, taut } from './maclogic_shorthands';
import { check, check_ctx } from 'coastline/src/logical_framework/synthesize_type';
import { Env } from 'coastline/src/logical_framework/env';
import { MatchClause, match_clause } from 'coastline/src/unification/first_order_match_clauses';
import { declare } from 'coastline/src/utilities';
import { mk_sig } from 'coastline/src/logical_framework/sig2';

export const sig = mk_sig(
    [con('o'), type_k],
    [con('i'), type_k],
    [con('absurd'), o],
    [con('taut'), o],
    [con('not'), prop(1)],
    [con('and'), prop(2)],
    [con('or'), prop(2)],
    [con('imp'), prop(2)],
    [con('iff'), prop(2)],
    [con('forall'), func_type([pred(1)], o)],
    [con('exists'), func_type([pred(1)], o)]
)

export const check_fol_ctx = (ctx: Ctx): boolean => check_ctx(sig, ctx)
export const check_fol_formula = (ctx: Ctx, formula: Ast): boolean => check(new Env(sig, ctx, mk_map()), formula, o)

const [X, Y] = mvlist('X', 'Y')

export const match_absurd = <R>(f: () => R): MatchClause<R> => match_clause(absurd, () => f())
export const match_taut = <R>(f: () => R): MatchClause<R> => match_clause(taut, () => f())
export const match_not = <R>(f: (x: Ast) => R): MatchClause<R> => match_clause(not(X), (u) => f(u('X')))
export const match_binary = (op: (l: Ast, r: Ast) => Ast) => <R>(f: (l: Ast, r: Ast) => R): MatchClause<R> => match_clause(op(X, Y), (u) => f(u('X'), u('Y')))
export const match_and = match_binary(and)
export const match_or = match_binary(or)
export const match_imp = match_binary(imp)
export const match_iff = match_binary(iff)
export const match_quant = (q: string) => <R>(f: (v: Variable, b: Ast) => R): MatchClause<R> => match_clause(app(con(q), X), (u) => declare(u('X') as Lambda, (X) => f(X.bound, X.scope)))
export const match_forall = match_quant('forall')
export const match_exists = match_quant('exists')