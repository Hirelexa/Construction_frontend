import { displayMoney, MISSING } from '@shared/planning'
import type { BadgeTone } from '@shared/components'
import type { Status } from './api'

/**
 * Exact decimal text for guidance only: the server owns every financial total. Values stay strings on the wire; these helpers
 * scale to integers (bigint) so nothing passes through a float.
 */
const DEC = /^-?\d+(\.\d+)?$/
export const isDecimal = (s: string): boolean => DEC.test(s.trim())

function scaled(s: string, places: number): bigint {
  const t = s.trim()
  const neg = t.startsWith('-')
  const [w, f = ''] = (neg ? t.slice(1) : t).split('.')
  const v = BigInt(w || '0') * 10n ** BigInt(places) + BigInt((f + '0'.repeat(places)).slice(0, places) || '0')
  return neg ? -v : v
}
function unscaled(v: bigint, places: number): string {
  const neg = v < 0n
  const a = neg ? -v : v
  const p = 10n ** BigInt(places)
  const frac = places ? `.${String(a % p).padStart(places, '0')}` : ''
  return `${neg ? '-' : ''}${a / p}${frac}`
}

/** Round half-up from `from` places to `to` places. */
function roundTo(v: bigint, from: number, to: number): bigint {
  if (from <= to) return v * 10n ** BigInt(to - from)
  const d = 10n ** BigInt(from - to)
  const neg = v < 0n
  const a = neg ? -v : v
  const r = (a + d / 2n) / d
  return neg ? -r : r
}

/** quantity (3 places) × rate (4 places), rounded half-up to money (2 places). An estimate, never the posted figure. */
export function lineEstimate(quantity: string, rate: string, discount = '0'): string | null {
  if (!isDecimal(quantity) || !isDecimal(rate) || !isDecimal(discount || '0')) return null
  const ext = roundTo(scaled(quantity, 3) * scaled(rate, 4), 7, 2)
  return unscaled(ext - scaled(discount || '0', 2), 2)
}
/** Sum of money strings, exactly. Null when any value is missing, so a partial total is never shown as complete. */
export function sumMoney(values: readonly (string | null | undefined)[]): string | null {
  let total = 0n
  for (const v of values) {
    if (v === null || v === undefined || !isDecimal(v)) return null
    total += scaled(v, 2)
  }
  return unscaled(total, 2)
}
export const subMoney = (a: string, b: string): string => unscaled(scaled(a, 2) - scaled(b, 2), 2)
export const compareDecimal = (a: string, b: string, places = 4): number => {
  const d = scaled(a, places) - scaled(b, places)
  return d < 0n ? -1 : d > 0n ? 1 : 0
}
export const isZero = (s: string): boolean => isDecimal(s) && scaled(s, 4) === 0n

/** INR with Indian grouping. Null/undefined is "—" (unknown), "0.00" is ₹0, a negative shows its sign. */
export const inr = (v: string | null | undefined): string => displayMoney(v ?? null)
/** A quantity as the server sent it (three places), trailing zeros trimmed; "—" when unknown. */
export function qty(v: string | null | undefined, unit?: string): string {
  if (v === null || v === undefined) return MISSING
  const t = v.includes('.') ? v.replace(/0+$/, '').replace(/\.$/, '') : v
  const [w, f] = t.split('.')
  const grouped = new Intl.NumberFormat('en-IN').format(BigInt(w.replace('-', '') || '0'))
  return `${w.startsWith('-') ? '−' : ''}${grouped}${f ? `.${f}` : ''}${unit ? ` ${unit}` : ''}`
}
/** A project-local date (YYYY-MM-DD) shown without passing through a timezone. */
export function localDate(d: string | null | undefined): string {
  if (!d) return MISSING
  const [y, m, day] = d.slice(0, 10).split('-').map(Number)
  if (!y || !m || !day) return d
  return `${String(day).padStart(2, '0')} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`
}
export const stamp = (t: string | null | undefined): string =>
  t ? new Date(t).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : MISSING
/** Today in the project's timezone (rc5GetContext.timezone), as YYYY-MM-DD. */
export function today(timezone?: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timezone || undefined }).format(new Date())
  } catch {
    return new Date().toISOString().slice(0, 10)
  }
}

export const STATUS_LABEL: Record<Status, string> = {
  draft: 'Draft',
  submitted: 'Submitted for review',
  returned: 'Returned for changes',
  rejected: 'Rejected',
  approved: 'Approved',
  active: 'Active',
  suspended: 'Suspended',
  issued: 'Issued',
  partial: 'Partly fulfilled',
  fulfilled: 'Fulfilled',
  expired: 'Expired',
  closed: 'Closed',
  held: 'On hold',
  posted: 'Posted',
  disputed: 'Disputed',
  scheduled: 'Scheduled',
  recorded: 'Recorded, pending bank',
  cleared: 'Cleared',
  cancelled: 'Cancelled',
  reversed: 'Reversed',
  superseded: 'Superseded',
}
export const STATUS_TONE: Record<Status, BadgeTone> = {
  draft: 'neutral',
  submitted: 'info',
  returned: 'warning',
  rejected: 'danger',
  approved: 'success',
  active: 'success',
  suspended: 'danger',
  issued: 'info',
  partial: 'warning',
  fulfilled: 'success',
  expired: 'neutral',
  closed: 'neutral',
  held: 'danger',
  posted: 'success',
  disputed: 'danger',
  scheduled: 'info',
  recorded: 'warning',
  cleared: 'success',
  cancelled: 'neutral',
  reversed: 'neutral',
  superseded: 'neutral',
}

export const ACTION_LABEL: Record<string, string> = {
  submit: 'Submit for review',
  return: 'Return for changes',
  reject: 'Reject',
  approve: 'Approve',
  cancel: 'Cancel',
  activate: 'Activate',
  suspend: 'Suspend',
  issue: 'Issue',
  close: 'Close',
  post: 'Post',
  reverse: 'Reverse',
  request_reversal: 'Request reversal',
  request_cancel: 'Request cancellation',
  withdraw: 'Withdraw',
  dispute: 'Dispute',
  resolve: 'Resolve dispute',
  schedule: 'Schedule',
  verify: 'Verify',
}
export const actionLabel = (a: string): string => ACTION_LABEL[a] ?? a.replace(/_/g, ' ')

export const KIND_LABEL: Record<string, string> = {
  policy: 'Procurement policy',
  vendor: 'Supplier',
  item: 'Item or service',
  store: 'Store',
  requisition: 'Purchase requisition',
  rfq: 'Request for quotation',
  quote: 'Supplier quotation',
  award: 'Award',
  order: 'Purchase order',
  receipt: 'Receipt',
  inspection: 'Quality inspection',
  return: 'Supplier return',
  stock: 'Stock document',
  invoice: 'Supplier invoice',
  adjustment: 'Credit or debit note',
  advance: 'Supplier advance',
  payment: 'Payment proposal',
  settlement: 'Settlement',
  beneficiary: 'Beneficiary',
}
