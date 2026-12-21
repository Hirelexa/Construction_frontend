import { Link } from 'react-router-dom'
import { Card } from '@shared/components'
import { forecasts, type Forecast, type Funding } from '@shared/api/planning'
import { displayMoney, useCanAny, useRc2Query } from '@shared/planning'
import { firstBreach, peakGap } from './forecastView'
import { sourceLink } from './explainLinks'

function SourceRef({ type, id }: { type: string; id: string }) {
  const s = sourceLink(type, id)
  const allowed = useCanAny(s.needs)
  return s.to && allowed ? (
    <Link className="text-brand hover:underline" to={s.to}>
      {s.label}
    </Link>
  ) : (
    <span className="text-foreground-muted">{s.label}</span>
  )
}

/**
 * "Why this number": explanations calculated from the forecast's own periods and entries, each
 * with a link to its source. There is no generated advice here; when the server cannot say why,
 * the panel says what is missing instead.
 */
export default function ExplainPanel({
  projectId,
  forecast,
  funding,
}: {
  projectId: string
  forecast: Forecast
  funding?: Funding
}) {
  const breach = firstBreach(forecast.periods)
  const peak = peakGap(forecast.periods)
  const focus = breach ?? peak?.period ?? null
  const out = useRc2Query(
    `explain-out:${forecast.id}:${focus?.start}`,
    () =>
      forecasts.entries(projectId, forecast.id, {
        period: focus!.start,
        direction: 'out',
        limit: 5,
      }),
    Boolean(focus),
  )
  const inn = useRc2Query(
    `explain-in:${forecast.id}:${focus?.start}`,
    () =>
      forecasts.entries(projectId, forecast.id, {
        period: focus!.start,
        direction: 'in',
        limit: 5,
      }),
    Boolean(focus),
  )
  const stale = forecast.source_status.filter((s) => s.status !== 'current')
  const issues = [...forecast.exceptions, ...(funding?.issues ?? [])]
  return (
    <Card>
      <h3 className="text-subheading">Why these numbers</h3>
      <p className="mt-1 text-caption text-foreground-muted">
        Worked out from this forecast's own entries. Nothing here is a prediction beyond what the
        entries show, and no recommendation is generated.
      </p>
      <ul className="mt-3 flex flex-col gap-3 text-body">
        {focus ? (
          <li>
            <strong>
              {breach
                ? 'Cash first falls short in the period from '
                : 'The widest gap is in the period from '}
              {focus.start}.
            </strong>{' '}
            Closing {displayMoney(focus.closing)}, restricted {displayMoney(focus.restricted)},
            available {displayMoney(focus.available)}, reserve {displayMoney(focus.reserve)}, gap{' '}
            {displayMoney(focus.gap)}.
            {(out.data?.items.length ?? 0) > 0 && (
              <ExplainList title="Largest outflows that period" items={out.data!.items} />
            )}
            {(inn.data?.items.length ?? 0) > 0 && (
              <ExplainList title="Expected inflows that period" items={inn.data!.items} />
            )}
          </li>
        ) : forecast.periods.some((p) => p.available === null) ? (
          <li>
            Whether cash falls short cannot be said: some periods have unknown figures, and unknown
            is never treated as zero.
          </li>
        ) : (
          <li>No shortage is projected in this range with the current sources.</li>
        )}
        {stale.length > 0 && (
          <li>
            <strong>Some inputs are not current:</strong>{' '}
            {stale
              .map(
                (s) =>
                  `${s.source.replaceAll('_', ' ')} (${s.status}${s.reason ? `: ${s.reason}` : ''})`,
              )
              .join('; ')}
            . Outflows or inflows from these sources may be incomplete.
          </li>
        )}
        {issues.slice(0, 5).map((i, n) => (
          <li key={`${i.code}-${n}`} className="text-foreground-body">
            {i.message}
          </li>
        ))}
      </ul>
    </Card>
  )
}

function ExplainList({
  title,
  items,
}: {
  title: string
  items: {
    id: string
    amount: string
    currency: string
    explanation: string
    source_type: string
    source_id: string
  }[]
}) {
  return (
    <div className="mt-2">
      <p className="text-caption text-foreground-muted">{title}</p>
      <ul className="mt-1 flex flex-col gap-1">
        {items.map((e) => (
          <li key={e.id} className="text-body">
            {displayMoney(e.amount, e.currency)} · {e.explanation} ·{' '}
            <SourceRef type={e.source_type} id={e.source_id} />
          </li>
        ))}
      </ul>
    </div>
  )
}
