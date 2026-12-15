import { useEffect, useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { Badge, Button, Card, Chip, PageHeader } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { cn } from '@shared/utils/cn'
import { fmtDay, inr, inrShort, pct } from '@shared/utils/format'
import {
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

function dueNote(v: InvoiceRow): string {
  if (v.status === 'paid') return `Paid · was due ${fmtDay(v.dueOn)}`
  if (v.status === 'void') return 'Void'
  if (v.status === 'overdue') return `Was due ${fmtDay(v.dueOn)}`
  return `Due ${fmtDay(v.dueOn)}`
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
  const [selectedId, setSelectedId] = useState<string>()
  const [selectedBookingId, setSelectedBookingId] = useState<string>()
  const [more, setMore] = useState<More>()
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreError, setMoreError] = useState<string>()
  const [pay, setPay] = useState<{ invoice?: InvoiceRow; booking?: BookingPick } | null>(null)
  const canPay = useCan('finance:payments')
  const [raiseOpen, setRaiseOpen] = useState(false)
  const [msOpen, setMsOpen] = useState(false)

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
  const selected = selectedBookingId ? undefined : (items.find((i) => i.id === selectedId) ?? items[0])
  const activeBookingId =
    selectedBookingId && bookings.some((b) => b.id === selectedBookingId)
      ? selectedBookingId
      : !selected && bookings[0]
        ? bookings[0].id
        : undefined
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
          note={
            s
              ? `${s.count} ${s.count === 1 ? 'invoice' : 'invoices'} to buyers`
              : 'Loading…'
          }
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

      <div className="grid items-start gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
        <Card className="flex flex-col gap-3">
          <label className="relative block">
            <Search size={14} className="absolute top-[12px] left-3 text-foreground-muted" />
            <input
              aria-label="Search invoices"
              placeholder="Buyer, invoice number or flat"
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="h-[38px] w-full rounded-control border border-line-input bg-surface pr-3 pl-8 text-input outline-none focus:border-brand"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            {FILTERS.map((f) => (
              <Chip key={f.id} active={status === f.id} onClick={() => setStatus(f.id)}>
                {f.label}
              </Chip>
            ))}
          </div>
          {first.error ? (
            <p role="alert" className="py-6 text-center text-body text-danger">
              {errorMessage(first.error)}
            </p>
          ) : (
            <ul className="flex max-h-[640px] flex-col overflow-y-auto" aria-label="Invoices">
              {items.map((v) => (
                <li key={v.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBookingId(undefined)
                      setSelectedId(v.id)
                    }}
                    aria-pressed={v.id === selected?.id}
                    className={cn(
                      'flex w-full items-start justify-between gap-3 rounded-control px-3 py-3 text-left',
                      v.id === selected?.id ? 'bg-pale' : 'hover:bg-hover',
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block text-subheading">{v.buyer}</span>
                      <span className="block truncate text-caption text-foreground-body">
                        {[v.unit ? `Flat ${v.unit}` : null, v.milestone ?? 'Ad hoc invoice']
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                      <span className="block truncate text-caption text-foreground-muted">
                        {v.number} · {dueNote(v)}
                      </span>
                      {v.received > 0 && v.balance > 0 && (
                        <span className="block truncate text-caption text-success">
                          {inr(v.received)} paid · {inr(v.balance)} left
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-subheading">{inr(v.total)}</span>
                      <Badge tone={STATUS_TONE[v.status]}>{STATUS_LABEL[v.status]}</Badge>
                    </span>
                  </button>
                </li>
              ))}
              {first.loading && items.length === 0 && (
                <li role="status" className="py-6 text-center text-body text-foreground-muted">
                  Loading invoices…
                </li>
              )}
              {!first.loading && items.length === 0 && bookings.length === 0 && (
                <li className="py-6 text-center text-body text-foreground-muted">
                  No invoices match
                </li>
              )}
            </ul>
          )}
          {bookings.length > 0 && (
            <div className="border-t border-line pt-3">
              <div className="mb-1.5 px-1 text-caption font-semibold uppercase tracking-wide text-foreground-muted">
                Buyer accounts ({bookings.length})
              </div>
              <ul className="flex max-h-[280px] flex-col gap-1 overflow-y-auto" aria-label="Buyer accounts">
                {bookings.map((b) => (
                  <li key={b.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedBookingId(b.id)}
                      aria-pressed={b.id === activeBookingId}
                      className={cn(
                        'flex w-full items-center justify-between gap-2 rounded-control px-3 py-2 text-left',
                        b.id === activeBookingId ? 'bg-pale' : 'hover:bg-hover',
                      )}
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-subheading">{b.buyer}</span>
                        <span className="block truncate text-caption text-foreground-muted">
                          Booking #{b.number} · Flat {b.unit}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block text-caption font-semibold tabular-nums">
                          {inr(b.agreementValue)}
                        </span>
                        <Badge tone="neutral">{b.status}</Badge>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex items-center justify-between text-caption text-foreground-muted">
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
          </div>
          {moreError && (
            <p role="alert" className="text-caption text-danger">
              {moreError}
            </p>
          )}
        </Card>

        {selected ? (
          <InvoiceDetail
            invoiceId={selected.id}
            rev={rev}
            onRecordPayment={() => setPay({ invoice: selected })}
            onChanged={changed}
          />
        ) : activeBookingId ? (
          <BuyerFinancialsCard
            projectId={projectId}
            bookingId={activeBookingId}
            rev={rev}
            onSelectInvoice={(id) => {
              setSelectedBookingId(undefined)
              setSelectedId(id)
            }}
            onRaiseInvoice={canInvoice ? () => setRaiseOpen(true) : undefined}
            onRecordPayment={canPay ? (booking) => setPay({ booking }) : undefined}
          />
        ) : (
          <Card className="py-16 text-center text-body text-foreground-muted">
            Select an invoice
          </Card>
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
          setSelectedId(id)
          changed()
        }}
      />
      <MilestonesDrawer open={msOpen} onClose={() => setMsOpen(false)} projectId={projectId} />
    </div>
  )
}
