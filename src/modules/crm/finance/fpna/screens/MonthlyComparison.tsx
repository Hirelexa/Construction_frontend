import { useState } from 'react'
import { DataTable, FormField, Select } from '@shared/components'
import { forecasts, fpna, fromPaise, toPaise } from '@shared/api/planning'
import { ApiError } from '@shared/api/client'
import { QueryBoundary } from '@shared/planning'
import { useRc2Query } from '../fpnaQuery'
import { useFpna } from '../fpnaState'
import { differenceText } from '../forecastHistoryModel'
import {
  headline,
  isAmount,
  measuresOf,
  monthRows,
  unavailableOf,
  type Kind,
  type MonthRow,
  type Periods,
} from '../monthlyCompareModel'
import { Money } from '../ui'

const monthName = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })

const show = (v: string | null) =>
  isAmount(v) ? <Money value={v} /> : <span className="text-foreground-muted">Not stored</span>

/**
 * Month by month, the figures of two stored snapshots side by side with the change (amount and percentage). The figures are
 * read from each snapshot's own stored result, never from today's data; a month or figure a snapshot did not store is said to
 * be unavailable, and the percentage is shown only where the earlier figure is not zero.
 */
export default function MonthlyComparison({
  kind,
  earlier,
  later,
}: {
  kind: Kind
  earlier: string
  later: string
}) {
  const { projectId } = useFpna()
  const read = (id: string) =>
    kind === 'planning'
      ? fpna.forecasts.get(projectId, id).then((f) => f.periods as Periods)
      : forecasts.get(projectId, id).then((f) => f.periods as unknown as Periods)
  const a = useRc2Query(`fpna-months-${kind}:${projectId}:${earlier}`, () => read(earlier))
  const b = useRc2Query(`fpna-months-${kind}:${projectId}:${later}`, () => read(later))
  const measures = measuresOf(kind)
  const [measure, setMeasure] = useState('closing')
  const why = (q: typeof a) =>
    q.status === 'denied'
      ? 'it is not available to your role or no longer exists'
      : q.status === 'error' && q.error instanceof ApiError
        ? q.error.message
        : 'it could not be read'
  const stale = (q: typeof a) => q.status === 'error' || q.status === 'denied'
  return (
    <div className="flex flex-col gap-3" aria-label="Month by month">
      <h3 className="text-body font-medium">Month by month</h3>
      <p className="text-caption text-foreground-muted">
        Figures stored with each snapshot when it was calculated. Nothing is recalculated from
        current data, and a figure a snapshot did not keep is marked as not stored.
      </p>
      {stale(a) || stale(b) ? (
        <p role="status" className="rounded-control bg-pale px-3 py-2 text-body">
          {stale(a) && `The monthly figures of the earlier snapshot are unavailable: ${why(a)}. `}
          {stale(b) && `The monthly figures of the later snapshot are unavailable: ${why(b)}.`}
        </p>
      ) : (
        <QueryBoundary query={a} what="The earlier snapshot's months">
          {(pa) => (
            <QueryBoundary query={b} what="The later snapshot's months">
              {(pb) =>
                pa.length === 0 || pb.length === 0 ? (
                  <p role="status" className="rounded-control bg-pale px-3 py-2 text-body">
                    {pa.length === 0 && 'No monthly figures are stored for the earlier snapshot. '}
                    {pb.length === 0 && 'No monthly figures are stored for the later snapshot.'}
                  </p>
                ) : (
                  <>
                    <DataTable
                      embedded
                      rowKey={(m) => m.id}
                      rows={measures.map((m) => ({
                        id: m.id,
                        label: m.label,
                        shape: m.shape,
                        l: headline(m, pa, toPaise, fromPaise),
                        r: headline(m, pb, toPaise, fromPaise),
                      }))}
                      columns={[
                        {
                          id: 'm',
                          header: 'Figure',
                          render: (r) => (
                            <span>
                              {r.label}
                              <span className="ml-1 text-caption text-foreground-muted">
                                {r.shape === 'flow'
                                  ? '(total of the months)'
                                  : r.shape === 'opening'
                                    ? '(first month)'
                                    : '(last month)'}
                              </span>
                            </span>
                          ),
                        },
                        { id: 'l', header: 'Earlier snapshot', render: (r) => show(r.l) },
                        { id: 'r', header: 'Later snapshot', render: (r) => show(r.r) },
                        {
                          id: 'c',
                          header: 'Variance',
                          render: (r) =>
                            isAmount(r.l) && isAmount(r.r)
                              ? differenceText(r.l, r.r, toPaise, fromPaise)
                              : '—',
                        },
                      ]}
                    />
                    <ul className="text-caption text-foreground-muted">
                      {unavailableOf(kind).map((u) => (
                        <li key={u.label}>
                          <span className="font-medium text-foreground-body">{u.label}:</span> not
                          available. {u.reason}
                        </li>
                      ))}
                    </ul>
                    <div className="max-w-xs">
                      <FormField label="Show each month for">
                        <Select
                          aria-label="Figure to compare by month"
                          options={measures.map((m) => m.label)}
                          value={(measures.find((m) => m.id === measure) ?? measures[0]).label}
                          onChange={(e) =>
                            setMeasure(
                              measures.find((m) => m.label === e.target.value)?.id ?? measure,
                            )
                          }
                        />
                      </FormField>
                    </div>
                    <DataTable
                      embedded
                      rowKey={(r) => r.month}
                      rows={monthRows(
                        measures.find((m) => m.id === measure) ?? measures[0],
                        pa,
                        pb,
                        toPaise,
                        fromPaise,
                      )}
                      columns={[
                        { id: 'n', header: 'Month', render: (r: MonthRow) => monthName(r.month) },
                        {
                          id: 'l',
                          header: 'Earlier snapshot',
                          render: (r: MonthRow) =>
                            r.missing === 'earlier' ? (
                              <span className="text-foreground-muted">
                                Month not in this snapshot
                              </span>
                            ) : (
                              show(r.earlier)
                            ),
                        },
                        {
                          id: 'r',
                          header: 'Later snapshot',
                          render: (r: MonthRow) =>
                            r.missing === 'later' ? (
                              <span className="text-foreground-muted">
                                Month not in this snapshot
                              </span>
                            ) : (
                              show(r.later)
                            ),
                        },
                        { id: 'c', header: 'Variance', render: (r: MonthRow) => r.change },
                      ]}
                    />
                  </>
                )
              }
            </QueryBoundary>
          )}
        </QueryBoundary>
      )}
    </div>
  )
}
