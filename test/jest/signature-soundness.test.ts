import { app, con, flapp, la, ov, pi } from 'coastline/src/lambda_pi/shorthands'
import { Env } from 'coastline/src/logical_framework/env'
import { mk_map } from 'coastline/src/map/RecursiveMap'
import { synthesize } from 'coastline/src/logical_framework/synthesize_type'
import { is_sort_error } from 'coastline/src/logical_framework/sort_errors'
import { syntactic_equality } from 'coastline/src/lambda_pi/syntactic_equality'
import { sig } from '../../src/components/MacLogicConstructor/construction_interaction'
import { exists, forall, i, ml, not, pred } from '../../src/components/MacLogicConstructor/maclogic_shorthands'

describe('quantifier-shift LF signature', () => {
  const P = ov('P')
  const x = ov('x')
  const f = ov('f')
  const p = ov('p')
  const h = ov('h')
  const predicate = la(x, i, app(P, x))
  const premise = ml(forall(x, not(app(P, x))))
  const conclusion = ml(not(exists(x, app(P, x))))
  const env = new Env(sig, mk_map(['P', pred(1)], ['h', premise]), mk_map())

  test('accepts the intended direct predicate instance', () => {
    const result = synthesize(env, flapp(con('qs1'), predicate, h))
    expect(is_sort_error(result)).toBe(false)
    expect(syntactic_equality(result, conclusion)).toBe(true)
  })

  test('rejects a transformer-ignoring higher-order instance', () => {
    const transformerType = pi(p, pred(1), pred(1))
    const degeneratePhi = la(f, transformerType, predicate)
    const result = synthesize(
      new Env(sig, mk_map(['P', pred(1)], ['h', ml(forall(x, app(P, x)))]), mk_map()),
      flapp(con('qs1'), degeneratePhi, h)
    )
    expect(is_sort_error(result)).toBe(true)
  })
})
