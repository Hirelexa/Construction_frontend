import { Badge, type BadgeTone } from '@shared/components'
import { fpna, type rc4 } from '@shared/api/planning'
import { useFpna } from './fpnaState'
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
}: {
  forecast: rc4.Rc4Forecast
  runs?: readonly RunState[]
}) {
  const { projectId, can } = useFpna()
  const now = useNow()
  const sources = useRc2Query(
    `fpna-fresh-sources:${projectId}`,
    () => fpna.setup.sources(projectId),
    can('fpna_setup:view'),
  )
  const list = sources.status === 'ready' ? sources.data.items : null
  const state = recalculationState(forecast, runs, list)
  const span = sourceSpan(forecast.coverage)
  const counts = coverageCounts(forecast.coverage)
  const t = Date.parse(forecast.generated_at)
  const tone: Record<typeof state.kind, BadgeTone> = {
    running: 'info',
    failed: 'danger',
    queued: 'warning',
    pending: 'warning',
    current: 'success',
  }
  const text: Record<typeof state.kind, string> = {
    running: 'Recalculation in progress',
    failed: 'Recalculation failed',
    queued: 'Recalculation waiting for a worker',
    pending: 'Recalculation pending',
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
          <span className="font-medium">Sources read</span>{' '}
          {span
            ? span.from === span.to
              ? fmt(span.from)
              : `${fmt(span.from)} to ${fmt(span.to)}`
            : 'time not reported'}
        </span>
        <Badge tone={tone[state.kind]}>{text[state.kind]}</Badge>
      </div>
      {'detail' in state && <p className="mt-1">{state.detail}</p>}
      {state.kind === 'pending' && (
        <p className="mt-1">
          Changed after this forecast was calculated:{' '}
          {state.changed.map((c) => `${c.label} (${fmt(c.at)})`).join('; ')}. Run the forecast again
          to include the changes.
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
        The contract does not say whether a forecast was started by a person or by the server. A
        newer one, whoever started it, is shown as soon as this page reads again (when you return to
        the tab or save a change here).
      </p>
    </section>
  )
}
