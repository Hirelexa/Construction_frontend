import { describe, expect, it } from 'vitest'
import { compactInr, conserves, splitByWeights, splitEven } from './money'

describe('FP&A money', () => {
  it('F02: ₹100 over 12 months is eleven ₹8.33 and a last ₹8.37', () => {
    const s = splitEven('100.00', 12)
    expect(s.slice(0, 11).every((x) => x === '8.33')).toBe(true)
    expect(s[11]).toBe('8.37')
    expect(conserves('100.00', s)).toBe(true)
  })
  it('F01: ₹1,20,00,000 over 12 months is twelve ₹10,00,000', () => {
    expect(new Set(splitEven('12000000.00', 12))).toEqual(new Set(['1000000.00']))
  })
  it('F05: ₹2 lakh over 11 months is ten ₹18,181.82 and a last ₹18,181.80', () => {
    const s = splitEven('200000.00', 11)
    expect(s.slice(0, 10).every((x) => x === '18181.82')).toBe(true)
    expect(s[10]).toBe('18181.80')
    expect(conserves('200000.00', s)).toBe(true)
  })
  it('weights must sum to exactly 1 (101% is refused), and the residue lands in the last month', () => {
    expect(splitByWeights('100.00', ['0.5', '0.51'])).toBeNull()
    expect(splitByWeights('100.00', ['0.3333', '0.3333', '0.3334'])).toEqual([
      '33.33',
      '33.33',
      '33.34',
    ])
    expect(splitByWeights('100.00', ['x', '1'])).toBeNull()
  })
  it('shows lakh and crore compactly with an exact negative sign', () => {
    expect(compactInr('12000000.00')).toBe('₹1.20 Cr')
    expect(compactInr('1000000.00')).toBe('₹10.00 L')
    expect(compactInr('-500000.00')).toBe('−₹5.00 L')
    expect(compactInr('99999.00')).toBe('₹99,999')
    expect(compactInr(null)).toBe('—')
  })
})
