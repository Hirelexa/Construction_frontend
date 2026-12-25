import { Link } from 'react-router-dom'
import { newestForecasts } from '../newestForecasts'
import { Card } from '@shared/components'
import { fpna, fromPaise, toPaise, type rc4 } from '@shared/api/planning'
import { QueryBoundary } from '@shared/planning'
import { useRc2Query } from '../fpnaQuery'
import { useFpna } from '../fpnaState'
import { GroupedBars } from '../charts'
import { CoverageStrip, Money, Panel } from '../ui'
import { DeptLimitNote } from './planParts'
import { compactInr } from '../money'
import { route } from '../screens'
import { useState } from 'react'
import { Segmented } from '@shared/components'

type Kpi = {
  id: string
  label: string
  value: string | null
  to: string
  needs: string
  note?: string
}

/**
 * S01 CFO overview. Every figure is the server's, with the sources it rests on. A figure the server
 * cannot give is "—" with its reason, and incomplete totals are announced above the cards, never
 * hidden. A card opens the screen that holds its records only if you may open that screen.
 */
export default function Overview() {
  const { projectId, range, scope, today, can } = useFpna()
  const [compact, setCompact] = useState<'exact' | 'compact'>('exact')
  const q = useRc2Query(`fpna-overview:${projectId}:${scope}:${range.start}`, () =>
    fpna.overview(projectId, { start: range.start, end: range.end, scope, as_of: today }),
  )
  const latest = useRc2Query(`fpna-ov-forecast:${projectId}:${scope}`, () =>
    newestForecasts(projectId, { scope }, 1),
  )
  const fid = latest.data?.items[0]?.id ?? ''
  const fc = useRc2Query(
    `fpna-ov-fc:${projectId}:${fid}`,
    () => fpna.forecasts.get(projectId, fid),
    Boolean(fid),
  )
  return (
    <div className="flex flex-col gap-4">
      <DeptLimitNote />
      <div className="flex justify-end">
        <Segmented
          label="Amounts"
          options={[
            { id: 'exact', label: 'Exact ₹' },
            { id: 'compact', label: 'Lakh / crore' },
          ]}
          value={compact}
          onChange={setCompact}
        />
      </div>
      <QueryBoundary query={q} what="Overview" operations={['rc4GetOverview']}>
        {(o) => {
          const kpis: Kpi[] = [
            {
              id: 'approved',
              label: 'Approved budget',
              value: o.approved,
              to: route('budgets'),
              needs: 'fpna_budget:view',
            },
            {
              id: 'consumed',
              label: 'Consumed',
              value: o.consumed,
              to: route('utilization'),
              needs: 'fpna_budget:view',
            },
            {
              id: 'committed',
              label: 'Open commitments',
              value: o.committed,
              to: route('utilization'),
              needs: 'fpna_budget:view',
            },
            {
              id: 'collected',
              label: 'Collections',
              value: o.collected,
              to: route('inflows'),
              needs: 'fpna_cash:view',
            },
            {
              id: 'revenue',
              label: 'Recognized revenue',
              value: o.recognized_revenue,
              to: route('revenue'),
              needs: 'fpna_revenue:view',
              note: o.recognized_revenue === null ? 'No accounting source supplies it' : undefined,
            },
            {
              id: 'financing',
              label: 'Financing received',
              value: o.financing_received,
              to: route('facilities'),
              needs: 'fpna_debt:view',
              note: 'Loans are not revenue',
            },
            {
              id: 'out',
              label: 'Actual outflow',
              value: o.actual_out,
              to: route('outflows'),
              needs: 'fpna_cash:view',
            },
            {
              id: 'cash',
              label: 'Cleared bank balance',
              value: o.cleared_balance,
              to: route('matching'),
              needs: 'fpna_bank:view',
            },
          ]
          const incomplete =
            o.coverage.some((c) => c.status !== 'complete') || kpis.some((k) => k.value === null)
          return (
            <>
              <p className="text-caption text-foreground-muted">
                As of {o.as_of} · {scope === 'organization' ? 'whole organization' : 'this project'}{' '}
                · {o.currency}
              </p>
              {incomplete && (
                <p
                  role="alert"
                  className="rounded-control bg-warning-soft px-3 py-2 text-body font-medium"
                >
                  These totals are incomplete: at least one source is missing, stale or partial, or
                  a figure is unavailable.
                </p>
              )}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {kpis.map((k) => {
                  const body = (
                    <>
                      <span className="text-caption text-foreground-muted">{k.label}</span>
                      <span className="text-[20px] font-semibold tabular-nums leading-tight">
                        {compact === 'compact' ? (
                          <span title={k.value ?? undefined}>{compactInr(k.value)}</span>
                        ) : (
                          <Money value={k.value} />
                        )}
                      </span>
                      {k.note && (
                        <span className="text-caption text-foreground-muted">{k.note}</span>
                      )}
                    </>
                  )
                  const cls =
                    'flex min-w-0 flex-col gap-[2px] rounded-card border border-line bg-surface p-3'
                  return can(k.needs) ? (
                    <Link
                      key={k.id}
                      to={`${k.to}`}
                      aria-label={`${k.label}. Open the records`}
                      className={`${cls} hover:border-brand-light`}
                    >
                      {body}
                    </Link>
                  ) : (
                    <div
                      key={k.id}
                      className={cls}
                      title="Your role cannot open the records behind this"
                    >
                      {body}
                    </div>
                  )
                })}
              </div>
              <CoverageStrip coverage={o.coverage} />
            </>
          )
        }}
      </QueryBoundary>
      <Panel title="Cash movement over time">
        {fc.status === 'ready' ? (
          <MovementChart f={fc.data} />
        ) : (
          <p className="text-body text-foreground-muted">
            {fid
              ? 'The latest forecast is not available to you.'
              : 'No forecast has been calculated yet, so there is no movement to chart.'}
          </p>
        )}
      </Panel>
      <Card>
        <Link className="text-brand hover:underline" to={route('insights')}>
          See financial insights
        </Link>
      </Card>
    </div>
  )
}

function MovementChart({ f }: { f: rc4.Rc4Forecast }) {
  const sum = (p: rc4.Rc4Period, k: (keyof rc4.Rc4Period)[]) =>
    fromPaise(k.reduce((a, x) => a + toPaise(p[x] as string), 0n))
  return (
    <GroupedBars
      periods={f.periods.map((p) => p.start)}
      summary={`Inflows, outflows and closing cash by period, ${f.periods.length} periods`}
      series={[
        {
          name: 'Inflows',
          color: '#059669',
          values: f.periods.map((p) => sum(p, ['collected', 'other_in', 'financing_in'])),
        },
        {
          name: 'Outflows and debt service',
          color: '#dc2626',
          values: f.periods.map((p) =>
            sum(p, ['operating_out', 'investing_out', 'principal', 'interest', 'fees']),
          ),
        },
        { name: 'Closing cash', color: '#2563eb', values: f.periods.map((p) => p.closing) },
      ]}
    />
  )
}
