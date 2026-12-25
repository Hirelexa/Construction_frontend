import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Badge, type BadgeTone } from '@shared/components'
import { fpna, type rc4 } from '@shared/api/planning'
import { useFpna } from './fpnaState'
import { displayMoney } from '@shared/planning'
import { useRc2Query } from './fpnaQuery'
import { useNow } from './useNow'
import { ago, coverageCounts, recalculationState, sourceSpan } from './forecastFreshness'
import type { RunState } from './useForecastRun'

const fmt = (iso: string) => new Date(iso).toLocaleString('en-IN')

/**
 * How current this forecast is: when it was calculated, when its sources were read, whether any
 * source has changed since, and what a recalculation is doing. "Pending" is worked out from the
 * server's own timestamps (a source changed after the forecast was calculated).
 */
export function Freshness({
  forecast,
  runs = [],
  onNewer,
  original,
}: {
  forecast: rc4.Rc4Forecast
  original?: { id: string; at: string }
  runs?: readonly RunState[]
  /** Called while a recalculation is pending or running, so the screen can look for the newer forecast. */
  onNewer?: () => void
}) {
  const { projectId, can, today } = useFpna()
  const now = useNow()
  const sources = useRc2Query(
    `fpna-fresh-sources:${projectId}`,
    () => fpna.setup.sources(projectId),
    can('fpna_setup:view'),
  )
  const fresh = useRc2Query(
    `fpna-fresh-state:${projectId}:${forecast.id}`,
    () => fpna.setup.freshness(projectId, forecast.id),
    can('fpna_forecast:view'),
  )
  const list = sources.status === 'ready' ? sources.data.items : null
  const server = fresh.status === 'ready' ? fresh.data : null
  const state = recalculationState(forecast, runs, list, server)
  // While the server says a recalculation is waiting or running, look again every few seconds: the
  // server does the work (it is event-driven); this only learns that it finished.
  const waiting = state.kind === 'pending' || state.kind === 'running'
  const reloadFresh = fresh.reload
  useEffect(() => {
    // Always ask the server whether this forecast is still current (a change can arrive at any time, from
    // anyone); once it says a recalculation is waiting or running, also look for the newer forecast.
    const t = setInterval(() => {
      if (document.visibilityState === 'hidden') return
      reloadFresh()
      if (waiting) onNewer?.()
    }, 15_000)
    return () => clearInterval(t)
  }, [waiting, reloadFresh, onNewer])
  const span = sourceSpan(forecast.coverage)
  const counts = coverageCounts(forecast.coverage)
  const t = Date.parse(forecast.generated_at)
  const tone: Record<typeof state.kind, BadgeTone> = {
    running: 'info',
    failed: 'danger',
    queued: 'warning',
    pending: 'warning',
    completed: 'success',
    current: 'success',
  }
  const text: Record<typeof state.kind, string> = {
    running: 'Recalculation in progress',
    failed: 'Recalculation failed',
    queued: 'Recalculation waiting for a worker',
    pending: 'Recalculation pending',
    completed: 'Recalculation completed',
    current: 'Up to date with its sources',
  }
  return (
    <section
      aria-label="Forecast freshness"
      className="rounded-card border border-line bg-surface px-3 py-2 text-caption"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span>
          <span className="font-medium">Calculated</span> {fmt(forecast.generated_at)} (
          {ago(t, now)})
        </span>
        <span>
          <span className="font-medium">Forecast</span>{' '}
          <span data-testid="forecast-ref" className="tabular-nums" title={forecast.id}>
            {forecast.id.slice(0, 8)}
          </span>{' '}
          <Link
            className="text-brand hover:underline"
            to={`?forecast=${forecast.id}`}
            aria-label={`Open exactly forecast ${forecast.id.slice(0, 8)}`}
          >
            open exactly this one
          </Link>
        </span>
        <span>
          <Badge tone={forecast.data.as_of < today ? 'warning' : 'neutral'}>
            {forecast.data.as_of < today
              ? `Historical: figures as of ${forecast.data.as_of}`
              : `Rolling: as of ${forecast.data.as_of}`}
          </Badge>
        </span>
        <span>
          <span className="font-medium">Sources read</span>{' '}
          {span
            ? span.from === span.to
              ? fmt(span.from)
              : `${fmt(span.from)} to ${fmt(span.to)}`
            : 'time not reported'}
        </span>
        <Badge tone={tone[state.kind]}>{text[state.kind]}</Badge>
      </div>
      {original && original.id !== forecast.id && (
        <p className="mt-1" role="status">
          <Badge tone="info">Refreshed automatically</Badge> This is a later snapshot, made by the
          server after a source changed. Your own calculation (made {fmt(original.at)}) is kept
          unchanged:{' '}
          <Link className="text-brand hover:underline" to={`?forecast=${original.id}`}>
            open your original calculation
          </Link>
          .
        </p>
      )}
      <p className="mt-1" aria-label="What this forecast covers">
        <span className="font-medium">Covers</span>{' '}
        {forecast.data.scope === 'organization' ? 'the organization' : 'this project'}
        {forecast.data.scenario_id
          ? ', with a scenario applied'
          : ', baseline (no scenario)'} · {forecast.data.start} to{' '}
        {forecast.periods.at(-1)?.end ?? forecast.data.start} by {forecast.data.grain} · as of{' '}
        {forecast.data.as_of} ·{' '}
        {forecast.data.include_financing ? 'new financing included' : 'new financing not included'}{' '}
        · reserve {displayMoney(forecast.data.reserve)}
      </p>
      {'detail' in state && state.detail && <p className="mt-1">{state.detail}</p>}
      {state.kind === 'pending' && state.changed.length > 0 && (
        <p className="mt-1">
          Changed after this forecast was calculated:{' '}
          {state.changed.map((c) => `${c.label} (${fmt(c.at)})`).join('; ')}. The server
          recalculates on its own; this page shows the new forecast when it is ready.
        </p>
      )}
      {(counts.missing > 0 ||
        counts.stale > 0 ||
        counts.partial > 0 ||
        counts.unavailable > 0 ||
        !forecast.complete) && (
        <p className="mt-1">
          {!forecast.complete && <span className="font-medium">Incomplete projection. </span>}
          Sources: {counts.complete} complete
          {counts.partial > 0 && `, ${counts.partial} partial`}
          {counts.stale > 0 && `, ${counts.stale} stale`}
          {counts.missing > 0 && `, ${counts.missing} missing`}
          {counts.unavailable > 0 && `, ${counts.unavailable} unavailable`}.
          {forecast.coverage.some((c) => c.status === 'missing') &&
            ` Missing: ${forecast.coverage
              .filter((c) => c.status === 'missing')
              .map((c) => c.source.replaceAll('_', ' '))
              .join(', ')}.`}
        </p>
      )}
      <p className="mt-1 text-foreground-muted">
        The server refreshes this forecast automatically when a source changes (queued, then
        succeeded or failed); no manual run is needed. Each refresh adds a new snapshot and earlier
        ones are never changed. This page checks every 15 seconds and shows a newer forecast as soon
        as one exists.
        {can('fpna_forecast:run') && ' You can still run one yourself.'}
      </p>
    </section>
  )
}
