import { useState } from 'react'
import { Badge, Card, DataTable, StatTile } from '@shared/components'
import { fpna, type rc4 } from '@shared/api/planning'
import { QueryBoundary, displayMoney } from '@shared/planning'
import { useFpna } from './fpnaState'
import { Freshness } from './Freshness'
import type { RunState } from './useForecastRun'
import { GroupedBars } from './charts'
import { usePagedList } from './usePagedList'
import { CoverageStrip, LoadMore, Money, Panel } from './ui'

/**
 * One forecast result. Opening of each period equals the previous closing; closing = opening + all
 * inflows − all outflows and debt service; available = closing − restricted; gap = the reserve
 * shortfall. An unknown figure is "—" (never ₹0), a missing opening or material source makes the
 * result incomplete with no definitive balance, and a negative keeps its sign.
 */
export function ForecastView({
  forecast,
  runs,
  onNewer,
  original,
}: {
  forecast: rc4.Rc4Forecast
  runs?: readonly RunState[]
  onNewer?: () => void
  /** The calculation this person asked for, when what is shown is a later automatic snapshot of it. */
  original?: { id: string; at: string }
}) {
  const periods = forecast.periods
  return (
    <div className="flex flex-col gap-4">
      <Freshness forecast={forecast} runs={runs} onNewer={onNewer} original={original} />
      {!forecast.complete && (
        <p role="alert" className="rounded-control bg-warning-soft px-3 py-2 text-body font-medium">
          Incomplete: a source or the opening balance is missing, so closing balances are not
          definitive. Known subtotals are partial; unknown figures show “—”, not zero.
        </p>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatTile
          label="First shortage"
          value={forecast.first_breach ?? (forecast.complete ? 'None projected' : 'Unknown')}
        />
        <StatTile
          label="Peak funding gap"
          value={forecast.peak_gap === null ? '—' : displayMoney(forecast.peak_gap)}
        />
        <StatTile
          label="Not yet dated"
          value={displayMoney(forecast.unscheduled)}
          note="Unscheduled, outside every period"
        />
        <StatTile label="Beyond the horizon" value={displayMoney(forecast.out_of_horizon)} />
        <StatTile
          label="Generated"
          value={new Date(forecast.generated_at).toLocaleDateString('en-IN')}
          note={`as of ${forecast.data.as_of} · ${forecast.data.months} months by ${forecast.data.grain}`}
        />
      </div>
      <CoverageStrip coverage={forecast.coverage} />
      <Card>
        <GroupedBars
          periods={periods.map((p) => p.start)}
          summary={`Closing and available cash by period, ${periods.length} periods`}
          series={[
            { name: 'Closing', color: '#2563eb', values: periods.map((p) => p.closing) },
            { name: 'Available', color: '#059669', values: periods.map((p) => p.available) },
            { name: 'Gap to reserve', color: '#dc2626', values: periods.map((p) => p.gap) },
          ]}
        />
      </Card>
      <Card padded={false}>
        <div
          className="thin-scroll overflow-x-auto"
          role="region"
          aria-label="Forecast by period"
          tabIndex={0}
        >
          <table className="w-full min-w-[1100px] text-body tabular-nums">
            <caption className="sr-only">Cash forecast by period</caption>
            <thead className="text-caption text-foreground-muted">
              <tr>
                {[
                  'Period',
                  'Opening',
                  'Collected',
                  'Other in',
                  'Financing in',
                  'Operating out',
                  'Investing out',
                  'Principal',
                  'Interest',
                  'Fees',
                  'Closing',
                  'Restricted',
                  'Available',
                  'Gap',
                ].map((h, i) => (
                  <th
                    key={h}
                    scope="col"
                    className={`px-2 py-2 ${i === 0 ? 'sticky left-0 z-10 bg-surface text-left' : 'text-right'}`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {periods.map((p) => (
                <tr key={p.start} className="border-t border-line">
                  <th
                    scope="row"
                    className="sticky left-0 z-10 whitespace-nowrap bg-surface px-2 py-2 text-left font-medium"
                  >
                    {p.start}
                  </th>
                  {(
                    [
                      p.opening,
                      p.collected,
                      p.other_in,
                      p.financing_in,
                      p.operating_out,
                      p.investing_out,
                      p.principal,
                      p.interest,
                      p.fees,
                      p.closing,
                      p.restricted,
                      p.available,
                      p.gap,
                    ] as (string | null)[]
                  ).map((v, i) => (
                    <td key={i} className="px-2 py-2 text-right">
                      <Money value={v} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Entries forecast={forecast} />
    </div>
  )
}

function Entries({ forecast }: { forecast: rc4.Rc4Forecast }) {
  const { projectId } = useFpna()
  const [period, setPeriod] = useState<rc4.Rc4Period | null>(null)
  return (
    <Panel title="What is in a period">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Period">
        {forecast.periods.map((p) => (
          <button
            key={p.start}
            type="button"
            aria-pressed={period?.start === p.start}
            onClick={() => setPeriod(p)}
            className={`rounded-full border px-3 py-1 text-caption ${period?.start === p.start ? 'border-brand bg-pale text-brand' : 'border-line'}`}
          >
            {p.start}
          </button>
        ))}
      </div>
      {period &&
        (['in', 'out'] as const).map((dir) => (
          <EntryList
            key={dir}
            projectId={projectId}
            forecastId={forecast.id}
            period={period}
            direction={dir}
          />
        ))}
    </Panel>
  )
}

function EntryList({
  projectId,
  forecastId,
  period,
  direction,
}: {
  projectId: string
  forecastId: string
  period: rc4.Rc4Period
  direction: 'in' | 'out'
}) {
  const list = usePagedList(
    `fpna-entries:${projectId}:${forecastId}:${period.start}:${direction}`,
    (cursor) =>
      fpna.forecasts.entries(projectId, forecastId, {
        start: period.start,
        end: period.end,
        direction,
        limit: 50,
        cursor,
      }),
  )
  return (
    <div className="mt-3">
      <h3 className="text-label font-medium">
        {direction === 'in' ? 'Expected inflows' : 'Expected outflows and debt service'}
      </h3>
      <QueryBoundary
        query={list.query}
        what="Entries"
        operations={['rc4ListEntries']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="Nothing in this period"
      >
        {() => (
          <>
            <DataTable
              embedded
              rowKey={(c) => c.id}
              rows={list.items}
              columns={[
                {
                  id: 's',
                  header: 'Source',
                  render: (c) => `${c.source.module.replaceAll('_', ' ')} · ${c.source.reference}`,
                },
                { id: 'g', header: 'Stage', render: (c) => <Badge>{c.stage}</Badge> },
                { id: 'a', header: 'Remaining', render: (c) => <Money value={c.remaining} /> },
                { id: 'f', header: 'Expected', render: (c) => c.forecast_on ?? '—' },
              ]}
            />
            <LoadMore list={list} />
          </>
        )}
      </QueryBoundary>
    </div>
  )
}
