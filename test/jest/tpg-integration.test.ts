// Integration tests that run the real (unmocked) TPG library through the
// wrapper. They guard the vendored TPG port (src/lib/tpg) and the local
// MacLogic modifications to it.

import {
  checkValidity,
  clearValidityCache,
} from '../../src/components/MacLogicConstructor/prover/tpg-wrapper'

describe('TPG integration (real prover)', () => {
  beforeEach(() => clearValidityCache())

  test('proves a valid propositional sequent', async () => {
    const r = await checkValidity('P, P → Q |= Q')
    expect(r.valid).toBe(true)
    expect(r.proofGuide?.atoms).toEqual(expect.arrayContaining(['P', 'Q']))
  })

  test('finds a propositional countermodel', async () => {
    const r = await checkValidity('P |= Q')
    expect(r.valid).toBe(false)
    expect(r.counterModel?.predicates).toEqual({ P: true, Q: false })
  })

  test('accepts primed names', async () => {
    const r = await checkValidity("∀x(Fx → Gx), Fa' |= Ga'")
    expect(r.valid).toBe(true)
  })

  test('returns numeric extensions for relations and constants', async () => {
    const r = await checkValidity('∀y∃xFxy |= ∃x∀yFxy')
    expect(r.valid).toBe(false)
    const cm = r.counterModel!
    expect(cm.domain.length).toBe(2)
    const ext = cm.predicates.F as number[][]
    for (const tuple of ext) {
      for (const v of tuple) expect(typeof v).toBe('number')
    }
  })

  test('returns total numeric function extensions', async () => {
    const r = await checkValidity('|= ∀x∃y(Fx → Ff(y)) → (¬Fa ∨ Ff(a))')
    expect(r.valid).toBe(false)
    const cm = r.counterModel!
    expect(typeof cm.constants.a).toBe('number')
    const f = cm.functions!.f
    expect(f.length).toBe(cm.domain.length)
    for (const row of f) for (const v of row) expect(typeof v).toBe('number')
  })

  test('hides modelfinder-internal symbols from countermodels', async () => {
    // Large enough for the modelfinder to introduce definitional (Tseitin)
    // predicates; none of them may leak into the reported countermodel.
    const r = await checkValidity(
      '|= ∀x((∃x(Pxa→∀yRy))∧∀y∃zQxyz)↔∀x∃b∀y((Pba→Ry)∧Qxyf(x,y))'
    )
    expect(r.valid).toBe(false)
    expect(Object.keys(r.counterModel!.predicates).sort()).toEqual(['P', 'Q', 'R'])
  })

  test('times out to an unknown result while the search keeps yielding', async () => {
    const started = Date.now()
    // Valid but beyond the prover's reach in 200ms.
    const r = await checkValidity(
      '|= (∀x∀y∀z(Mxyz↔(Lyx∧Lxz))∧∀x∀y∀z((Lxy∧Lyz)→Lxz))→∀x∀y∀z∀w((Mxyz∧Mwxz)→Mwyz)',
      200
    )
    expect(r.valid).toBeNull()
    expect(r.timeout).toBe(true)
    expect(Date.now() - started).toBeLessThan(2000)
  })

  test('finds countermodels that need the upstream modelfinder', async () => {
    // Earlier MacLogic TPG versions timed out on these (10s budget).
    for (const input of [
      '|= ¬∀z∀y∃x¬((Rxy → Ryx) ∨ Rzx)',
      '|= (∃xFx∧∃xGx∧∃x∀y(Fy→¬Hxy)∧∀x∃y(Hyx→¬Gx))→∃x∃y∀z((¬Hxz∧Hzy)→¬(Fz∧Gz))',
    ]) {
      const r = await checkValidity(input, 10000)
      expect(r.valid).toBe(false)
    }
  })

  test('respects distinct-constant constraints in countermodels', async () => {
    const r = await checkValidity('Fa, ¬(a = b) |= Fb')
    expect(r.valid).toBe(false)
    const cm = r.counterModel!
    expect(cm.constants.a).not.toBe(cm.constants.b)
  })

  test('aborts promptly via AbortSignal', async () => {
    const controller = new AbortController()
    // A valid but hard sequent keeps the prover busy.
    const p = checkValidity(
      '|= (∀x∀y∀z(Mxyz↔(Lyx∧Lxz))∧∀x∀y∀z((Lxy∧Lyz)→Lxz))→∀x∀y∀z∀w((Mxyz∧Mwxz)→Mwyz)',
      10000,
      controller.signal
    )
    setTimeout(() => controller.abort(), 50)
    const r = await p
    expect(r.aborted).toBe(true)
  })
})
