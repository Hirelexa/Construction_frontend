import { useSearchParams } from 'react-router-dom'
import { Card, EmptyState, FormField, PageHeader, Select } from '@shared/components'
import { PAGE_SIZE } from '@shared/api/pagination'
import { collectPages, forecasts, type Entry } from '@shared/api/planning'
import {
  ProjectBoundary,
  QueryBoundary,
  displayMoney,
  monthLabel,
  useLatestForecast,
  useRc2Query,
  useSpcfProject,
} from '@shared/planning'
import { RECEIPT_STAGES, buildMatrix } from './collectionMatrix'

const LABEL: Record<string, string> = {
  booking: 'Booking',
  aos: 'AOS',
  clp: 'CLP',
  other_receipts: 'Other',
  financing_in: 'Financing',
}

/** Collection matrix: expected receipts by month and stage, from the same obligations as the forecast. */
export default function CollectionsPage() {
  const project = useSpcfProject()
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Collection matrix"
        subtitle="Expected receipts by month and stage. Each obligation counts once, however many documents refer to it."
      />
      <ProjectBoundary project={project}>{(id) => <Body projectId={id} />}</ProjectBoundary>
    </div>
  )
}

function Body({ projectId }: { projectId: string }) {
  const [search, setSearch] = useSearchParams()
  // The calculation named in the address, else the server's latest one.
  const latest = useLatestForecast(projectId)
  const forecastId = search.get('forecast') || latest.id
  const stage = search.get('stage') ?? ''
  const q = useRc2Query(
    `collections:${projectId}:${forecastId}:${stage}`,
    () =>
      collectPages<Entry>(
        (cursor) =>
          forecasts.collections(projectId, {
            forecast_id: forecastId,
            stage,
            cursor,
            limit: PAGE_SIZE,
          }),
        2000,
      ),
    Boolean(forecastId),
  )
  if (!forecastId && (latest.query.status === 'loading' || latest.query.status === 'idle'))
    return <p className="text-caption text-foreground-muted">Looking for the latest forecast…</p>
  if (!forecastId)
    return (
      <EmptyState
        title="Open a forecast first"
        description="Calculate a forecast on the Rolling forecast tab; its collections open here."
      />
    )
  return (
    <>
      <FormField label="Stage">
        <Select
          options={RECEIPT_STAGES as unknown as string[]}
          placeholder="All stages"
          value={stage}
          onChange={(e) => {
            const n = new URLSearchParams(search)
            if (e.target.value) n.set('stage', e.target.value)
            else n.delete('stage')
            setSearch(n, { replace: true })
          }}
        />
      </FormField>
      <QueryBoundary
        query={q}
        what="Collections"
        operations={['collections']}
        isEmpty={(d) => d.length === 0}
        emptyTitle="No expected collections"
      >
        {(entries) => {
          const m = buildMatrix(entries)
          const cur = entries[0]?.currency ?? 'INR'
          const extra = (k: 'unscheduled' | 'outside') =>
            RECEIPT_STAGES.reduce((n, s) => n + (m.rows.get(k)?.get(s)?.count ?? 0), 0)
          return (
            <Card padded={false}>
              <div className="thin-scroll overflow-x-auto">
                <table className="w-full text-input tabular-nums">
                  <caption className="sr-only">Expected receipts by month and stage</caption>
                  <thead>
                    <tr className="text-label text-foreground-body">
                      <th scope="col" className="sticky left-0 bg-canvas px-3 py-2 text-left">
                        Month
                      </th>
                      {RECEIPT_STAGES.map((s) => (
                        <th key={s} scope="col" className="px-2 text-right">
                          {LABEL[s]}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {m.months.map((mo) => (
                      <tr key={mo} className="border-t border-line">
                        <th
                          scope="row"
                          className="sticky left-0 bg-surface px-3 py-2 text-left font-medium"
                        >
                          {monthLabel(mo)}
                        </th>
                        {RECEIPT_STAGES.map((s) => {
                          const c = m.rows.get(mo)?.get(s)
                          return (
                            <td
                              key={s}
                              className="px-2 text-right"
                              title={
                                c
                                  ? `Actual ${displayMoney(c.actual, cur)} · expected ${displayMoney(c.expected, cur)}`
                                  : 'No obligation'
                              }
                            >
                              {c ? displayMoney(c.amount, cur) : '—'}
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {(extra('unscheduled') > 0 || extra('outside') > 0) && (
                <p className="border-t border-line px-4 py-3 text-caption text-foreground-muted">
                  {extra('unscheduled')} unscheduled and {extra('outside')} out-of-horizon
                  obligation(s) are not in any month above.
                </p>
              )}
            </Card>
          )
        }}
      </QueryBoundary>
    </>
  )
}
