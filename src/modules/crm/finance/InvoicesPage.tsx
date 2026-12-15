import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Plus, Search } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { Badge, Button, Card, Chip, PageHeader, Segmented } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { cn } from '@shared/utils/cn'
import { fmtDayYear, inr, inrShort, pct } from '@shared/utils/format'
import {
  BOOKINGS_SHOWN,
  findBookings,
  loadInvoices,
  loadInvoiceStats,
  type BookingPick,
  type InvoiceFilter,
  type InvoiceRow,
} from './api'
import { useFinance } from './useFinance'
import BuyerFinancialsCard from './BuyerFinancialsCard'
import InvoiceDetail from './InvoiceDetail'
import { MilestonesDrawer, RaiseInvoiceDrawer, RecordPaymentDrawer } from './paymentDrawers'
import { STATUS_LABEL, STATUS_TONE } from './status'

const FILTERS: { id: InvoiceFilter['status']; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'open', label: 'Open' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'paid', label: 'Paid' },
]

function Kpi({
  label,
  value,
  note,
  tone,
}: {
  label: string
  value: string
  note: string
  tone?: string
}) {
  return (
    <div className="px-5 py-4">
      <div className="text-eyebrow uppercase text-foreground-muted">{label}</div>
      <div className={cn('mt-1 text-[24px] leading-[30px] font-semibold', tone)}>{value}</div>
      <div className="text-caption text-foreground-muted">{note}</div>
    </div>
  )
}

type View = 'invoices' | 'buyers'

const VIEWS: { id: View; label: string }[] = [
  { id: 'invoices', label: 'Invoices' },
  { id: 'buyers', label: 'Buyer accounts' },
]

type Head = { label: string; right?: boolean }

const INVOICE_HEADS: Head[] = [
  { label: 'Invoice' },
  { label: 'Buyer' },
  { label: 'Flat' },
  { label: 'Milestone' },
  { label: 'Due' },
  { label: 'Total', right: true },
  { label: 'Received', right: true },
  { label: 'Balance', right: true },
  { label: 'Status' },
]
const BUYER_HEADS: Head[] = [
  { label: 'Booking' },
  { label: 'Buyer' },
  { label: 'Flat' },
  { label: 'Agreement value', right: true },
  { label: 'Status' },
]

/** The full-width list: about six rows show, the rest scroll under a fixed heading row. */
function ListTable({
  label,
  heads,
  children,
}: {
  label: string
  heads: readonly Head[]
  children: ReactNode
}) {
  return (
    <div className="thin-scroll max-h-[320px] overflow-auto border-y border-line">
      <table aria-label={label} className="w-full min-w-[720px] text-left text-body">
        <thead className="sticky top-0 z-10 bg-canvas text-label uppercase text-foreground-muted shadow-[inset_0_-1px_0_var(--color-line)]">
          <tr>
            {heads.map((h) => (
              <th
                key={h.label}
                className={cn(
                  'px-4 py-2 font-medium whitespace-nowrap first:pl-5 last:pr-5',
                  h.right && 'text-right',
                )}
              >
                {h.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

/** One row. A click anywhere on it selects it; the button in its first cell does so by keyboard. */
function ListRow({
  name,
  active,
  onSelect,
  children,
}: {
  name: string
  active: boolean
  onSelect: () => void
  children: ReactNode
}) {
  return (
    <tr
      onClick={onSelect}
      className={cn(
        'cursor-pointer border-b border-line last:border-0',
        active ? 'bg-pale' : 'hover:bg-hover',
      )}
    >
      <td
        className={cn(
          'py-[10px] pr-4 pl-5 whitespace-nowrap',
          active && 'shadow-[inset_3px_0_0_var(--color-brand)]',
        )}
      >
        <button
          type="button"
          aria-pressed={active}
          className={cn('cursor-pointer font-medium', active && 'text-brand')}
        >
          {name}
        </button>
      </td>
      {children}
    </tr>
  )
}

function EmptyRow({ span, children }: { span: number; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={span} className="py-10 text-center text-foreground-muted">
        {children}
      </td>
    </tr>
  )
}

const CELL = 'px-4 py-[10px]'
const MONEY = `${CELL} text-right whitespace-nowrap tabular-nums`

/** Wait until the person stops typing before the list is asked for again. */
function useSettled(value: string, ms = 300): string {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms)
    return () => clearTimeout(timer)
  }, [value, ms])
  return settled
}

type More = { key: string; items: InvoiceRow[]; next: string | null }

export default function InvoicesPage() {
  const { projectId, name } = useFinance()
  const canInvoice = useCan('finance:invoice')
  // The global search opens this page with `?q=<invoice number>`.
  const [params] = useSearchParams()
  const [text, setText] = useState(() => params.get('q') ?? '')
  const q = useSettled(text)
  const [status, setStatus] = useState<InvoiceFilter['status']>('all')
  const [rev, setRev] = useState(0)
  const [chosenView, setChosenView] = useState<View>()
  const [selectedId, setSelectedId] = useState<string>()
  const [selectedBookingId, setSelectedBookingId] = useState<string>()
  const [more, setMore] = useState<More>()
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreError, setMoreError] = useState<string>()
  const [pay, setPay] = useState<{ invoice?: InvoiceRow; booking?: BookingPick } | null>(null)
  const canPay = useCan('finance:payments')
  const [raiseOpen, setRaiseOpen] = useState(false)
  const [msOpen, setMsOpen] = useState(false)
  const detailRef = useRef<HTMLDivElement>(null)

  const filter: InvoiceFilter = { status, q }
  const key = `${projectId}|${status}|${q}|${rev}`
  const first = useAsync(key, () => loadInvoices(projectId, filter))
  const stats = useAsync(`stats:${key}`, () => loadInvoiceStats(projectId, filter))
  const bookingsRes = useAsync(`bookings:${projectId}:${q}:${rev}`, () =>
    findBookings(projectId, q).catch(() => []),
  )

  const extra = more?.key === key ? more : undefined
  const items = [...(first.data?.items ?? []), ...(extra?.items ?? [])]
  const bookings = bookingsRes.data ?? []
  const next = extra ? extra.next : (first.data?.next ?? null)
  // A search that finds a buyer but no invoice opens on the buyer, until a list is chosen by hand.
  const onlyBuyers = status === 'all' && first.data?.items.length === 0 && bookings.length > 0
  const view = chosenView ?? (onlyBuyers ? 'buyers' : 'invoices')
  const selected = items.find((i) => i.id === selectedId) ?? items[0]
  const booking = bookings.find((b) => b.id === selectedBookingId) ?? bookings[0]
  const showDetail = () =>
    detailRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' })
  const openInvoice = (id: string) => {
    setChosenView('invoices')
    setSelectedId(id)
  }
  const changed = () => setRev((n) => n + 1)
  const s = stats.data

  const showMore = async () => {
    if (!next) return
    setLoadingMore(true)
    setMoreError(undefined)
    try {
      const page = await loadInvoices(projectId, filter, next)
      setMore({ key, items: [...(extra?.items ?? []), ...page.items], next: page.next })
    } catch (e) {
      setMoreError(errorMessage(e))
    } finally {
      setLoadingMore(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Finance"
        title="Invoices & payments"
        subtitle={`Demand invoices raised to buyers of ${name}, with every payment tracked against its invoice.`}
        actions={
          <>
            <Button onClick={() => setMsOpen(true)}>Milestones</Button>
            <Link
              to="/crm/finance/automation"
              className="inline-flex h-[38px] items-center rounded-full border border-line-button bg-surface px-4 text-button text-foreground-ink shadow-xs hover:bg-hover"
            >
              Demand letters &amp; reminders
            </Link>
            {canPay && <Button onClick={() => setPay({})}>Record payment</Button>}
            {canInvoice && (
              <Button
                variant="primary"
                className="bg-navy border-navy"
                onClick={() => setRaiseOpen(true)}
              >
                <Plus size={14} className="mr-2" /> Raise invoice
              </Button>
            )}
          </>
        }
      />

      <Card
        padded={false}
        className="grid divide-y divide-line sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x"
        aria-label="Invoice totals"
      >
        <Kpi
          label="Invoiced"
          value={s ? inrShort(s.invoiced) : '—'}
          note={s ? `${s.count} ${s.count === 1 ? 'invoice' : 'invoices'} to buyers` : 'Loading…'}
        />
        <Kpi
          label="Received"
          value={s ? inrShort(s.received) : '—'}
          note={
            s
              ? s.invoiced > 0
                ? `${pct(s.received, s.invoiced)}% collected`
                : s.received > 0
                  ? 'Booking & advance receipts'
                  : '0% collected'
              : ' '
          }
          tone="text-success"
        />
        <Kpi
          label="Pending"
          value={s ? inrShort(s.pending) : '—'}
          note="Invoiced, not yet received"
        />
        <Kpi
          label="Overdue"
          value={s ? inrShort(s.overdue) : '—'}
          note={s ? `${s.overdueCount} ${s.overdueCount === 1 ? 'invoice' : 'invoices'}` : ' '}
          tone="text-danger"
        />
      </Card>

      <Card padded={false} className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-3">
          <Segmented options={VIEWS} value={view} onChange={setChosenView} label="List" />
          {view === 'invoices' && (
            <div className="flex flex-wrap gap-2">
              {FILTERS.map((f) => (
                <Chip key={f.id} active={status === f.id} onClick={() => setStatus(f.id)}>
                  {f.label}
                </Chip>
              ))}
            </div>
          )}
          <label className="relative block w-full sm:ml-auto sm:w-[300px]">
            <Search size={14} className="absolute top-[12px] left-3 text-foreground-muted" />
            <input
              aria-label="Search invoices"
              placeholder={
                view === 'buyers'
                  ? 'Buyer, booking number or flat'
                  : 'Buyer, invoice number or flat'
              }
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="h-[38px] w-full rounded-control border border-line-input bg-surface pr-3 pl-8 text-input outline-none focus:border-brand"
            />
          </label>
        </div>

        {view === 'buyers' ? (
          <ListTable label="Buyer accounts" heads={BUYER_HEADS}>
            {bookings.map((b) => (
              <ListRow
                key={b.id}
                name={`#${b.number}`}
                active={b.id === booking?.id}
                onSelect={() => {
                  setSelectedBookingId(b.id)
                  showDetail()
                }}
              >
                <td className={cn(CELL, 'font-semibold whitespace-nowrap')}>{b.buyer}</td>
                <td className={cn(CELL, 'whitespace-nowrap')}>{b.unit}</td>
                <td className={cn(MONEY, 'font-semibold')}>{inr(b.agreementValue)}</td>
                <td className={cn(CELL, 'pr-5')}>
                  <Badge tone="neutral">{b.status}</Badge>
                </td>
              </ListRow>
            ))}
            {bookings.length === 0 && (
              <EmptyRow span={BUYER_HEADS.length}>
                {bookingsRes.loading ? 'Loading buyer accounts…' : 'No buyer accounts match'}
              </EmptyRow>
            )}
          </ListTable>
        ) : first.error ? (
          <p role="alert" className="border-y border-line py-10 text-center text-body text-danger">
            {errorMessage(first.error)}
          </p>
        ) : (
          <ListTable label="Invoices" heads={INVOICE_HEADS}>
            {items.map((v) => (
              <ListRow
                key={v.id}
                name={v.number}
                active={v.id === selected?.id}
                onSelect={() => {
                  setSelectedId(v.id)
                  showDetail()
                }}
              >
                <td className={cn(CELL, 'font-semibold whitespace-nowrap')}>{v.buyer}</td>
                <td className={cn(CELL, 'whitespace-nowrap')}>{v.unit ?? '—'}</td>
                <td className={CELL}>{v.milestone ?? 'Ad hoc invoice'}</td>
                <td
                  className={cn(
                    CELL,
                    'whitespace-nowrap',
                    v.status === 'overdue' && 'font-medium text-danger',
                  )}
                >
                  {fmtDayYear(v.dueOn)}
                </td>
                <td className={cn(MONEY, 'font-semibold')}>{inr(v.total)}</td>
                <td className={cn(MONEY, v.received > 0 && 'text-success')}>{inr(v.received)}</td>
                <td className={MONEY}>{inr(v.balance)}</td>
                <td className={cn(CELL, 'pr-5')}>
                  <Badge tone={STATUS_TONE[v.status]}>{STATUS_LABEL[v.status]}</Badge>
                </td>
              </ListRow>
            ))}
            {items.length === 0 && (
              <EmptyRow span={INVOICE_HEADS.length}>
                {first.loading ? <span role="status">Loading invoices…</span> : 'No invoices match'}
              </EmptyRow>
            )}
          </ListTable>
        )}

        <div className="flex min-h-[44px] flex-wrap items-center justify-between gap-2 px-5 py-2 text-caption text-foreground-muted">
          {view === 'buyers' ? (
            <span>
              {bookings.length} shown
              {bookings.length >= BOOKINGS_SHOWN && ' · search to find other buyers'}
            </span>
          ) : (
            <>
              <span>{items.length} shown</span>
              {moreError && (
                <span role="alert" className="text-danger">
                  {moreError}
                </span>
              )}
              {next && (
                <Button
                  className="h-[30px] px-[10px] text-caption"
                  disabled={loadingMore}
                  onClick={() => void showMore()}
                >
                  Show more
                </Button>
              )}
            </>
          )}
        </div>
      </Card>

      <div ref={detailRef} className="scroll-mt-[96px] scroll-mb-4">
        {view === 'buyers'
          ? booking && (
              <BuyerFinancialsCard
                key={booking.id}
                projectId={projectId}
                booking={booking}
                rev={rev}
                onSelectInvoice={openInvoice}
                onRaiseInvoice={canInvoice ? () => setRaiseOpen(true) : undefined}
                onRecordPayment={canPay ? () => setPay({ booking }) : undefined}
              />
            )
          : selected && (
              <InvoiceDetail
                invoiceId={selected.id}
                rev={rev}
                onRecordPayment={() => setPay({ invoice: selected })}
                onChanged={changed}
              />
            )}
      </div>

      <RecordPaymentDrawer
        open={pay !== null}
        onClose={() => setPay(null)}
        projectId={projectId}
        invoice={pay?.invoice}
        booking={pay?.booking}
        onDone={changed}
      />
      <RaiseInvoiceDrawer
        open={raiseOpen}
        onClose={() => setRaiseOpen(false)}
        projectId={projectId}
        onRaised={(id) => {
          openInvoice(id)
          changed()
        }}
      />
      <MilestonesDrawer open={msOpen} onClose={() => setMsOpen(false)} projectId={projectId} />
    </div>
  )
}
