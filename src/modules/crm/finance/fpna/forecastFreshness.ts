import type { rc4, rc4_1, rc4_2 } from '@shared/api/planning'
import type { RunState } from './useForecastRun'

/**
 * What can honestly be said about how current a forecast is, from fields the server supplies: when
 * it was calculated, when each source was read, and when each source last changed. Nothing is
 * guessed: a source with no change time is not reported as changed.
 */
export type Recalculation =
  | { kind: 'running'; detail: string }
  | { kind: 'failed'; detail: string }
  | { kind: 'queued'; detail: string }
  | { kind: 'pending'; changed: { source: string; label: string; at: string }[]; detail?: string }
  | { kind: 'completed'; detail: string }
  | { kind: 'current'; detail?: string }

export function recalculationState(
  forecast: rc4.Rc4Forecast,
  runs: readonly RunState[],
  sources: readonly rc4_1.Rc41FinancialSource[] | null,
  freshness: rc4_2.Rc41Freshness | null = null,
): Recalculation {
  for (const r of runs) {
    if (r.phase === 'starting') return { kind: 'running', detail: 'The request is being sent.' }
    if (r.phase === 'waiting') return { kind: 'running', detail: `Job ${r.job.state}.` }
  }
  const failed = runs.find((r) => r.phase === 'failed')
  if (failed && failed.phase === 'failed') return { kind: 'failed', detail: failed.message }
  const stuck = runs.find((r) => r.phase === 'gave-up')
  if (stuck && stuck.phase === 'gave-up')
    return { kind: 'queued', detail: `Still ${stuck.job.state}: a worker has to pick it up.` }
  // The server's own answer comes first: it knows every source the forecast read, and the job that is refreshing it.
  if (freshness) {
    const job = freshness.refresh
    if (job && (job.state === 'running' || job.state === 'started'))
      return { kind: 'running', detail: `The server is recalculating (attempt ${job.attempts}).` }
    if (job && job.state === 'failed')
      return {
        kind: 'failed',
        detail: job.error ?? 'The server could not recalculate this forecast.',
      }
    if (freshness.stale) {
      const queued = job && (job.state === 'queued' || job.state === 'pending')
      return {
        kind: 'pending',
        changed: [],
        // A job that is queued again after a failed attempt carries that attempt's error: show it, so a refresh that keeps
        // failing is not mistaken for one that is only waiting.
        detail: `${freshness.reason ?? 'A source changed after this forecast was calculated.'}${queued ? ' A refresh is queued.' : ''}${
          queued && job.error ? ` The last attempt (${job.attempts}) failed: ${job.error}` : ''
        }`,
      }
    }
    // Fresh: say what the server's automatic refresh last did, so a person knows no manual run is needed.
    if (job && job.state === 'succeeded')
      return { kind: 'current', detail: 'The last automatic refresh succeeded.' }
    if (job && (job.state === 'queued' || job.state === 'pending'))
      return { kind: 'current', detail: 'An automatic refresh is queued.' }
    return { kind: 'current' }
  }
  const t = Date.parse(forecast.generated_at)
  const changed = (sources ?? [])
    .filter((s) => s.last_changed_at !== null && Date.parse(s.last_changed_at) > t)
    .map((s) => ({ source: s.source, label: s.label, at: s.last_changed_at as string }))
  return changed.length > 0 ? { kind: 'pending', changed } : { kind: 'current' }
}

/** The span of times the sources were read, from the coverage the forecast carries. */
export function sourceSpan(
  coverage: readonly rc4.Rc4Coverage[],
): { from: string; to: string } | null {
  const times = coverage
    .map((c) => c.as_of)
    .filter((x): x is string => x !== null)
    .sort()
  return times.length ? { from: times[0], to: times[times.length - 1] } : null
}

export type CoverageCounts = Record<rc4.Rc4Coverage['status'], number>
export const coverageCounts = (coverage: readonly rc4.Rc4Coverage[]): CoverageCounts => {
  const c: CoverageCounts = { complete: 0, partial: 0, missing: 0, stale: 0, unavailable: 0 }
  for (const x of coverage) c[x.status] += 1
  return c
}

/** "5 minutes ago", "2 hours ago", "3 days ago" from a time and now (both in ms). */
export function ago(then: number, now: number): string {
  const s = Math.max(0, Math.round((now - then) / 1000))
  if (s < 60) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m} minute${m === 1 ? '' : 's'} ago`
  const h = Math.round(m / 60)
  if (h < 48) return `${h} hour${h === 1 ? '' : 's'} ago`
  return `${Math.round(h / 24)} days ago`
}
