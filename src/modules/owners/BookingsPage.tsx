import { useMemo, useState } from 'react'
import { Building2, Columns3, Download, FileText, Lock, Plus, Search, Wallet } from 'lucide-react'
import {
  Button,
  Card,
  Checkbox,
  PageHeader,
  Pagination,
  Popover,
  Segmented,
  Select,
  StatTile,
} from '@shared/components'
import { useDataset } from '@shared/data/store'
import { bookingViews, type BookingView } from '@shared/data/selectors'
import {
  canSeeExtendedFields,
  ROLE_LABEL,
  setRole,
  useRole,
  type Role,
} from '@shared/permissions/role'
import { cn } from '@shared/utils/cn'
import { downloadCsv } from '@shared/utils/download'
import { inrShort, pct } from '@shared/utils/format'
import { useHeaderLine } from '@shared/layout/useHeaderLine'
import AddBookingDrawer from './AddBookingDrawer'
import BookingDrawer from './BookingDrawer'
import { BOOKING_COLUMNS } from './columns'
import ContractTemplateModal from './ContractTemplateModal'

const STATUSES = ['All statuses', 'Booked', 'Agreement signed', 'Registered']
const TOWERS = ['All towers', 'Tower A', 'Tower B', 'Tower C']

export default function BookingsPage() {
  const d = useDataset()
  const headerLine = useHeaderLine('Owners')
  const role = useRole()
  const extended = canSeeExtendedFields(role)
  const views = useMemo(() => bookingViews(d), [d])
  const [q, setQ] = useState('')
  const [tower, setTower] = useState(TOWERS[0])
  const [status, setStatus] = useState(STATUSES[0])
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState(20)
  const [openId, setOpenId] = useState<string>()
  const [adding, setAdding] = useState(false)
  const [template, setTemplate] = useState(false)

  const columns = BOOKING_COLUMNS.filter(
    (c) => !hidden.has(c.id) && (c.group === 'base' || extended),
  )
  const baseCount = columns.filter((c) => c.group === 'base').length
  const extCount = columns.length - baseCount

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return views
      .filter((b) => tower === TOWERS[0] || b.unit?.tower === tower.slice(-1))
      .filter((b) => status === STATUSES[0] || b.status === status)
      .filter(
        (b) => !needle || `${b.id} ${b.owner?.name} ${b.unitId}`.toLowerCase().includes(needle),
      )
      .sort((a, b) => b.bookedOn.localeCompare(a.bookedOn) || b.id.localeCompare(a.id))
  }, [views, q, tower, status])
  const slice = filtered.slice((page - 1) * rows, page * rows)

  const totals = useMemo(
    () => ({
      count: views.length,
      value: views.reduce((s, b) => s + b.agreementValue, 0),
      received: views.reduce((s, b) => s + b.received, 0),
      loans: views.filter((b) => b.loanBank).length,
      pending: views.filter((b) => !b.agreementNo).length,
      registered: views.filter((b) => b.status === 'Registered').length,
      kycPending: views.filter((b) => b.kyc !== 'KYC complete').length,
    }),
    [views],
  )

  const exportCsv = () =>
    downloadCsv(
      'bookings.csv',
      columns.map((c) => c.label),
      filtered.map((b) => columns.map((c) => c.csv(b))),
    )
  const open = (b: BookingView) => setOpenId(b.id)

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={headerLine}
        title={`${totals.count} owners on ${inrShort(totals.value, 1)} of agreements`}
        subtitle={`${totals.loans} buyers are on home loans and ${totals.pending} sale agreements are still unsigned. Every booking with buyer, agreement, loan and statutory details.`}
        kpis={[
          {
            label: 'Units booked',
            icon: Building2,
            tone: 'var(--color-brand)',
            value: String(totals.count),
            note: 'Across all towers',
          },
          {
            label: 'Agreement value',
            icon: FileText,
            tone: 'var(--color-chart-booked)',
            value: inrShort(totals.value, 1),
            note: 'Total sale consideration',
          },
          {
            label: 'Collected',
            icon: Wallet,
            tone: 'var(--color-chart-open)',
            value: `${pct(totals.received, totals.value)}%`,
            note: `${inrShort(totals.received, 1)} received`,
          },
        ]}
        actions={
          <>
            {extended && (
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
                  {BOOKING_COLUMNS.filter((c) => c.group === 'base' || extended).map((c) => (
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
            <Button onClick={exportCsv}>
              <Download size={13} className="mr-2" /> Export
            </Button>
            <Button variant="primary" onClick={() => setAdding(true)}>
              <Plus size={13} className="mr-2" /> Add booking
            </Button>
          </>
        }
      />

      <section
        aria-label="Booking summary"
        className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5"
      >
        <StatTile
          label="Home loans"
          value={String(totals.loans)}
          note={`of ${totals.count} buyers`}
          color="var(--color-chart-booked)"
        />
        <StatTile
          label="Agreements pending"
          value={String(totals.pending)}
          note="Sale agreements unsigned"
          color="var(--color-danger)"
        />
        <StatTile
          label="Registered"
          value={String(totals.registered)}
          note="Sale deeds registered"
          color="var(--color-chart-registered)"
        />
        <StatTile
          label="KYC pending"
          value={String(totals.kycPending)}
          note="Documents outstanding"
          color="var(--color-chart-hold)"
        />
        <StatTile
          label="Average agreement"
          value={inrShort(totals.count ? totals.value / totals.count : 0, 1)}
          note="Per booking"
          color="var(--color-brand)"
        />
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <label className="relative">
          <Search size={14} className="absolute top-[12px] left-3 text-foreground-muted" />
          <input
            aria-label="Search bookings"
            placeholder="Booking, owner or unit"
            value={q}
            onChange={(e) => (setQ(e.target.value), setPage(1))}
            className="h-[38px] w-[240px] rounded-control border border-line-input bg-surface pr-3 pl-8 text-input outline-none focus:border-brand"
          />
        </label>
        <div className="w-[150px]">
          <Select
            aria-label="Tower"
            className="rounded-full"
            options={TOWERS}
            value={tower}
            onChange={(e) => (setTower(e.target.value), setPage(1))}
          />
        </div>
        <div className="w-[170px]">
          <Select
            aria-label="Status"
            className="rounded-full"
            options={STATUSES}
            value={status}
            onChange={(e) => (setStatus(e.target.value), setPage(1))}
          />
        </div>
        <div className="ml-auto flex items-center gap-2 text-caption text-foreground-muted">
          Preview as
          <Segmented
            label="Preview as"
            value={role}
            onChange={(r: Role) => setRole(r)}
            options={(Object.keys(ROLE_LABEL) as Role[]).map((r) => ({
              id: r,
              label: ROLE_LABEL[r],
            }))}
          />
        </div>
      </div>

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
                      <Lock size={12} /> Extended fields · project admin access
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
              {slice.map((b) => (
                <tr
                  key={b.id}
                  onClick={() => open(b)}
                  className="cursor-pointer border-b border-line hover:bg-hover"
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
              {slice.length === 0 && (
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
        <div className="border-t border-line px-4 py-3">
          <Pagination
            page={page}
            rows={rows}
            total={filtered.length}
            onPage={setPage}
            onRows={(n) => (setRows(n), setPage(1))}
          />
        </div>
      </Card>

      <BookingDrawer bookingId={openId} onClose={() => setOpenId(undefined)} />
      <AddBookingDrawer open={adding} onClose={() => setAdding(false)} onCreated={setOpenId} />
      <ContractTemplateModal open={template} onClose={() => setTemplate(false)} />
    </div>
  )
}
