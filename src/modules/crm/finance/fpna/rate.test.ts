import { describe, expect, it } from 'vitest'
import { percentToRate, rateToPercent } from './rate'

describe('interest rate conversion', () => {
  it('converts percent to an exact fraction', () => {
    expect(percentToRate('10')).toBe('0.10')
    expect(percentToRate('10.5')).toBe('0.105')
    expect(percentToRate('0')).toBe('0.00')
    expect(percentToRate('100')).toBe('1.00')
    expect(percentToRate('8.75%')).toBe('0.0875')
  })
  it('refuses anything above 100% or not a number', () => {
    expect(percentToRate('100.01')).toBeNull()
    expect(percentToRate('abc')).toBeNull()
    expect(percentToRate('-1')).toBeNull()
  })
  it('shows a fraction as percent', () => {
    expect(rateToPercent('0.105')).toBe('10.5%')
    expect(rateToPercent('0.10')).toBe('10%')
    expect(rateToPercent('0.00')).toBe('0%')
  })
})
