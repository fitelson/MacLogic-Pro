// Regression tests for M4 (exponential formula parser) and M9 (unbounded auto-prover cache)
// from the 2026-12-15 code review.
import { is_sequent } from 'coastline/src/construction/sequent'
import { Ast } from 'coastline/src/lambda_pi/ast'
import { ast_to_string } from 'coastline/src/lambda_pi/utilities'
import { autoProve, autoProverCacheStats, FAIL_CACHE_MAX_ENTRIES } from '../../src/components/MacLogicConstructor/auto_prover'
import { MacLogicIIInputerParser } from '../../src/components/MacLogicConstructor/interfaces/maclogic_ii_input_parser'
import { is_parse_failure, parse } from '../../src/components/MacLogicConstructor/maclogic_parser'
import { is_parse_failure as is_legacy_parse_failure, parse as legacy_parse } from '../../src/components/MacLogicConstructor/parser'

const nest = (levels: number, text: string): string => '('.repeat(levels) + text + ')'.repeat(levels)
const left_nested_iff = (levels: number): string => {
  let formula = 'A'
  for (let k = 0; k < levels; k++) formula = `(${formula} ↔ B)`
  return formula
}
const parsed_string = (text: string): string => {
  const parsed = parse(text)
  if (is_parse_failure(parsed)) throw new Error(`parse failure for ${text}`)
  return ast_to_string(parsed)
}
const elapsed = (f: () => void): number => {
  const start = Date.now()
  f()
  return Date.now() - start
}

// Before the fix: 7 levels of parentheses took about 3.5 s (x5 per level) and 10 levels did not
// finish in two minutes, so a one-second bound separates the two grammars by orders of magnitude.
describe('M4: nested formulas parse in linear time', () => {
  test('app parser: 10, 30 and 200 levels of redundant parentheses', () => {
    for (const levels of [10, 30, 200]) {
      let result = ''
      expect(elapsed(() => { result = parsed_string(nest(levels, 'A & B')) })).toBeLessThan(1000)
      expect(result).toEqual(parsed_string('A & B'))
    }
  })

  test('app parser: mixed brackets and left-nested biconditionals', () => {
    expect(elapsed(() => {
      expect(is_parse_failure(parse(left_nested_iff(40)))).toBe(false)
      expect(parsed_string('[{((((((((A))))))))}] → {[((((((((B))))))))]}')).toEqual(parsed_string('A → B'))
      expect(parsed_string(`~${nest(12, `(∀x)${nest(12, 'Fx ∨ ~Fx')}`)}`)).toEqual(parsed_string('~(∀x)(Fx ∨ ~Fx)'))
    })).toBeLessThan(1000)
  })

  test('legacy parser: 10, 30 and 200 levels of redundant parentheses', () => {
    for (const levels of [10, 30, 200]) {
      let result: unknown
      expect(elapsed(() => { result = legacy_parse(nest(levels, 'A & B')) })).toBeLessThan(1000)
      expect(result).toEqual(['&', ['A'], ['B']])
    }
  })

  test('the single-tail grammar accepts and rejects what the old grammar did', () => {
    const connectives: [string, string][] = [
      ['&', 'and'], ['^', 'and'], ['/\\', 'and'], ['∧', 'and'], ['\\/', 'or'], ['∨', 'or'],
      ['->', 'imp'], ['→', 'imp'], ['<->', 'iff'], ['↔', 'iff']
    ]
    for (const [symbol, constant] of connectives) {
      expect(parsed_string(`A ${symbol} B`)).toEqual(`${constant} A B`)
      expect(parsed_string(`A${symbol}B`)).toEqual(`${constant} A B`)
    }
    expect(parsed_string('-A -> -B')).toEqual(parsed_string('~A → ~B'))
    expect(parsed_string('A')).toEqual('A')
    for (const bad of ['A &', '& A', 'A & B & C', 'A B', '(A', 'A)', '', 'A - > B']) {
      expect(is_parse_failure(parse(bad))).toBe(true)
      expect(is_legacy_parse_failure(legacy_parse(bad))).toBe(true)
    }
    expect(legacy_parse('(A → B) ↔ ~C')).toEqual(['↔', ['→', ['A'], ['B']], ['~', ['C']]])
  })
})

describe('M9: the auto-prover negative cache is bounded', () => {
  const sequent_of = (assumptions: string, conclusion: string) => {
    const parsed = new MacLogicIIInputerParser().parse_and_elaborate_sequent(assumptions, conclusion)
    if (!is_sequent(parsed)) throw new Error(`could not parse ${assumptions} ⊢ ${conclusion}`)
    return parsed
  }
  const statement_of = (line: { statement: Ast }) => ast_to_string(line.statement)

  test('a capped cache still finds the same proof', () => {
    const problem = sequent_of('', '((A → B) → A) → A')
    const uncapped = autoProve(problem, 10000)
    const uncapped_entries = autoProverCacheStats().entries
    expect(uncapped).not.toBeNull()
    expect(uncapped_entries).toBeGreaterThan(3)
    expect(uncapped_entries).toBeLessThanOrEqual(FAIL_CACHE_MAX_ENTRIES)

    const capped = autoProve(problem, 10000, { maxFailCacheEntries: 3 })
    expect(autoProverCacheStats().entries).toBeLessThanOrEqual(3)
    expect(capped).not.toBeNull()
    expect(capped!.map(statement_of)).toEqual(uncapped!.map(statement_of))

    expect(autoProve(problem, 10000, { maxFailCacheEntries: 0 })).not.toBeNull()
    expect(autoProverCacheStats()).toEqual({ entries: 0, keyChars: 0 })
  })

  test('the default cap applies when no option is given', () => {
    expect(autoProve(sequent_of('A ∨ B, ~A', 'B'), 10000)).not.toBeNull()
    const stats = autoProverCacheStats()
    expect(stats.entries).toBeLessThanOrEqual(FAIL_CACHE_MAX_ENTRIES)
    expect(stats.keyChars).toBeGreaterThanOrEqual(stats.entries)
  })
})
