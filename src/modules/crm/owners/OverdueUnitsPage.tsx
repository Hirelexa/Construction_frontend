import { useCallback, useState } from 'react'
import { Search } from 'lucide-react'
import { Button, Card, EmptyState, PageHeader } from '@shared/components'
import ExportButton from '@shared/export/ExportButton'
import { cn } from '@shared/utils/cn'
import { fmtDayYear, inr, towerLabel } from '@shared/utils/format'
import { walkPages } from '@shared/api/pagination'
import { listDues, money, type DuesKind, type DuesRow } from './api'
import { LoadError, Loading, OptionSelect } from './controls'
import { useDebounced, useLoad, useTowers } from './hooks'
import { bookingRef } from './labels'

const ROWS = 20

const TABS: { id: DuesKind; label: string }[] = [
  { id: 'overdue', label: 'Overdue units' },
  { id: 'due', label: 'Due units' },
]

/**
 * Overdue and due units: per unit with a live booking, the demand invoices not yet paid that are
 * past their due date (overdue) or still to come (due), what is outstanding and the oldest due date.
 */
export default function OverdueUnitsPage({ projectId }: { projectId: string }) {
  const towers = useTowers(projectId)
  const [kind, setKind] = useState<DuesKind>('overdue')
  const [search, setSearch] = useState('')
  const q = useDebounced(search)
  const [tower, setTower] = useState('')
  // A new search, tower or tab starts again at the first page.
  const filterKey = `${kind}|${q}|${tower}`
  const [paged, setPaged] = useState({ key: filterKey, page: 1 })
  const page = paged.key === filterKey ? paged.page : 1
  const setPage = (next: number) => setPaged({ key: filterKey, page: next })

  const dues = useLoad(
    useCallback(
      () => listDues(projectId, kind, q, tower, page, ROWS),
      [projectId, kind, q, tower, page],
    ),
  )
  const data = dues.state.status === 'ready' ? dues.state.data : null
  const pages = data ? Math.max(1, Math.ceil(data.total / ROWS)) : 1

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Owners"
        title="Overdue units"
        subtitle="View and manage unit-wise dues and overdues."
        actions={
          <ExportButton
            filename={kind === 'overdue' ? 'overdue-units' : 'due-units'}
            disabled={!data || data.total === 0}
            rows={async () =>
              (
                await walkPages((limit, offset) =>
                  listDues(projectId, kind, q, tower, offset / limit + 1, limit),
                )
              ).items
            }
            columns={[
              { header: 'Unit', value: (r) => r.unit_number },
              { header: 'Tower', value: (r) => towerLabel(r.tower) },
              { header: 'Floor', value: (r) => r.floor },
              { header: 'Owner', value: (r) => r.owner_name },
              { header: 'Booking ID', value: (r) => bookingRef(r.booking_number) },
              { header: 'Invoices', value: (r) => r.invoices },
              { header: 'Outstanding', value: (r) => money(r.outstanding) },
              {
                header: kind === 'overdue' ? 'Oldest due date' : 'Next due date',
                value: (r) => r.oldest_due,
              },
              ...(kind === 'overdue'
                ? [{ header: 'Days overdue', value: (r: DuesRow) => r.days_overdue }]
                : []),
            ]}
          />
        }
      />
      <div role="tablist" aria-label="Dues tabs" className="flex gap-4 border-b border-line">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={kind === t.id}
            onClick={() => setKind(t.id)}
            className={cn(
              '-mb-px border-b-2 px-1 pb-2 text-body font-medium',
              kind === t.id
                ? 'border-brand text-foreground-ink'
                : 'border-transparent text-foreground-muted',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative">
          <Search size={14} className="absolute top-[12px] left-3 text-foreground-muted" />
          <input
            aria-label="Search by unit number"
            placeholder="Search by unit no."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-[38px] w-[240px] rounded-control border border-line-input bg-surface pr-3 pl-8 text-input outline-none focus:border-brand"
          />
        </label>
        {towers.length > 0 && (
          <div className="w-[150px]">
            <OptionSelect
              label="Tower"
              className="rounded-full"
              value={tower}
              onChange={setTower}
              options={[
                { id: '', label: 'All towers' },
                ...towers.map((t) => ({ id: t.id, label: `Tower ${t.name}` })),
              ]}
            />
          </div>
        )}
      </div>

      {dues.state.status === 'loading' && <Loading>Loading units…</Loading>}
      {dues.state.status === 'error' && (
        <LoadError title="Could not load the units" message={dues.state.message} />
      )}
      {data && data.items.length === 0 && (
        <EmptyState
          title="No units available"
          description={
            kind === 'overdue'
              ? 'Units show here once a payment is past its due date.'
              : 'Units show here when a payment is coming due.'
          }
        />
      )}
      {data && data.items.length > 0 && (
        <Card padded={false}>
          <div className="thin-scroll overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-body">
              <thead>
                <tr className="text-label uppercase text-foreground-muted">
                  {[
                    'Unit',
                    'Owner',
                    'Booking ID',
                    'Invoices',
                    'Outstanding',
                    kind === 'overdue' ? 'Oldest due date' : 'Next due date',
                    ...(kind === 'overdue' ? ['Days overdue'] : []),
                  ].map((h) => (
                    <th key={h} className="border-b border-line px-3 py-3 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.items.map((r) => (
                  <tr key={r.booking_id} className="border-b border-line">
                    <td className="px-3 py-3 font-semibold">
                      {r.unit_number}
                      <span className="ml-2 text-caption font-normal text-foreground-muted">
                        {towerLabel(r.tower)}
                      </span>
                    </td>
                    <td className="px-3 py-3">{r.owner_name}</td>
                    <td className="px-3 py-3">{bookingRef(r.booking_number)}</td>
                    <td className="px-3 py-3">{r.invoices}</td>
                    <td className="px-3 py-3">{inr(money(r.outstanding) ?? 0)}</td>
                    <td className="px-3 py-3">{fmtDayYear(r.oldest_due)}</td>
                    {kind === 'overdue' && (
                      <td className="px-3 py-3 text-danger">{r.days_overdue} days</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between gap-3 px-3 py-3 text-caption text-foreground-muted">
            <span>
              Showing {(page - 1) * ROWS + 1} to {(page - 1) * ROWS + data.items.length} of{' '}
              {data.total} results
            </span>
            <span className="flex items-center gap-2">
              <Button disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </Button>
              <span>
                Page {page} of {pages}
              </span>
              <Button disabled={page >= pages} onClick={() => setPage(page + 1)}>
                Next
              </Button>
            </span>
          </div>
        </Card>
      )}
    </div>
  )
}
