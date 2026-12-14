import { useCallback, useMemo, useState } from 'react'
import { Columns3, FileText, Lock, Plus, Search, SlidersHorizontal } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import {
  Button,
  Card,
  Checkbox,
  EmptyState,
  PageHeader,
  Popover,
  useToast,
} from '@shared/components'
import { useCan } from '@shared/auth/useCan'
import { cn } from '@shared/utils/cn'
import { downloadBlob } from '@shared/utils/download'
import {
  bookingStats,
  DEFAULT_SORT,
  errorMessage,
  exportBookings,
  listBookings,
  PERM,
  type BookingFilters,
  type BookingRow,
  type BookingStatus,
  type ExportFormat,
  type KycStatus,
  type LoanStatus,
} from './api'
import BookingDrawer from './BookingDrawer'
import { BOOKING_COLUMNS } from './columns'
import ContractTemplateModal from './ContractTemplateModal'
import NewBookingModal from './NewBookingModal'
import { ExportMenu, LoadError, Loading, OptionSelect, type Option } from './controls'
import { useDebounced, useKeyset, useLoad, useTowers, type Tower } from './hooks'
import { BOOKING_STATUS_LABEL, KYC_LABEL, KYC_STATUSES, LOAN_LABEL, LOAN_STATUSES } from './labels'
import { towerLabel } from '@shared/utils/format'

const PAGE_SIZE = 50
const ALL = ''

const STATUS_OPTIONS: Option[] = [
  { id: ALL, label: 'All statuses' },
  ...(['booked', 'registered', 'cancelled'] as const).map((s) => ({
    id: s,
    label: BOOKING_STATUS_LABEL[s],
  })),
]
const KYC_OPTIONS: Option[] = [
  { id: ALL, label: 'Any KYC' },
  ...KYC_STATUSES.map((s) => ({ id: s, label: KYC_LABEL[s] })),
]
const LOAN_OPTIONS: Option[] = [
  { id: ALL, label: 'Any loan status' },
  ...LOAN_STATUSES.map((s) => ({ id: s, label: LOAN_LABEL[s] })),
]
const BASE_SORTS: Option[] = [
  { id: DEFAULT_SORT, label: 'Newest booking first' },
  { id: 'booked_on', label: 'Oldest booking first' },
  { id: '-agreement_value', label: 'Highest value first' },
  { id: 'unit', label: 'Unit number' },
  { id: 'buyer', label: 'Buyer name' },
]
/** Sorting by these reads extended data, so the server refuses them without the permission. */
const EXTENDED_SORT_OPTIONS: Option[] = [
  { id: '-agreement_date', label: 'Latest agreement first' },
  { id: 'possession_date', label: 'Earliest possession first' },
  { id: 'loan_status', label: 'Loan status' },
  { id: 'registration_no', label: 'Registration number' },
]

type Props = { projectId: string; projectName: string }

/** Floors seen on booking rows, added to `known`. Returns `known` itself when nothing is new. */
function withFloors(known: number[], rows: readonly BookingRow[]): number[] {
  const fresh = rows
    .map((b) => b.unit.floor)
    .filter((f, i, all) => !known.includes(f) && all.indexOf(f) === i)
  return fresh.length ? [...known, ...fresh].sort((a, b) => a - b) : known
}

type Crm = { id: string; name: string }

/** CRM executives seen on booking rows (extended data), added to `known`. */
function withCrm(known: Crm[], rows: readonly BookingRow[]): Crm[] {
  const fresh = rows
    .flatMap((b) =>
      b.relationship_manager_id && b.relationship_manager
        ? [{ id: b.relationship_manager_id, name: b.relationship_manager }]
        : [],
    )
    .filter(
      (c, i, all) => !known.some((k) => k.id === c.id) && all.findIndex((x) => x.id === c.id) === i,
    )
  return fresh.length ? [...known, ...fresh].sort((a, b) => a.name.localeCompare(b.name)) : known
}

/** Towers seen on booking rows, added to `known`. Returns `known` itself when nothing is new. */
function withTowers(known: Tower[], rows: readonly BookingRow[]): Tower[] {
  const fresh = rows
    .map((b) => ({ id: b.unit.tower_id, name: b.unit.tower }))
    .filter(
      (t, i, all) => !known.some((k) => k.id === t.id) && all.findIndex((x) => x.id === t.id) === i,
    )
  return fresh.length ? [...known, ...fresh].sort((a, b) => a.name.localeCompare(b.name)) : known
}

export default function BookingsPage({ projectId, projectName }: Props) {
  const toast = useToast()
  const extended = useCan(PERM.extended)
  const canTemplates = useCan(PERM.templates)
  const mayBook = useCan(PERM.book)
  const mayEdit = useCan(PERM.bookAlt)
  const canBook = mayBook || mayEdit
  const [adding, setAdding] = useState(false)
  // The project's towers come from Inventory; without that permission, the towers seen on the
  // bookings themselves are offered instead (only towers that have bookings, which is what matters).
  const inventoryTowers = useTowers(projectId)
  const [seenTowers, setSeenTowers] = useState<Tower[]>([])
  const towers = inventoryTowers.length ? inventoryTowers : seenTowers
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const q = useDebounced(search)
  const [status, setStatus] = useState(ALL)
  const [tower, setTower] = useState(ALL)
  const [floor, setFloor] = useState(ALL)
  const [seenFloors, setSeenFloors] = useState<number[]>([])
  const [crm, setCrm] = useState(ALL)
  const [seenCrm, setSeenCrm] = useState<Crm[]>([])
  const [kyc, setKyc] = useState(ALL)
  const [loan, setLoan] = useState(ALL)
  const [sort, setSort] = useState(DEFAULT_SORT)
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const [template, setTemplate] = useState(false)
  const [exporting, setExporting] = useState(false)
  const openId = params.get('booking') ?? undefined

  const filters = useMemo<BookingFilters>(
    () => ({
      q,
      status: status ? [status as BookingStatus] : undefined,
      towerId: tower ? [tower] : undefined,
      floor: floor ? [Number(floor)] : undefined,
      kyc: kyc ? [kyc as KycStatus] : undefined,
      // Never send an extended filter or sort without the permission: the server would refuse it.
      loan: extended && loan ? [loan as LoanStatus] : undefined,
      crm: extended && crm ? [crm] : undefined,
      sort: extended || BASE_SORTS.some((s) => s.id === sort) ? sort : DEFAULT_SORT,
    }),
    [q, status, tower, floor, kyc, loan, crm, sort, extended],
  )
  const filtered = Boolean(
    q.trim() || status || tower || floor || kyc || filters.loan || filters.crm,
  )

  const list = useKeyset(
    useCallback(
      async (cursor: string | null) => {
        const page = await listBookings(projectId, filters, cursor, PAGE_SIZE)
        setSeenTowers((known) => withTowers(known, page.items))
        setSeenFloors((known) => withFloors(known, page.items))
        setSeenCrm((known) => withCrm(known, page.items))
        return page
      },
      [projectId, filters],
    ),
  )
  const stats = useLoad(useCallback(() => bookingStats(projectId, filters), [projectId, filters]))

  const available = BOOKING_COLUMNS.filter((c) => c.group === 'base' || extended)
  const columns = available.filter((c) => !hidden.has(c.id))
  const baseCount = columns.filter((c) => c.group === 'base').length
  const extCount = columns.length - baseCount

  const open = (id: string) => setParams({ booking: id }, { replace: true })
  const close = () => setParams({}, { replace: true })
  const refresh = () => {
    list.reload()
    stats.reload()
  }

  const exportFile = async (format: ExportFormat) => {
    setExporting(true)
    try {
      downloadBlob(`owner-bookings.${format}`, await exportBookings(projectId, filters, format))
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setExporting(false)
    }
  }

  const s = stats.state.status === 'ready' ? stats.state.data : null
  const loans = s?.by_loan_status
    ? (s.by_loan_status.sanctioned ?? 0) + (s.by_loan_status.disbursed ?? 0)
    : null

  const [pendingFilters, setPendingFilters] = useState({
    tower: ALL,
    floor: ALL,
    status: ALL,
    kyc: ALL,
    crm: ALL,
    loan: ALL,
  })
  const activeFilterCount = [tower, floor, status, kyc, crm, loan].filter((v) => v !== ALL).length

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Owners"
        title="Bookings"
        subtitle={`Every unit booking in ${projectName} with its buyers, KYC, agreement and loan details.`}
        actions={
          <>
            {canTemplates && (
              <Button onClick={() => setTemplate(true)}>
                <FileText size={13} className="mr-2" /> Contract template
              </Button>
            )}
            <Popover
              align="right"
              className="w-[240px]"
              trigger={({ toggle }) => (
                <Button onClick={toggle}>
                  <Columns3 size={13} className="mr-2" /> Columns
                </Button>
              )}
            >
              {() => (
                <div className="max-h-[320px] overflow-y-auto p-1">
                  {available.map((c) => (
                    <div key={c.id} className="py-1">
                      <Checkbox
                        checked={!hidden.has(c.id)}
                        disabled={c.id === 'booking'}
                        onChange={() =>
                          setHidden((h) => {
                            const n = new Set(h)
                            if (!n.delete(c.id)) n.add(c.id)
                            return n
                          })
                        }
                        label={c.label}
                      />
                    </div>
                  ))}
                </div>
              )}
            </Popover>
            <ExportMenu disabled={exporting} onExport={(format) => void exportFile(format)} />
            {/* The booking itself is made by the Sales API; the server checks the permission again. */}
            <Button
              variant="primary"
              disabled={!canBook}
              title={canBook ? undefined : 'You need permission to book units'}
              onClick={() => setAdding(true)}
            >
              <Plus size={13} className="mr-2" /> Add booking
            </Button>
          </>
        }
      />

      {s && (
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-body text-foreground-muted">
          <span>
            <strong className="text-foreground-ink">{s.total}</strong> bookings
          </span>
          <span>
            <strong className="text-foreground-ink">{s.by_status.booked ?? 0}</strong> booked
          </span>
          <span>
            <strong className="text-foreground-ink">{s.by_status.registered ?? 0}</strong>{' '}
            registered
          </span>
          {(s.by_status.cancelled ?? 0) > 0 && (
            <span>
              <strong className="text-foreground-ink">{s.by_status.cancelled}</strong> cancelled
            </span>
          )}
          {loans !== null && (
            <span>
              <strong className="text-foreground-ink">{loans}</strong> home loans sanctioned
            </span>
          )}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <label className="relative">
          <Search size={14} className="absolute top-[12px] left-3 text-foreground-muted" />
          <input
            aria-label="Search bookings"
            placeholder="Booking no., buyer or unit"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-[38px] w-[260px] rounded-control border border-line-input bg-surface pr-3 pl-8 text-input outline-none focus:border-brand"
          />
        </label>
        <Popover
          className="w-[440px] max-w-[calc(100vw-2rem)]"
          trigger={({ toggle }) => (
            <Button
              onClick={() => {
                setPendingFilters({ tower, floor, status, kyc, crm, loan })
                toggle()
              }}
            >
              <SlidersHorizontal size={14} className="mr-2" />
              Filters
              {activeFilterCount > 0 && (
                <span className="ml-2 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-brand px-1.5 text-[11px] font-semibold text-white">
                  {activeFilterCount}
                </span>
              )}
            </Button>
          )}
        >
          {(close) => (
            <div className="flex flex-col gap-3 p-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {towers.length > 0 && (
                  <div className="flex flex-col gap-1">
                    <span className="text-label text-foreground-muted">Tower</span>
                    <OptionSelect
                      label="Tower"
                      value={pendingFilters.tower}
                      onChange={(v) => setPendingFilters((f) => ({ ...f, tower: v }))}
                      options={[
                        { id: ALL, label: 'All towers' },
                        ...towers.map((t) => ({ id: t.id, label: towerLabel(t.name) })),
                      ]}
                    />
                  </div>
                )}
                {seenFloors.length > 0 && (
                  <div className="flex flex-col gap-1">
                    <span className="text-label text-foreground-muted">Floor</span>
                    <OptionSelect
                      label="Floor"
                      value={pendingFilters.floor}
                      onChange={(v) => setPendingFilters((f) => ({ ...f, floor: v }))}
                      options={[
                        { id: ALL, label: 'All floors' },
                        ...seenFloors.map((n) => ({ id: String(n), label: `Floor ${n}` })),
                      ]}
                    />
                  </div>
                )}
                <div className="flex flex-col gap-1">
                  <span className="text-label text-foreground-muted">Status</span>
                  <OptionSelect
                    label="Status"
                    value={pendingFilters.status}
                    onChange={(v) => setPendingFilters((f) => ({ ...f, status: v }))}
                    options={STATUS_OPTIONS}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-label text-foreground-muted">KYC</span>
                  <OptionSelect
                    label="KYC"
                    value={pendingFilters.kyc}
                    onChange={(v) => setPendingFilters((f) => ({ ...f, kyc: v }))}
                    options={KYC_OPTIONS}
                  />
                </div>
                {extended && seenCrm.length > 0 && (
                  <div className="flex flex-col gap-1">
                    <span className="text-label text-foreground-muted">CRM executive</span>
                    <OptionSelect
                      label="CRM executive"
                      value={pendingFilters.crm}
                      onChange={(v) => setPendingFilters((f) => ({ ...f, crm: v }))}
                      options={[
                        { id: ALL, label: 'All CRM executives' },
                        ...seenCrm.map((c) => ({ id: c.id, label: c.name })),
                      ]}
                    />
                  </div>
                )}
                {extended && (
                  <div className="flex flex-col gap-1">
                    <span className="text-label text-foreground-muted">Loan status</span>
                    <OptionSelect
                      label="Loan status"
                      value={pendingFilters.loan}
                      onChange={(v) => setPendingFilters((f) => ({ ...f, loan: v }))}
                      options={LOAN_OPTIONS}
                    />
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between border-t border-line pt-2.5">
                <Button
                  size="sm"
                  onClick={() => {
                    const reset = {
                      tower: ALL,
                      floor: ALL,
                      status: ALL,
                      kyc: ALL,
                      crm: ALL,
                      loan: ALL,
                    }
                    setPendingFilters(reset)
                    setTower(ALL)
                    setFloor(ALL)
                    setStatus(ALL)
                    setKyc(ALL)
                    setCrm(ALL)
                    setLoan(ALL)
                    close()
                  }}
                >
                  Clear all
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    setTower(pendingFilters.tower)
                    setFloor(pendingFilters.floor)
                    setStatus(pendingFilters.status)
                    setKyc(pendingFilters.kyc)
                    setCrm(pendingFilters.crm)
                    setLoan(pendingFilters.loan)
                    close()
                  }}
                >
                  Apply
                </Button>
              </div>
            </div>
          )}
        </Popover>
        <div className="ml-auto w-[220px]">
          <OptionSelect
            label="Sort by"
            className="rounded-full"
            value={filters.sort ?? DEFAULT_SORT}
            onChange={setSort}
            options={extended ? [...BASE_SORTS, ...EXTENDED_SORT_OPTIONS] : BASE_SORTS}
          />
        </div>
      </div>

      {list.state.status === 'loading' && <Loading>Loading bookings…</Loading>}
      {list.state.status === 'error' && (
        <LoadError title="Could not load the bookings" message={list.state.message} />
      )}
      {list.state.status === 'ready' && list.state.data.items.length === 0 && !filtered && (
        <EmptyState
          title={`No bookings in ${projectName} yet`}
          description="Bookings made in Sales appear here with their buyers and agreement details."
        />
      )}
      {list.state.status === 'ready' && (list.state.data.items.length > 0 || filtered) && (
        <Card padded={false} className="overflow-hidden">
          <div className="thin-scroll overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-body">
              <thead>
                <tr className="text-label uppercase text-foreground-muted">
                  <th colSpan={baseCount} className="border-b border-line px-4 py-2 font-medium">
                    Booking
                  </th>
                  {extCount > 0 && (
                    <th
                      colSpan={extCount}
                      className="border-b border-line bg-success-soft px-4 py-2 text-left font-medium text-success"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Lock size={12} /> Extended fields · restricted access
                      </span>
                    </th>
                  )}
                </tr>
                <tr className="text-label uppercase text-foreground-muted">
                  {columns.map((c) => (
                    <th
                      key={c.id}
                      className={cn(
                        'whitespace-nowrap border-b border-line px-4 py-2 font-medium',
                        c.align === 'right' && 'text-right',
                        c.group === 'extended' && 'bg-success-soft/40',
                      )}
                    >
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list.state.data.items.map((b) => (
                  <tr
                    key={b.id}
                    onClick={() => open(b.id)}
                    className={cn(
                      'cursor-pointer border-b border-line hover:bg-hover',
                      b.id === openId && 'bg-pale',
                    )}
                  >
                    {columns.map((c) => (
                      <td
                        key={c.id}
                        className={cn(
                          'whitespace-nowrap px-4 py-3',
                          c.align === 'right' && 'text-right',
                          c.group === 'extended' && 'bg-success-soft/20',
                        )}
                      >
                        {c.render(b)}
                      </td>
                    ))}
                  </tr>
                ))}
                {list.state.data.items.length === 0 && (
                  <tr>
                    <td
                      colSpan={columns.length}
                      className="px-4 py-8 text-center text-foreground-muted"
                    >
                      No bookings match
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-body text-foreground-muted">
            <span>
              Showing {list.state.data.items.length}
              {s ? ` of ${s.total}` : ''} bookings
            </span>
            {list.state.data.next_cursor && (
              <Button
                disabled={list.busy}
                onClick={() => void list.more().catch((error) => toast(errorMessage(error)))}
              >
                {list.busy ? 'Loading…' : 'Load more'}
              </Button>
            )}
          </div>
        </Card>
      )}

      {openId && (
        <BookingDrawer
          key={openId}
          projectId={projectId}
          bookingId={openId}
          onClose={close}
          onChanged={refresh}
        />
      )}
      {canBook && (
        <NewBookingModal
          open={adding}
          onClose={() => setAdding(false)}
          projectId={projectId}
          onCreated={(id) => {
            refresh()
            open(id)
          }}
        />
      )}
      {canTemplates && (
        <ContractTemplateModal
          open={template}
          onClose={() => setTemplate(false)}
          projectId={projectId}
        />
      )}
    </div>
  )
}
