import type { Entry, Stage } from '@shared/api/planning'
import { fromPaise, toPaise } from '@shared/api/planning'

export const RECEIPT_STAGES: readonly Stage[] = [
  'booking',
  'aos',
  'clp',
  'other_receipts',
  'financing_in',
]
export type MatrixCell = {
  amount: string
  actual: string
  expected: string
  unscheduled: string
  outside: string
  count: number
}
export type Matrix = { months: string[]; rows: Map<string, Map<Stage, MatrixCell>> }

const blank = (): MatrixCell => ({
  amount: '0.00',
  actual: '0.00',
  expected: '0.00',
  unscheduled: '0.00',
  outside: '0.00',
  count: 0,
})
const monthOf = (e: Entry): string | null => {
  const d = e.actual_on ?? e.expected_on ?? e.contract_due_on
  return d ? `${d.slice(0, 7)}-01` : null
}
/**
 * Month × stage matrix of expected receipts. Each obligation counts once (by obligation id, latest
 * source version wins), so an invoice, its letter and its milestone never add up three times.
 * Unscheduled and out-of-range entries are kept aside, never folded into a month.
 */
export function buildMatrix(entries: readonly Entry[]): Matrix {
  const latest = new Map<string, Entry>()
  for (const e of entries) {
    if (e.direction !== 'in') continue
    const key = `${e.obligation_id}:${e.stage}`
    const cur = latest.get(key)
    if (!cur || e.source_version >= cur.source_version) latest.set(key, e)
  }
  const rows = new Map<string, Map<Stage, MatrixCell>>()
  const bucket = (month: string, stage: Stage) => {
    if (!rows.has(month)) rows.set(month, new Map())
    const r = rows.get(month)!
    if (!r.has(stage)) r.set(stage, blank())
    return r.get(stage)!
  }
  const add = (a: string, b: string) => fromPaise(toPaise(a) + toPaise(b))
  for (const e of latest.values()) {
    const month =
      e.basis === 'unscheduled'
        ? 'unscheduled'
        : e.basis === 'outside_range'
          ? 'outside'
          : monthOf(e)
    if (!month) continue
    const c = bucket(month, e.stage)
    c.count += 1
    c.amount = add(c.amount, e.amount)
    if (e.basis === 'actual') c.actual = add(c.actual, e.amount)
    else if (e.basis === 'expected') c.expected = add(c.expected, e.remaining)
    else if (e.basis === 'unscheduled') c.unscheduled = add(c.unscheduled, e.remaining)
    else c.outside = add(c.outside, e.remaining)
  }
  const months = [...rows.keys()].filter((m) => /^\d{4}-/.test(m)).sort()
  return { months, rows }
}
