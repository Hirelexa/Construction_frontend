import { describe, expect, it } from 'vitest'
import { byBooking, receiptTotals, receiptsThrough, stageName, triggerName } from './basisModel'

describe('collection basis', () => {
  const receipts = [
    { month: '2026-11-01', booking: '5252075.00', aos: '0.00', clp: '0.00', total: '5252075.00' },
    {
      month: '2026-12-01',
      booking: '4757850.00',
      aos: '5252075.00',
      clp: '0.00',
      total: '10009925.00',
    },
    { month: '2027-01-01', booking: '100.10', aos: '0.00', clp: '0.20', total: '100.30' },
  ]
  it('adds the server monthly figures by stage without rounding errors', () => {
    expect(receiptTotals(receipts)).toEqual({
      booking: '10010025.10',
      aos: '5252075.00',
      clp: '0.20',
      total: '15262100.30',
    })
  })
  it('totals through a month, inclusive', () => {
    expect(receiptsThrough(receipts, '2026-12')).toBe('15262000.00')
    expect(receiptsThrough(receipts, '2026-10')).toBe('0.00')
  })
  it('groups receivables by booking, largest first, and counts only past-due amounts as overdue', () => {
    const rows = byBooking(
      [
        { booking_id: 'a', outstanding: '100.00', due_on: '2026-12-01' },
        { booking_id: 'a', outstanding: '50.50', due_on: '2027-01-01' },
        { booking_id: 'b', outstanding: '900.00', due_on: null },
      ],
      '2026-12-23',
    )
    expect(rows.map((r) => r.bookingId)).toEqual(['b', 'a'])
    expect(rows[1]).toMatchObject({ invoices: 2, outstanding: '150.50', overdue: '100.00' })
    expect(rows[0].overdue).toBe('0.00')
  })
  it('names stages and triggers in words', () => {
    expect(stageName('aos')).toBe('Agreement (AOS)')
    expect(stageName('clp')).toBe('Construction-linked')
    expect(triggerName('on_stage')).toBe('on a construction stage')
  })
})
