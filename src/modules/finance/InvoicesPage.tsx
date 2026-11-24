import { useMemo, useState } from 'react'
import { CircleCheck, Hourglass, Plus, Search, TriangleAlert } from 'lucide-react'
import { Badge, Button, Card, Chip, PageHeader, type BadgeTone } from '@shared/components'
import { useDataset } from '@shared/data/store'
import {
  financeTotals,
  invoiceViews,
  type InvoiceStatus,
  type InvoiceView,
} from '@shared/data/selectors'
import { cn } from '@shared/utils/cn'
import { fmtDay, inr, inrShort, pct } from '@shared/utils/format'
import { useHeaderLine } from '@shared/layout/useHeaderLine'
import InvoiceDetail from './InvoiceDetail'
import { MilestonesDrawer, RaiseInvoiceDrawer, RecordPaymentDrawer } from './paymentDrawers'

const STATUS_TONE: Record<InvoiceStatus, BadgeTone> = {
  Paid: 'success',
  'Partly paid': 'warning',
  Due: 'neutral',
  Overdue: 'danger',
}

type Filter = 'All' | 'Open' | 'Overdue' | 'Paid'
const PAGE = 12

function dueNote(v: InvoiceView): string {
  if (v.status === 'Paid') return `Paid ${fmtDay(v.raisedOn)}`
  if (v.status === 'Overdue') return `Was due ${fmtDay(v.dueOn)}`
  return `Due ${fmtDay(v.dueOn)}`
}

export default function InvoicesPage() {
  const d = useDataset()
  const headerLine = useHeaderLine('Finance')
  const views = useMemo(() => invoiceViews(d), [d])
  const totals = useMemo(() => financeTotals(views), [views])
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('All')
  const [limit, setLimit] = useState(PAGE)
  const [selectedId, setSelectedId] = useState<string>()
  const [payOpen, setPayOpen] = useState(false)
  const [raiseOpen, setRaiseOpen] = useState(false)
  const [msOpen, setMsOpen] = useState(false)

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return views.filter((v) => {
      if (filter === 'Open' && v.balance === 0) return false
      if (filter === 'Overdue' && v.status !== 'Overdue') return false
      if (filter === 'Paid' && v.status !== 'Paid') return false
      return !needle || `${v.buyer} ${v.number} ${v.unit}`.toLowerCase().includes(needle)
    })
  }, [views, q, filter])
  const selected = views.find((v) => v.id === selectedId) ?? filtered[0]

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={headerLine}
        title={`${inrShort(totals.pending)} is still to come in from ${totals.openCount} open invoices`}
        subtitle={`${inrShort(totals.overdue)} of it is past due across ${totals.overdueCount} invoices. Milestone demands raised to buyers, with every receipt matched to its invoice.`}
        kpis={[
          {
            label: 'Collected',
            icon: CircleCheck,
            tone: 'var(--color-chart-open)',
            value: `${pct(totals.received, totals.invoiced)}%`,
            note: `${inrShort(totals.received)} received`,
          },
          {
            label: 'Outstanding',
            icon: Hourglass,
            tone: 'var(--color-chart-hold)',
            value: inrShort(totals.pending, 1),
            note: `${totals.openCount} open invoices`,
          },
          {
            label: 'Overdue',
            icon: TriangleAlert,
            tone: 'var(--color-danger)',
            value: inrShort(totals.overdue, 1),
            note: `${totals.overdueCount} invoices past due`,
          },
        ]}
        actions={
          <>
            <Button variant="primary" onClick={() => setRaiseOpen(true)}>
              <Plus size={14} className="mr-2" /> Raise invoice
            </Button>
            <Button onClick={() => setMsOpen(true)}>Payment milestones</Button>
          </>
        }
      />

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
        <Card className="flex flex-col gap-3">
          <label className="relative block">
            <Search size={14} className="absolute top-[13px] left-[14px] text-foreground-muted" />
            <input
              aria-label="Search invoices"
              placeholder="Search by buyer, invoice no. or unit"
              value={q}
              onChange={(e) => (setQ(e.target.value), setLimit(PAGE))}
              className="h-[40px] w-full rounded-full border border-line-input bg-surface pr-3 pl-9 text-input outline-none focus:border-brand"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            {(['All', 'Open', 'Overdue', 'Paid'] as Filter[]).map((f) => (
              <Chip key={f} active={filter === f} onClick={() => (setFilter(f), setLimit(PAGE))}>
                {f}
              </Chip>
            ))}
          </div>
          <ul className="flex max-h-[640px] flex-col overflow-y-auto" aria-label="Invoices">
            {filtered.slice(0, limit).map((v) => (
              <li key={v.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(v.id)}
                  aria-pressed={v.id === selected?.id}
                  className={cn(
                    'flex w-full flex-col gap-1 rounded-control border-l-[3px] px-3 py-3 text-left',
                    v.id === selected?.id
                      ? 'border-brand bg-pale'
                      : 'border-transparent hover:bg-hover',
                  )}
                >
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-subheading">{v.buyer}</span>
                    <span className="shrink-0 text-subheading tabular-nums">{inr(v.amount)}</span>
                  </span>
                  <span className="flex items-center justify-between gap-3">
                    <span className="min-w-0 truncate text-caption text-foreground-muted">
                      {v.number} · {v.unit} · {dueNote(v)}
                    </span>
                    <span className="shrink-0">
                      <Badge tone={STATUS_TONE[v.status]}>{v.status}</Badge>
                    </span>
                  </span>
                </button>
              </li>
            ))}
            {filtered.length === 0 && (
              <li className="py-6 text-center text-body text-foreground-muted">
                No invoices match
              </li>
            )}
          </ul>
          <div className="flex items-center justify-between text-caption text-foreground-muted">
            <span>
              {Math.min(limit, filtered.length)} of {filtered.length}
            </span>
            {limit < filtered.length && (
              <Button
                className="h-[30px] px-[10px] text-caption"
                onClick={() => setLimit((n) => n + PAGE)}
              >
                Show more
              </Button>
            )}
          </div>
        </Card>

        {selected ? (
          <InvoiceDetail invoice={selected} onRecordPayment={() => setPayOpen(true)} />
        ) : (
          <Card className="py-16 text-center text-body text-foreground-muted">
            Select an invoice
          </Card>
        )}
      </div>

      <RecordPaymentDrawer open={payOpen} onClose={() => setPayOpen(false)} invoice={selected} />
      <RaiseInvoiceDrawer
        open={raiseOpen}
        onClose={() => setRaiseOpen(false)}
        onRaised={setSelectedId}
      />
      <MilestonesDrawer open={msOpen} onClose={() => setMsOpen(false)} />
    </div>
  )
}
