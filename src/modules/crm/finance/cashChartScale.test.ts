import { describe, expect, it } from 'vitest'
import { barLabel, chartMax } from './cashChartScale'

describe('chartMax', () => {
  it('is one value for money in, money out and investment alike', () => {
    expect(
      chartMax([
        { investment: 0, moneyIn: 5_000_000, moneyOut: 20_000_000 },
        { investment: 1_000_000, moneyIn: 0, moneyOut: 3_000_000 },
      ]),
    ).toBe(20_000_000)
  })
  it('never reaches zero', () => {
    expect(chartMax([])).toBe(1)
    expect(chartMax([{ investment: 0, moneyIn: 0, moneyOut: 0 }])).toBe(1)
  })
})

describe('barLabel', () => {
  it('shows crore, lakh or rupees, so a small bar is not 0.0', () => {
    expect(barLabel(41_000_000)).toBe('4.1')
    expect(barLabel(450_000)).toBe('4.5 L')
    expect(barLabel(4_500)).toBe('4,500')
    expect(barLabel(-450_000)).toBe('4.5 L')
  })
})
