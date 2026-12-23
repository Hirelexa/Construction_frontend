import type { Period, rc4 } from '@shared/api/planning'
import { differenceText } from './forecastHistoryModel'

/**
 * The month-by-month comparison of two stored forecast snapshots. Every figure is read from the snapshot's own stored result
 * (the forecast the version names), never recomputed from today's data. A figure the snapshot did not store is shown as
 * unavailable with the reason, not as zero and not as an estimate.
 */
export type Kind = 'planning' | 'collections'
export type Money = (s: string) => bigint
export type Text = (p: bigint) => string

/** `12345.00` strings only; anything else (null, a different format) is not a figure. */
const AMOUNT = /^-?\d+\.\d{2}$/

type Row = Record<string, string | null | undefined>
export type Measure = {
  id: string
  label: string
  /** A flow adds up over the months; a balance is read at the start (opening) or the end (closing) of the range. */
  shape: 'flow' | 'opening' | 'closing'
  read: (period: Row) => string | null
}

const field =
  (k: string) =>
  (p: Row): string | null =>
    p[k] ?? null
/** The sum of stored amounts of one month (customer receipts are booking, agreement and construction-linked), in rupees and paise. */
const sumOf =
  (...ks: string[]) =>
  (p: Row): string | null => {
    const parts = ks.map((k) => p[k] ?? null)
    if (parts.some((x) => x !== null && !AMOUNT.test(x))) return null
    if (parts.every((x) => x === null)) return null
    const paise = parts.reduce<bigint>(
      (a, x) => a + (x === null ? 0n : BigInt(x.replace('.', ''))),
      0n,
    )
    const abs = paise < 0n ? -paise : paise
    return `${paise < 0n ? '-' : ''}${abs / 100n}.${(abs % 100n).toString().padStart(2, '0')}`
  }

/** Cash flow forecast (FP&A "Rolling cash flow"): what the stored months carry. */
export const PLANNING_MEASURES: readonly Measure[] = [
  { id: 'opening', label: 'Opening balance', shape: 'opening', read: field('opening') },
  { id: 'collected', label: 'Customer collections', shape: 'flow', read: field('collected') },
  { id: 'other_in', label: 'Other receipts', shape: 'flow', read: field('other_in') },
  { id: 'financing_in', label: 'Financing received', shape: 'flow', read: field('financing_in') },
  {
    id: 'operating_out',
    label: 'Operating expenditure',
    shape: 'flow',
    read: field('operating_out'),
  },
  {
    id: 'investing_out',
    label: 'Investing expenditure',
    shape: 'flow',
    read: field('investing_out'),
  },
  { id: 'principal', label: 'Loan repayments', shape: 'flow', read: field('principal') },
  { id: 'interest', label: 'Interest', shape: 'flow', read: field('interest') },
  { id: 'fees', label: 'Fees', shape: 'flow', read: field('fees') },
  { id: 'closing', label: 'Closing balance', shape: 'closing', read: field('closing') },
]
/** What the business asked to compare that the stored cash flow forecast does not break out. */
export const PLANNING_UNAVAILABLE: readonly { label: string; reason: string }[] = [
  {
    label: 'Marketing expenditure',
    reason:
      'The stored forecast keeps one operating outflow per month; it is not split by marketing.',
  },
  {
    label: 'Contractor expenditure',
    reason:
      'The stored forecast keeps one operating outflow per month; it is not split by contractor.',
  },
]

/** Collection forecast (sales plan): customer receipts by stage, with its own totals. */
export const COLLECTION_MEASURES: readonly Measure[] = [
  { id: 'opening', label: 'Opening balance', shape: 'opening', read: field('opening') },
  { id: 'booking', label: 'Booking receipts', shape: 'flow', read: field('booking') },
  { id: 'aos', label: 'Agreement receipts', shape: 'flow', read: field('aos') },
  { id: 'clp', label: 'Construction-linked receipts', shape: 'flow', read: field('clp') },
  {
    id: 'customer',
    label: 'Customer collections',
    shape: 'flow',
    read: sumOf('booking', 'aos', 'clp'),
  },
  { id: 'other_receipts', label: 'Other receipts', shape: 'flow', read: field('other_receipts') },
  { id: 'financing_in', label: 'Financing received', shape: 'flow', read: field('financing_in') },
  { id: 'total_out', label: 'Total outflows', shape: 'flow', read: field('total_out') },
  { id: 'closing', label: 'Closing balance', shape: 'closing', read: field('closing') },
]
export const COLLECTION_UNAVAILABLE: readonly { label: string; reason: string }[] = [
  {
    label: 'Operating, marketing and contractor expenditure, loan repayments and interest',
    reason: 'A collection forecast stores one total outflow per month; it has no split.',
  },
]

export const measuresOf = (k: Kind) => (k === 'planning' ? PLANNING_MEASURES : COLLECTION_MEASURES)
export const unavailableOf = (k: Kind) =>
  k === 'planning' ? PLANNING_UNAVAILABLE : COLLECTION_UNAVAILABLE

export type Periods = readonly (Rc4PeriodLike | Period)[]
type Rc4PeriodLike = rc4.Rc4Period
const asRow = (p: Rc4PeriodLike | Period): Row => p as unknown as Row

export const isAmount = (v: string | null | undefined): v is string => v != null && AMOUNT.test(v)

export type MonthRow = {
  month: string
  earlier: string | null
  later: string | null
  change: string
  /** Which side has no such month, when only one does. */
  missing: 'earlier' | 'later' | null
}

/** The change from the earlier to the later snapshot for one measure, month by month, aligned on the month start. */
export function monthRows(
  m: Measure,
  earlier: Periods,
  later: Periods,
  toPaise: Money,
  fromPaise: Text,
): MonthRow[] {
  const a = new Map(earlier.map((p) => [p.start, asRow(p)]))
  const b = new Map(later.map((p) => [p.start, asRow(p)]))
  const months = [...new Set([...a.keys(), ...b.keys()])].sort()
  return months.map((month) => {
    const l = a.get(month)
    const r = b.get(month)
    const lv = l ? m.read(l) : null
    const rv = r ? m.read(r) : null
    return {
      month,
      earlier: lv,
      later: rv,
      change: isAmount(lv) && isAmount(rv) ? differenceText(lv, rv, toPaise, fromPaise) : '—',
      missing: l && !r ? 'later' : !l && r ? 'earlier' : null,
    }
  })
}

/** One figure for a whole snapshot: a flow adds up, a balance is the first opening or the last closing. Null if any month lacks it. */
export function headline(
  m: Measure,
  periods: Periods,
  toPaise: Money,
  fromPaise: Text,
): string | null {
  const rows = [...periods]
    .sort((x, y) => x.start.localeCompare(y.start))
    .map((p) => m.read(asRow(p)))
  if (rows.length === 0) return null
  if (m.shape === 'opening') return isAmount(rows[0]) ? rows[0] : null
  if (m.shape === 'closing') return isAmount(rows[rows.length - 1]) ? rows[rows.length - 1] : null
  if (rows.some((x) => !isAmount(x))) return null
  return fromPaise(rows.reduce<bigint>((s, x) => s + toPaise(x as string), 0n))
}
