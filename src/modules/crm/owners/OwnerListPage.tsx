import { useCallback, useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { Badge, Button, Card, EmptyState, PageHeader, useToast } from '@shared/components'
import { useCan } from '@shared/auth/useCan'
import { cn } from '@shared/utils/cn'
import { downloadBlob } from '@shared/utils/download'
import { fmtDayYear, inr, towerLabel } from '@shared/utils/format'
import {
  bookingStats,
  errorMessage,
  exportBookings,
  listBookings,
  money,
  PERM,
  type BookingFilters,
  type BookingRow,
  type ExportFormat,
} from './api'
import { ExportMenu, LoadError, Loading, OptionSelect } from './controls'
import { useDebounced, useKeyset, useLoad, useTowers } from './hooks'
import { BOOKING_STATUS_LABEL, BOOKING_STATUS_TONE, bookingRef } from './labels'

const PAGE_SIZE = 20

type TabId = 'all' | 'booked' | 'cancelled' | 'aos' | 'deed'
type PayFilter = 'all' | 'paid' | 'partial' | 'unpaid'

function paymentInfo(b: BookingRow) {
  const paid = money(b.amount_paid) ?? 0
  const total = money(b.agreement_value) ?? 0
  const pct = total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 0
  const state: 'paid' | 'partial' | 'unpaid' =
    paid <= 0 ? 'unpaid' : total > 0 && paid >= total ? 'paid' : 'partial'
  return { paid, total, pct, state }
}

const TABS: { id: TabId; label: string; filters: Partial<BookingFilters> }[] = [
  { id: 'all', label: 'All units', filters: {} },
  { id: 'booked', label: 'Booked units', filters: { status: ['booked', 'registered'] } },
  { id: 'cancelled', label: 'Cancelled units', filters: { status: ['cancelled'] } },
  { id: 'aos', label: 'AOS upload', filters: { document: ['agreement_signed'] } },
  { id: 'deed', label: 'Sale deed upload', filters: { document: ['sale_deed'] } },
]

const dash = (v: string | null | undefined) => (v ? v : '—')

/**
 * The Owner list: one row per unit with its owners, status, where the lead came from and how far
 * its sale got, with tabs for booked and cancelled units and for the units whose agreement of sale
 * or sale deed has been uploaded.
 */
export default function OwnerListPage({
  projectId,
  projectName,
}: {
  projectId: string
  projectName: string
}) {
  const toast = useToast()
  const extended = useCan(PERM.extended)
  const towers = useTowers(projectId)
  const [tab, setTab] = useState<TabId>('all')
  const [search, setSearch] = useState('')
  const q = useDebounced(search)
  const [tower, setTower] = useState('')
  const [payFilter, setPayFilter] = useState<PayFilter>('all')
  const [exporting, setExporting] = useState(false)

  const base = useMemo<BookingFilters>(
    () => ({ q, towerId: tower ? [tower] : undefined }),
    [q, tower],
  )
  const filters = useMemo<BookingFilters>(
    () => ({ ...base, ...TABS.find((t) => t.id === tab)?.filters }),
    [base, tab],
  )

  const list = useKeyset(
    useCallback(
      (cursor: string | null) => listBookings(projectId, filters, cursor, PAGE_SIZE),
      [projectId, filters],
    ),
  )
  const stats = useLoad(useCallback(() => bookingStats(projectId, base), [projectId, base]))
  const counts: Record<TabId, number | null> =
    stats.state.status === 'ready'
      ? {
          all: stats.state.data.total,
          booked:
            (stats.state.data.by_status.booked ?? 0) + (stats.state.data.by_status.registered ?? 0),
          cancelled: stats.state.data.by_status.cancelled ?? 0,
          aos: stats.state.data.by_document?.agreement_signed ?? 0,
          deed: stats.state.data.by_document?.sale_deed ?? 0,
        }
      : { all: null, booked: null, cancelled: null, aos: null, deed: null }

  const exportFile = async (format: ExportFormat) => {
    setExporting(true)
    try {
      downloadBlob(`owner-list.${format}`, await exportBookings(projectId, filters, format))
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setExporting(false)
    }
  }

  const rows = useMemo<BookingRow[]>(() => {
    const items = list.state.status === 'ready' ? list.state.data.items : []
    return payFilter === 'all' ? items : items.filter((b) => paymentInfo(b).state === payFilter)
  }, [list.state, payFilter])
  const next = list.state.status === 'ready' ? list.state.data.next_cursor : null

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Owners"
        title="Owner list"
        subtitle={`Booked and cancelled units with their owners in ${projectName}`}
        actions={<ExportMenu disabled={exporting} onExport={(format) => void exportFile(format)} />}
      />
      <div role="tablist" aria-label="Owner list tabs" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              'flex items-center gap-2 rounded-full border px-3 py-[6px] text-caption font-medium',
              tab === t.id
                ? 'border-brand bg-brand text-white'
                : 'border-line bg-surface text-foreground-body',
            )}
          >
            {t.label}
            <span className="rounded-full bg-white/25 px-2 text-[11px]">{counts[t.id] ?? '…'}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative">
          <Search size={14} className="absolute top-[12px] left-3 text-foreground-muted" />
          <input
            aria-label="Search owner list"
            placeholder="Search by unit, owner name or booking ID"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-[38px] w-[300px] rounded-control border border-line-input bg-surface pr-3 pl-8 text-input outline-none focus:border-brand"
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
        <div className="w-[165px]">
          <OptionSelect
            label="Payment"
            className="rounded-full"
            value={payFilter}
            onChange={(v) => setPayFilter(v as PayFilter)}
            options={[
              { id: 'all', label: 'All payments' },
              { id: 'paid', label: 'Paid (100%)' },
              { id: 'partial', label: 'Partial' },
              { id: 'unpaid', label: 'Not paid (0%)' },
            ]}
          />
        </div>
      </div>

      {list.state.status === 'loading' && <Loading>Loading the owner list…</Loading>}
      {list.state.status === 'error' && (
        <LoadError title="Could not load the owner list" message={list.state.message} />
      )}
      {list.state.status === 'ready' && rows.length === 0 && (
        <EmptyState
          title="No units here"
          description="Units show here once they are booked, or when a document of that type is uploaded."
        />
      )}
      {rows.length > 0 && (
        <Card padded={false}>
          <div className="thin-scroll overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-body">
              <thead>
                <tr className="text-label uppercase text-foreground-muted">
                  {[
                    'Flat no',
                    'Owners',
                    'Status',
                    ...(extended ? ['Source', 'Sub source', 'Stage'] : []),
                    'Booking ID',
                    'Booking date',
                    'TSC',
                    'Payment',
                  ].map((h) => (
                    <th key={h} className="border-b border-line px-3 py-3 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((b) => (
                  <tr key={b.id} className="border-b border-line">
                    <td className="px-3 py-3 font-semibold">
                      {b.unit.number}
                      <span className="ml-2 text-caption font-normal text-foreground-muted">
                        {towerLabel(b.unit.tower)}
                      </span>
                    </td>
                    <td className="px-3 py-3">{[b.buyer_name, ...b.co_owners].join(', ')}</td>
                    <td className="px-3 py-3">
                      <Badge tone={BOOKING_STATUS_TONE[b.status]}>
                        {BOOKING_STATUS_LABEL[b.status]}
                      </Badge>
                    </td>
                    {extended && (
                      <>
                        <td className="px-3 py-3">{dash(b.lead_source)}</td>
                        <td className="px-3 py-3">{dash(b.lead_sub_source)}</td>
                        <td className="px-3 py-3">{dash(b.stage)}</td>
                      </>
                    )}
                    <td className="px-3 py-3">{bookingRef(b.booking_number)}</td>
                    <td className="px-3 py-3">{fmtDayYear(b.booked_on)}</td>
                    <td className="px-3 py-3">
                      {money(b.agreement_value) === null ? '—' : inr(money(b.agreement_value) ?? 0)}
                    </td>
                    <td className="px-3 py-3">
                      {(() => {
                        const p = paymentInfo(b)
                        const tone =
                          p.state === 'paid'
                            ? 'success'
                            : p.state === 'partial'
                              ? 'warning'
                              : 'danger'
                        const label =
                          p.state === 'paid'
                            ? `Paid · ${p.pct}%`
                            : p.state === 'partial'
                              ? `Partial · ${p.pct}%`
                              : 'Not paid · 0%'
                        return (
                          <div className="flex flex-col items-start gap-0.5">
                            <Badge tone={tone}>{label}</Badge>
                            <span className="text-caption text-foreground-muted tabular-nums">
                              {inr(p.paid)} paid
                            </span>
                          </div>
                        )
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between gap-3 px-3 py-3 text-caption text-foreground-muted">
            <span>
              Showing {rows.length} {counts[tab] !== null && `of ${counts[tab]}`} results
            </span>
            {next && (
              <Button disabled={list.busy} onClick={() => void list.more()}>
                {list.busy ? 'Loading…' : 'Show more'}
              </Button>
            )}
          </div>
        </Card>
      )}
    </div>
  )
}
