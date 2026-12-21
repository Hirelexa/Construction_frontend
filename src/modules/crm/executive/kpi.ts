import { toPaise, fromPaise } from '@shared/api/planning'

/** Percent with one decimal as text ("84.2"), exact integer maths; null when there is no target. */
export function achievement(actual: string, target: string): string | null {
  const t = toPaise(target)
  if (t <= 0n) return null
  const tenths = (toPaise(actual) * 1000n) / t
  return `${tenths / 10n}.${tenths % 10n}`
}

/** Share of bookings cancelled, as one-decimal percent text; null when there are no bookings. */
export function cancellationRate(cancelled: number, total: number): string | null {
  if (total <= 0) return null
  const tenths = Math.round((cancelled * 1000) / total)
  return `${Math.floor(tenths / 10)}.${tenths % 10}`
}

export type MilestoneLike = {
  id: string
  name: string
  status: 'yet_to_start' | 'in_progress' | 'completed'
  baseline_date: string | null
  revised_forecast_date: string | null
  actual_approved_date: string | null
}
const dueOf = (m: MilestoneLike) => m.revised_forecast_date ?? m.baseline_date
export const addDays = (iso: string, days: number): string => {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/**
 * Planned progress is the share of milestones whose baseline date has passed; actual is the share
 * completed. Delayed: not completed and past its forecast date, or forecast later than baseline.
 * Upcoming: not completed, forecast within the next `days`.
 */
export function constructionView(items: readonly MilestoneLike[], today: string, days = 30) {
  const total = items.length
  const planned = items.filter((m) => m.baseline_date !== null && m.baseline_date <= today).length
  const done = items.filter((m) => m.status === 'completed').length
  const open = items.filter((m) => m.status !== 'completed')
  const delayed = open.filter((m) => {
    const due = dueOf(m)
    return (
      (due !== null && due < today) ||
      (m.revised_forecast_date !== null &&
        m.baseline_date !== null &&
        m.revised_forecast_date > m.baseline_date)
    )
  })
  const horizon = addDays(today, days)
  const upcoming = open.filter((m) => {
    const due = dueOf(m)
    return due !== null && due >= today && due <= horizon && !delayed.includes(m)
  })
  const pct = (n: number) => (total ? Math.round((n * 100) / total) : null)
  return { total, plannedPct: pct(planned), actualPct: pct(done), delayed, upcoming }
}

/** Sum of entries whose expected date is later than the contract date (money delayed). */
export function delayedMoney(
  entries: readonly {
    remaining: string
    contract_due_on: string | null
    expected_on: string | null
  }[],
): { amount: string; count: number } {
  const hit = entries.filter(
    (e) => e.contract_due_on && e.expected_on && e.expected_on > e.contract_due_on,
  )
  return {
    amount: fromPaise(hit.reduce((n, e) => n + toPaise(e.remaining), 0n)),
    count: hit.length,
  }
}
