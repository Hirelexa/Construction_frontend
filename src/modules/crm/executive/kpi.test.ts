import { describe, expect, it } from 'vitest'
import { achievement, cancellationRate, constructionView, delayedMoney } from './kpi'

describe('executive KPIs', () => {
  it('computes achievement exactly and says nothing without a target', () => {
    expect(achievement('123738050.00', '302628000.00')).toBe('40.8')
    expect(achievement('5.00', '0.00')).toBeNull()
  })
  it('computes a cancellation rate, null with no bookings', () => {
    expect(cancellationRate(1, 8)).toBe('12.5')
    expect(cancellationRate(0, 0)).toBeNull()
  })
  const m = (
    id: string,
    status: 'yet_to_start' | 'in_progress' | 'completed',
    b: string | null,
    r: string | null = null,
  ) => ({
    id,
    name: id,
    status,
    baseline_date: b,
    revised_forecast_date: r,
    actual_approved_date: null,
  })
  it('splits milestones into planned, actual, delayed and upcoming', () => {
    const v = constructionView(
      [
        m('a', 'completed', '2026-01-01'),
        m('b', 'in_progress', '2026-02-01'), // past due, not done: delayed
        m('c', 'yet_to_start', '2026-12-30', '2027-01-10'), // forecast slips: delayed
        m('d', 'yet_to_start', '2026-12-28'), // within 30 days: upcoming
        m('e', 'yet_to_start', '2027-06-01'),
      ],
      '2026-12-21',
    )
    expect(v.plannedPct).toBe(40)
    expect(v.actualPct).toBe(20)
    expect(v.delayed.map((x) => x.id)).toEqual(['b', 'c'])
    expect(v.upcoming.map((x) => x.id)).toEqual(['d'])
  })
  it('totals only entries expected later than contracted', () => {
    expect(
      delayedMoney([
        { remaining: '100.50', contract_due_on: '2026-01-01', expected_on: '2026-02-01' },
        { remaining: '50.00', contract_due_on: '2026-01-01', expected_on: '2026-01-01' },
        { remaining: '10.00', contract_due_on: null, expected_on: '2026-03-01' },
      ]),
    ).toEqual({ amount: '100.50', count: 1 })
  })
})
