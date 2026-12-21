import type { Forecast, Period } from '@shared/api/planning'
import { toPaise } from '@shared/api/planning'

/** Distinguishes a missing value, zero and a negative (cash below zero) for display and styling. */
export type Cell =
  | { kind: 'missing' }
  | { kind: 'zero' }
  | { kind: 'negative'; value: string }
  | { kind: 'value'; value: string }
export function cellOf(v: string | null | undefined): Cell {
  if (v === null || v === undefined) return { kind: 'missing' }
  const p = toPaise(v)
  return p === 0n
    ? { kind: 'zero' }
    : p < 0n
      ? { kind: 'negative', value: v }
      : { kind: 'value', value: v }
}

/** First period whose available cash is below zero or whose gap is above zero (null when unknown). */
export function firstBreach(periods: readonly Period[]): Period | null {
  return (
    periods.find(
      (p) =>
        (p.gap !== null && toPaise(p.gap) > 0n) ||
        (p.available !== null && toPaise(p.available) < 0n),
    ) ?? null
  )
}
export function peakGap(periods: readonly Period[]): { period: Period; gap: string } | null {
  let best: { period: Period; gap: string } | null = null
  for (const p of periods)
    if (p.gap !== null && (best === null || toPaise(p.gap) > toPaise(best.gap)))
      best = { period: p, gap: p.gap }
  return best && toPaise(best.gap) > 0n ? best : null
}
export const hasMissing = (periods: readonly Period[]): boolean =>
  periods.some((p) => p.total_in === null || p.total_out === null || p.closing === null)

/** Everything the "assumptions and freshness" panel shows, derived from the response only. */
export function freshness(f: Forecast) {
  const bad = f.source_status.filter((s) => s.status !== 'current')
  return { allCurrent: bad.length === 0, bad, computedAt: f.computed_at, asOf: f.as_of }
}

/** URL filters kept in the address bar: nothing sensitive, only choices. */
export type ForecastFilters = {
  scenario: string
  grain: string
  from: string
  to: string
  forecast: string
  plan: string
}
export const FILTER_KEYS = ['scenario', 'grain', 'from', 'to', 'forecast', 'plan'] as const
export function readFilters(search: URLSearchParams): ForecastFilters {
  return {
    scenario: search.get('scenario') ?? '',
    grain: search.get('grain') ?? 'month',
    from: search.get('from') ?? '',
    to: search.get('to') ?? '',
    forecast: search.get('forecast') ?? '',
    plan: search.get('plan') ?? '',
  }
}
export function writeFilters(
  search: URLSearchParams,
  patch: Partial<ForecastFilters>,
): URLSearchParams {
  const next = new URLSearchParams(search)
  for (const [k, v] of Object.entries(patch)) {
    if (v) next.set(k, v)
    else next.delete(k)
  }
  return next
}
