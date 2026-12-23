import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Plus, Search } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { Badge, Button, Card, Chip, PageHeader, Segmented } from '@shared/components'
import ExportButton from '@shared/export/ExportButton'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { cn } from '@shared/utils/cn'
import { fmtDay, inr, inrShort, pct } from '@shared/utils/format'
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
import UnappliedReceipts from './UnappliedReceipts'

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

/** One entry of the list on the left: who and how much, what for and its state, then the reference. */
function ListItem({
  title,
  amount,
  about,
  badge,
  active,
  onSelect,
  children,
}: {
  title: string
  amount: number
  about: string
  badge: ReactNode
  active: boolean
  onSelect: () => void
  children?: ReactNode
}) {
  return (
    <li className="border-b border-line last:border-0">
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={active}
        className={cn(
          'grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-[2px] px-5 py-3 text-left',
          active ? 'bg-pale shadow-[inset_3px_0_0_var(--color-brand)]' : 'hover:bg-hover',
        )}
      >
        <span className="text-subheading">{title}</span>
        <span className="text-right text-subheading tabular-nums">{inr(amount)}</span>
        <span className="text-caption text-foreground-body">{about}</span>
        <span className="text-right">{badge}</span>
        {children}
      </button>
    </li>
  )
}

function ListNote({ children }: { children: ReactNode }) {
  return <li className="px-5 py-10 text-center text-body text-foreground-muted">{children}</li>
}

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
  // An invoice opened from a link or just raised: it may not be among the ones the list has loaded.
  const [deletedId, setDeletedId] = useState<string>()
  const [linked, setLinked] = useState<{ filter: string; invoice: InvoiceRow }>()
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
  // The list still shows its last answer while it is asked for again, so a deleted one is left out.
  const items = [...(first.data?.items ?? []), ...(extra?.items ?? [])].filter(
    (i) => i.id !== deletedId,
  )
  const bookings = bookingsRes.data ?? []
  const next = extra ? extra.next : (first.data?.next ?? null)
  // A search that finds a buyer but no invoice opens on the buyer, until a list is chosen by hand.
  const onlyBuyers = status === 'all' && first.data?.items.length === 0 && bookings.length > 0
  const view = chosenView ?? (onlyBuyers ? 'buyers' : 'invoices')
  const selected =
    items.find((i) => i.id === selectedId) ??
    (linked?.filter === `${status}|${q}` && linked.invoice.id === selectedId
      ? linked.invoice
      : items[0])
  const booking = bookings.find((b) => b.id === selectedBookingId) ?? bookings[0]
  /** On a phone the details are under the list, so a choice there has to bring them into view. */
  const showDetail = () => {
    const el = detailRef.current
    if (!el) return
    const { top } = el.getBoundingClientRect()
    if (top < 0 || top > window.innerHeight * 0.75)
      el.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }
  const openInvoice = (invoice: InvoiceRow) => {
    setChosenView('invoices')
    setSelectedId(invoice.id)
    setLinked({ filter: `${status}|${q}`, invoice })
  }
  const changed = () => setRev((n) => n + 1)
  const deleted = (id: string) => {
    setDeletedId(id)
    setSelectedId(undefined)
    setLinked(undefined)
    changed()
  }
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
            <ExportButton
              filename="invoices"
              disabled={items.length === 0}
              rows={async () => {
                // Every invoice of the current search and status, not just the ones loaded so far.
                const all: InvoiceRow[] = []
                let cursor: string | undefined
                do {
                  const page = await loadInvoices(projectId, filter, cursor)
                  all.push(...page.items)
                  cursor = page.next ?? undefined
                } while (cursor)
                return all
              }}
              columns={[
                { header: 'Invoice', value: (i) => i.number },
                { header: 'Buyer', value: (i) => i.buyer },
                { header: 'Booking', value: (i) => i.bookingNumber },
                { header: 'Unit', value: (i) => i.unit },
                { header: 'Milestone', value: (i) => i.milestone },
                { header: 'Issued on', value: (i) => i.issuedOn },
                { header: 'Due on', value: (i) => i.dueOn },
                { header: 'Total', value: (i) => i.total },
                { header: 'Received', value: (i) => i.received },
                { header: 'Balance', value: (i) => i.balance },
                { header: 'Paid %', value: (i) => i.percentPaid },
                { header: 'Status', value: (i) => STATUS_LABEL[i.status] },
              ]}
            />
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
              ? (s.invoiced > 0
                  ? `${pct(s.received, s.invoiced)}% collected`
                  : s.received > 0
                    ? 'Booking & advance receipts'
                    : '0% collected') +
                (s.unapplied > 0 ? ` · ${inrShort(s.unapplied)} not applied to an invoice yet` : '')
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

      <UnappliedReceipts projectId={projectId} rev={rev} canApply={canPay} onChanged={changed} />

      <div className="grid items-start gap-4 lg:grid-cols-[360px_minmax(0,1fr)] xl:grid-cols-[400px_minmax(0,1fr)]">
        <Card
          padded={false}
          className="flex max-h-[520px] flex-col overflow-hidden lg:sticky lg:top-[84px] lg:max-h-[max(420px,calc(100vh-100px))] print:hidden"
        >
          <div className="flex shrink-0 flex-col gap-3 border-b border-line px-5 py-4">
            <Segmented
              options={VIEWS}
              value={view}
              onChange={setChosenView}
              label="List"
              className="flex [&>button]:flex-1"
            />
            <label className="relative block">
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
            {view === 'invoices' && (
              <div className="flex flex-wrap gap-2">
                {FILTERS.map((f) => (
                  <Chip key={f.id} active={status === f.id} onClick={() => setStatus(f.id)}>
                    {f.label}
                  </Chip>
                ))}
              </div>
            )}
          </div>

          {view === 'buyers' ? (
            <ul aria-label="Buyer accounts" className="thin-scroll min-h-0 flex-1 overflow-y-auto">
              {bookings.map((b) => (
                <ListItem
                  key={b.id}
                  title={b.buyer}
                  amount={b.agreementValue}
                  about={`Booking #${b.number} · Flat ${b.unit}`}
                  badge={<Badge tone="neutral">{b.status}</Badge>}
                  active={b.id === booking?.id}
                  onSelect={() => {
                    setSelectedBookingId(b.id)
                    showDetail()
                  }}
                />
              ))}
              {bookings.length === 0 && (
                <ListNote>
                  {bookingsRes.loading ? 'Loading buyer accounts…' : 'No buyer accounts match'}
                </ListNote>
              )}
            </ul>
          ) : first.error ? (
            <p role="alert" className="px-5 py-10 text-center text-body text-danger">
              {errorMessage(first.error)}
            </p>
          ) : (
            <ul aria-label="Invoices" className="thin-scroll min-h-0 flex-1 overflow-y-auto">
              {items.map((v) => (
                <ListItem
                  key={v.id}
                  title={v.buyer}
                  amount={v.total}
                  about={[v.unit ? `Flat ${v.unit}` : null, v.milestone ?? 'Ad hoc invoice']
                    .filter(Boolean)
                    .join(' · ')}
                  badge={<Badge tone={STATUS_TONE[v.status]}>{STATUS_LABEL[v.status]}</Badge>}
                  active={v.id === selected?.id}
                  onSelect={() => {
                    setSelectedId(v.id)
                    showDetail()
                  }}
                >
                  <span className="col-span-2 flex flex-wrap justify-between gap-x-3 text-caption text-foreground-muted">
                    <span>{v.number}</span>
                    <span className={cn(v.status === 'overdue' && 'text-danger')}>
                      {v.status === 'overdue' ? 'Was due' : 'Due'} {fmtDay(v.dueOn)}
                    </span>
                  </span>
                  {v.received > 0 && v.balance > 0 && (
                    <span className="col-span-2 text-caption text-success">
                      {inr(v.received)} paid · {inr(v.balance)} left
                    </span>
                  )}
                </ListItem>
              ))}
              {items.length === 0 && (
                <ListNote>
                  {first.loading ? (
                    <span role="status">Loading invoices…</span>
                  ) : (
                    'No invoices match'
                  )}
                </ListNote>
              )}
            </ul>
          )}

          <div className="flex min-h-[44px] shrink-0 flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-2 text-caption text-foreground-muted">
            {view === 'buyers' ? (
              <span>
                {bookings.length} shown
                {bookings.length >= BOOKINGS_SHOWN && ' · search to find other buyers'}
              </span>
            ) : (
              <>
                <span>{items.length} shown</span>
                {next && (
                  <Button
                    className="h-[30px] px-[10px] text-caption"
                    disabled={loadingMore}
                    onClick={() => void showMore()}
                  >
                    Show more
                  </Button>
                )}
                {moreError && (
                  <span role="alert" className="w-full text-danger">
                    {moreError}
                  </span>
                )}
              </>
            )}
          </div>
        </Card>

        <div ref={detailRef} className="min-w-0 scroll-mt-[84px]">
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
                  onInvoiceChanged={changed}
                  onInvoiceDeleted={deleted}
                />
              )
            : selected && (
                <InvoiceDetail
                  invoiceId={selected.id}
                  rev={rev}
                  onRecordPayment={() => setPay({ invoice: selected })}
                  onChanged={changed}
                  onDeleted={deleted}
                />
              )}
        </div>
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
        onRaised={(invoice) => {
          openInvoice(invoice)
          changed()
        }}
      />
      <MilestonesDrawer open={msOpen} onClose={() => setMsOpen(false)} projectId={projectId} />
    </div>
  )
}
