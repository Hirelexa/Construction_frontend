import { describe, expect, it } from 'vitest'
import type { rc4, rc4_1, rc4_2 } from '@shared/api/planning'
import { ago, coverageCounts, recalculationState, sourceSpan } from './forecastFreshness'

const fc = (generated_at: string, coverage: rc4.Rc4Coverage[] = []): rc4.Rc4Forecast =>
  ({
    id: 'f',
    generated_at,
    coverage,
    complete: true,
    periods: [],
    scope_projects: [],
  }) as unknown as rc4.Rc4Forecast
const src = (source: string, last_changed_at: string | null): rc4_1.Rc41FinancialSource => ({
  source,
  label: source,
  status: 'complete',
  records: 1,
  last_changed_at,
  feeds: [],
  reason: null,
  dependency: null,
})

describe('forecast freshness', () => {
  it('is pending only when a source changed after the forecast, and names it', () => {
    const f = fc('2026-12-22T10:00:00Z')
    const s = recalculationState(
      f,
      [],
      [
        src('payments', '2026-12-22T11:00:00Z'),
        src('payroll', '2026-12-22T09:00:00Z'),
        src('refunds', null),
      ],
    )
    expect(s.kind).toBe('pending')
    expect(s.kind === 'pending' && s.changed.map((c) => c.source)).toEqual(['payments'])
    expect(recalculationState(f, [], [src('payroll', '2026-12-22T09:00:00Z')]).kind).toBe('current')
    expect(recalculationState(f, [], null).kind).toBe('current')
  })
  it('shows a run in progress, failed or stuck before anything else', () => {
    const f = fc('2026-12-22T10:00:00Z')
    const job = {
      id: 'j',
      state: 'queued',
      result_id: null,
      error: null,
      updated_at: '',
    } as rc4.Rc4Job
    expect(recalculationState(f, [{ phase: 'waiting', job, tries: 1 }], null).kind).toBe('running')
    expect(recalculationState(f, [{ phase: 'failed', message: 'boom' }], null)).toEqual({
      kind: 'failed',
      detail: 'boom',
    })
    expect(recalculationState(f, [{ phase: 'gave-up', job }], null).kind).toBe('queued')
  })
  it('reports the span the sources were read over, and counts them by status', () => {
    const cov: rc4.Rc4Coverage[] = [
      { source: 'a', status: 'complete', as_of: '2026-12-22T09:00:00Z', reason: null },
      { source: 'b', status: 'missing', as_of: null, reason: 'x' },
      { source: 'c', status: 'partial', as_of: '2026-12-22T11:00:00Z', reason: null },
    ]
    expect(sourceSpan(cov)).toEqual({ from: '2026-12-22T09:00:00Z', to: '2026-12-22T11:00:00Z' })
    expect(sourceSpan([])).toBeNull()
    expect(coverageCounts(cov)).toMatchObject({ complete: 1, missing: 1, partial: 1, stale: 0 })
  })
  it('says how long ago in words', () => {
    const n = Date.parse('2026-12-22T12:00:00Z')
    expect(ago(n - 20_000, n)).toBe('just now')
    expect(ago(n - 5 * 60_000, n)).toBe('5 minutes ago')
    expect(ago(n - 3 * 3_600_000, n)).toBe('3 hours ago')
    expect(ago(n - 4 * 86_400_000, n)).toBe('4 days ago')
  })
  it("uses the server's own freshness answer first: stale, refresh queued, running, failed, fresh", () => {
    const f = fc('2026-12-22T10:00:00Z')
    const fresh = (over: Partial<rc4_2.Rc41Freshness>): rc4_2.Rc41Freshness => ({
      forecast_id: 'f',
      generated_at: '2026-12-22T10:00:00Z',
      stale: false,
      stale_projects: [],
      reason: null,
      refresh: null,
      source_versions: {},
      ...over,
    })
    const job = (state: string, error: string | null = null) => ({
      id: 'j',
      state,
      attempts: 2,
      error,
    })
    expect(recalculationState(f, [], null, fresh({})).kind).toBe('current')
    const queued = recalculationState(
      f,
      [],
      null,
      fresh({ stale: true, reason: 'Expenses changed.', refresh: job('queued') }),
    )
    expect(queued.kind).toBe('pending')
    expect(queued.kind === 'pending' && queued.detail).toMatch(
      /Expenses changed\. A refresh is queued/,
    )
    // queued again after a failed attempt: the attempt's error is shown, not only "queued"
    const retrying = recalculationState(
      f,
      [],
      null,
      fresh({ stale: true, refresh: job('queued', 'column "settled_on" does not exist') }),
    )
    expect(retrying.kind === 'pending' && retrying.detail).toMatch(
      /A refresh is queued\. The last attempt \(2\) failed: column "settled_on" does not exist/,
    )
    expect(
      recalculationState(f, [], null, fresh({ stale: true, refresh: job('running') })).kind,
    ).toBe('running')
    expect(
      recalculationState(
        f,
        [],
        null,
        fresh({ stale: true, refresh: job('failed', 'worker down') }),
      ),
    ).toEqual({ kind: 'failed', detail: 'worker down' })
    // a source changed after the forecast, but the server says it is fresh: the server wins
    expect(
      recalculationState(f, [], [src('payments', '2026-12-22T11:00:00Z')], fresh({})).kind,
    ).toBe('current')
  })
})
