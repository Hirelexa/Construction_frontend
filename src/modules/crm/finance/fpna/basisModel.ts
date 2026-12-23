import { fromPaise, toPaise, type rc4 } from '@shared/api/planning'

/** The stage names a payment plan uses, as a person reads them. */
export const STAGE_NAME: Record<string, string> = {
  booking: 'Booking',
  aos: 'Agreement (AOS)',
  clp: 'Construction-linked',
}
export const stageName = (s: string): string => STAGE_NAME[s] ?? s.replaceAll('_', ' ')

/** What triggers a payment-plan milestone, in words. */
export const TRIGGER_NAME: Record<string, string> = {
  on_booking: 'on booking',
  on_agreement: 'on agreement',
  on_registration: 'on registration',
  on_date: 'on a date',
  on_stage: 'on a construction stage',
}
export const triggerName = (t: string): string => TRIGGER_NAME[t] ?? t.replaceAll('_', ' ')

export type StageTotals = Record<'booking' | 'aos' | 'clp', string>

/** The plan's receipts added up by stage (the server's monthly figures, added, nothing recalculated). */
export function receiptTotals(
  receipts: readonly { booking: string; aos: string; clp: string; total: string }[],
): StageTotals & { total: string } {
  const add = (k: 'booking' | 'aos' | 'clp' | 'total') =>
    fromPaise(receipts.reduce((a, r) => a + toPaise(r[k]), 0n))
  return { booking: add('booking'), aos: add('aos'), clp: add('clp'), total: add('total') }
}

/** Receipts of months up to and including `last` (YYYY-MM): "through April". */
export function receiptsThrough(
  receipts: readonly { month: string; total: string }[],
  last: string,
): string {
  return fromPaise(
    receipts.filter((r) => r.month.slice(0, 7) <= last).reduce((a, r) => a + toPaise(r.total), 0n),
  )
}

export type BookingRow = {
  bookingId: string
  invoices: number
  outstanding: string
  overdue: string
}
/** Receivables by booking (outstanding as the server reports it; overdue = past its due date). */
export function byBooking(
  rows: readonly { booking_id: string; outstanding: string; due_on: string | null }[],
  today: string,
): BookingRow[] {
  const m = new Map<string, { n: number; out: bigint; over: bigint }>()
  for (const r of rows) {
    const e = m.get(r.booking_id) ?? { n: 0, out: 0n, over: 0n }
    e.n += 1
    e.out += toPaise(r.outstanding)
    if (r.due_on && r.due_on < today) e.over += toPaise(r.outstanding)
    m.set(r.booking_id, e)
  }
  return [...m.entries()]
    .map(([bookingId, e]) => ({
      bookingId,
      invoices: e.n,
      outstanding: fromPaise(e.out),
      overdue: fromPaise(e.over),
    }))
    .sort((a, b) => (toPaise(b.outstanding) > toPaise(a.outstanding) ? 1 : -1))
}

/** Cash entries grouped by the kind of record behind them, for the "where does it come from" summary. */
export function bySource(
  items: readonly rc4.Rc4Cash[],
): { kind: string; count: number; remaining: string; amount: string }[] {
  const m = new Map<string, { n: number; rem: bigint; amt: bigint }>()
  for (const c of items) {
    const k = c.source.entity_type
    const e = m.get(k) ?? { n: 0, rem: 0n, amt: 0n }
    e.n += 1
    e.rem += toPaise(c.remaining)
    e.amt += toPaise(c.amount)
    m.set(k, e)
  }
  return [...m.entries()].map(([kind, e]) => ({
    kind,
    count: e.n,
    remaining: fromPaise(e.rem),
    amount: fromPaise(e.amt),
  }))
}
