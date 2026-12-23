import { describe, expect, it } from 'vitest'
import { localIso, parseRupees, todayIso, tomorrowIso } from './format'

describe('parseRupees', () => {
  it.each([
    ['1.4 Cr', 14_000_000],
    ['1.4cr', 14_000_000],
    ['2 crores', 20_000_000],
    ['95 L', 9_500_000],
    ['95 lakh', 9_500_000],
    ['85 Lacs', 8_500_000],
    ['1,40,00,000', 14_000_000],
    ['Rs 80,00,000', 8_000_000],
    ['₹1.2 crore', 12_000_000],
    ['9500000', 9_500_000],
    ['50k', 50_000],
    ['95 L', 9_500_000],
  ])('reads %s as ₹%d', (text, rupees) => {
    expect(parseRupees(text)).toBe(rupees)
  })

  it('treats an empty value as no budget', () => {
    expect(parseRupees('')).toBeNull()
    expect(parseRupees('   ')).toBeNull()
  })

  it.each(['about a crore', '1.4 Cr 2', '-5 L', '0', '2000 Cr'])('cannot read %s', (text) => {
    expect(parseRupees(text)).toBeNaN()
  })
})

describe('local dates', () => {
  it('gives the date in the viewer’s own time zone, not the UTC day', () => {
    expect(localIso(new Date(2026, 11, 23, 0, 30))).toBe('2026-12-23')
    expect(localIso(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })
  it('puts tomorrow one day after today, across a month end', () => {
    expect(todayIso()).toBe(localIso())
    const t = new Date()
    t.setDate(t.getDate() + 1)
    expect(tomorrowIso()).toBe(localIso(t))
  })
})
