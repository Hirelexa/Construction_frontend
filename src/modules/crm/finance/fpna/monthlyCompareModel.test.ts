import { describe, expect, it } from 'vitest'
import { fromPaise, toPaise } from '@shared/api/planning'
import {
  COLLECTION_MEASURES,
  PLANNING_MEASURES,
  PLANNING_UNAVAILABLE,
  headline,
  monthRows,
  type Periods,
} from './monthlyCompareModel'

const period = (start: string, over: Record<string, string | null> = {}) =>
  ({
    start,
    end: start,
    opening: '100.00',
    collected: '1000.00',
    other_in: '0.00',
    financing_in: '0.00',
    operating_out: '400.00',
    investing_out: '0.00',
    principal: '0.00',
    interest: '0.00',
    fees: '0.00',
    closing: '700.00',
    restricted: null,
    available: null,
    gap: null,
    ...over,
  }) as unknown as Periods[number]
const measure = (id: string) => PLANNING_MEASURES.find((m) => m.id === id)!

describe('month by month comparison of stored snapshots', () => {
  it('aligns months, and gives the change with its percentage of the earlier figure', () => {
    const earlier = [period('2026-12-01'), period('2027-01-01', { collected: '2000.00' })]
    const later = [
      period('2026-12-01', { collected: '1250.00' }),
      period('2027-01-01', { collected: '2000.00' }),
    ]
    const rows = monthRows(measure('collected'), earlier, later, toPaise, fromPaise)
    expect(rows.map((r) => r.month)).toEqual(['2026-12-01', '2027-01-01'])
    expect(rows[0].change).toBe('+250.00 (+25.0%)')
    expect(rows[1].change).toBe('0.00 (0.0%)')
  })

  it('shows no percentage when the earlier figure is zero, and no change when a figure is not stored', () => {
    const earlier = [period('2026-12-01', { financing_in: '0.00', fees: null })]
    const later = [period('2026-12-01', { financing_in: '500.00', fees: '10.00' })]
    expect(monthRows(measure('financing_in'), earlier, later, toPaise, fromPaise)[0].change).toBe(
      '+500.00',
    )
    const fees = monthRows(measure('fees'), earlier, later, toPaise, fromPaise)[0]
    expect(fees.earlier).toBeNull()
    expect(fees.change).toBe('—')
  })

  it('says which side lacks a month instead of inventing it', () => {
    const rows = monthRows(
      measure('closing'),
      [period('2026-12-01')],
      [period('2026-12-01'), period('2027-01-01')],
      toPaise,
      fromPaise,
    )
    expect(rows[1]).toMatchObject({ month: '2027-01-01', earlier: null, missing: 'earlier' })
    expect(rows[1].change).toBe('—')
  })

  it('reads a headline: a flow adds up, opening is the first month, closing the last, and any gap makes it unavailable', () => {
    const p = [
      period('2027-01-01', { opening: '900.00', closing: '950.00' }),
      period('2026-12-01', { opening: '100.00', closing: '700.00' }),
    ]
    expect(headline(measure('collected'), p, toPaise, fromPaise)).toBe('2000.00')
    expect(headline(measure('opening'), p, toPaise, fromPaise)).toBe('100.00')
    expect(headline(measure('closing'), p, toPaise, fromPaise)).toBe('950.00')
    expect(
      headline(
        measure('fees'),
        [period('2026-12-01', { fees: null }), period('2027-01-01')],
        toPaise,
        fromPaise,
      ),
    ).toBeNull()
    expect(headline(measure('collected'), [], toPaise, fromPaise)).toBeNull()
  })

  it('adds the three receipt stages for customer collections and never estimates marketing or contractor spend', () => {
    const customer = COLLECTION_MEASURES.find((m) => m.id === 'customer')!
    expect(customer.read({ booking: '10.00', aos: '20.00', clp: '30.50' })).toBe('60.50')
    expect(customer.read({ booking: null, aos: null, clp: null })).toBeNull()
    expect(PLANNING_UNAVAILABLE.map((u) => u.label)).toEqual([
      'Marketing expenditure',
      'Contractor expenditure',
    ])
    expect(PLANNING_MEASURES.some((m) => /marketing|contractor/i.test(m.label))).toBe(false)
  })
})
