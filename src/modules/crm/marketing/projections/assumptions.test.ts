import { describe, expect, it } from 'vitest'
import { emptyForm, sharePoints, toDraft, validate, type MarketingForm } from './assumptions'

const filled = (): MarketingForm => {
  const f = emptyForm('2026-11-01')
  f.sales_plan_id = 'p'
  f.target = '3'
  f.rates = {
    qualification: { numerator: '3', denominator: '10' },
    visit: { numerator: '1', denominator: '4' },
    attendance: { numerator: '1', denominator: '1' },
    negotiation: { numerator: '1', denominator: '5' },
    closing: { numerator: '1', denominator: '3' },
  }
  f.channels = [{ channel_id: 'c', share: '100', cpl: '500.00', paid: true }]
  return f
}
describe('marketing assumptions', () => {
  it('accepts the funnel fixture and keeps one third exact', () => {
    const f = filled()
    expect(validate(f)).toEqual([])
    expect(toDraft(f).rates.closing).toEqual({ numerator: 1, denominator: 3 })
    expect(toDraft(f).channels[0].cpl).toBe('500.00')
  })
  it('surfaces invalid ratios instead of fixing them', () => {
    const f = filled()
    f.rates.closing = { numerator: '4', denominator: '3' }
    f.rates.visit = { numerator: '1', denominator: '0' }
    const msgs = validate(f).map((p) => p.field)
    expect(msgs).toEqual(expect.arrayContaining(['closing', 'visit']))
  })
  it('requires shares to total exactly 100%', () => {
    const f = filled()
    f.channels = [
      { channel_id: 'a', share: '33.33', cpl: '1.00', paid: true },
      { channel_id: 'b', share: '66.66', cpl: '1.00', paid: false },
    ]
    expect(sharePoints(f.channels)).toBe(9999n)
    expect(validate(f).some((p) => p.field === 'channels')).toBe(true)
    f.channels[1].share = '66.67'
    expect(validate(f)).toEqual([])
  })
})
