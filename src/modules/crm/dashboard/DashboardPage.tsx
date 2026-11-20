import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Calendar, ChevronDown, Phone, Send, Landmark } from 'lucide-react'
import {
  Avatar,
  Badge,
  Button,
  Card,
  MenuItem,
  Modal,
  PageHeader,
  Popover,
  ProgressBar,
  StackedBar,
  useToast,
} from '@shared/components'
import { useDataset } from '@shared/data/store'
import {
  cashSummary,
  channelStats,
  collectionsToChase,
  financeTotals,
  funnel,
  invoiceViews,
  reconSummary,
  towerStats,
  unitCounts,
  type InvoiceView,
} from '@shared/data/selectors'
import { fmtDay, fmtDayYear, inrShort, pct, inr } from '@shared/utils/format'
import { useSession } from '@shared/auth/session'
import { useProject } from '@shared/project/project'

type ChannelGroup = 'all' | 'physical' | 'digital'
const GROUPS: { id: ChannelGroup; label: string; note: string }[] = [
  { id: 'all', label: 'All channels', note: 'all channels' },
  { id: 'physical', label: 'Physical marketing', note: 'physical marketing' },
  { id: 'digital', label: 'Digital marketing', note: 'digital marketing' },
]

const greeting = () => {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

const weekday = (iso: string) =>
  new Date(`${iso}T00:00:00Z`)
    .toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' })
    .toUpperCase()

function Eyebrow({ children }: { children: string }) {
  return <div className="text-eyebrow uppercase text-foreground-muted">{children}</div>
}

function Remind({ row }: { row: InvoiceView }) {
  const toast = useToast()
  return (
    <Button className="h-[32px] px-[10px]" onClick={() => toast(`Reminder sent to ${row.buyer}`)}>
      <Send size={12} className="mr-1" /> Remind
    </Button>
  )
}

export default function DashboardPage() {
  const d = useDataset()
  const project = useProject()
  const firstName = useSession()?.name.split(' ')[0] ?? 'there'
  const toast = useToast()
  const navigate = useNavigate()
  const [share, setShare] = useState(false)
  const [group, setGroup] = useState<ChannelGroup>('all')

  const model = useMemo(() => {
    const counts = unitCounts(d.units)
    const sold = counts.booked + counts.registered
    const totals = financeTotals(invoiceViews(d))
    const stats = channelStats(d, 'month')
    const month = funnel(stats)
    const inGroup = (kind: string, g: ChannelGroup) =>
      g === 'all' || (g === 'physical' ? kind === 'offline' : kind !== 'offline')
    const byGroup = {
      all: month,
      physical: funnel(stats.filter((s) => inGroup(s.channel.kind, 'physical'))),
      digital: funnel(stats.filter((s) => inGroup(s.channel.kind, 'digital'))),
    }
    const cash = cashSummary(d)
    const towers = towerStats(d.units)
    const chase = collectionsToChase(invoiceViews(d))
    return { counts, sold, totals, month, byGroup, cash, towers, chase, recon: reconSummary(d) }
  }, [d])
  const { counts, sold, totals, month, byGroup, cash, towers, chase, recon } = model
  const collectedPct = pct(totals.received, totals.invoiced)
  const soldPct = pct(sold, d.units.length)
  const leadToBooking = month.leads ? Number(((month.bookings / month.leads) * 100).toFixed(1)) : 0
  const netThisMonth = useMemo(() => {
    const m = d.today.slice(0, 7)
    const inflow = d.payments.filter((p) => p.date.startsWith(m)).reduce((s, p) => s + p.amount, 0)
    const out =
      d.expenses.filter((e) => e.date.startsWith(m)).reduce((s, e) => s + e.amount, 0) +
      d.spend.filter((s) => s.date.startsWith(m)).reduce((s, e) => s + e.amount, 0)
    return inflow - out
  }, [d])

  const agenda = useMemo(() => {
    const visits = d.leads.filter((l) => l.stage === 'Visit booked' && !l.duplicateOf).slice(0, 2)
    const worst = chase[0]
    const items: { time: string; title: string; sub: string; icon: 'visit' | 'call' | 'bank' }[] =
      []
    if (visits[0])
      items.push({
        time: '10:30',
        title: 'Site visit',
        sub: `${visits[0].name} · sample flat, Tower A`,
        icon: 'visit',
      })
    if (worst) {
      items.push({
        time: '13:00',
        title: 'Payment follow-up',
        sub: `${worst.buyer} · ${inr(worst.balance)}${worst.daysLate ? `, ${worst.daysLate} days overdue` : ''}`,
        icon: 'call',
      })
    }
    if (visits[1])
      items.push({
        time: '16:00',
        title: 'Site visit',
        sub: `${visits[1].name} · 3 BHK enquiry`,
        icon: 'visit',
      })
    items.push({
      time: '18:00',
      title: 'Reconcile escrow',
      sub: `${recon.toReview} statement lines to review`,
      icon: 'bank',
    })
    return items
  }, [d.leads, chase, recon.toReview])

  const summary =
    `${project.name} update, ${fmtDayYear(d.today)}: ${soldPct}% sold (${sold} of ${d.units.length} flats), ` +
    `${collectedPct}% collected (${inrShort(totals.received)} of ${inrShort(totals.invoiced)} invoiced). ` +
    `${month.leads} leads, ${month.visits} site visits and ${month.bookings} bookings this month. ` +
    `Cash in hand ${inrShort(cash.cashInHand)}; ${totals.overdueCount} invoices overdue (${inrShort(totals.overdue)}).`

  const picked = GROUPS.find((g) => g.id === group) ?? GROUPS[0]
  const shown = byGroup[group]
  const bars = [
    { label: 'Leads', value: shown.leads, note: picked.note, tone: 'brand' as const },
    {
      label: 'Site visits',
      value: shown.visits,
      note: `${pct(shown.visits, shown.leads, 1)}% of leads`,
      tone: 'brand' as const,
    },
    {
      label: 'Bookings',
      value: shown.bookings,
      note: `${pct(shown.bookings, shown.visits, 0)}% of visits`,
      tone: 'brand' as const,
    },
  ]

  const tile = (label: string, value: string, bar: number, note: string, color: string) => (
    <div>
      <div className="flex items-center justify-between text-caption">
        <span className="text-white/80">{label}</span>
        <span className="font-semibold text-white">{value}</span>
      </div>
      <div className="mt-2 h-[6px] rounded-full bg-white/15">
        <div
          className={`h-full rounded-full ${color}`}
          style={{ width: `${Math.min(100, bar)}%` }}
        />
      </div>
      <div className="mt-1 text-tag font-normal text-white/60">{note}</div>
    </div>
  )

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Dashboard"
        title={`${greeting()}, ${firstName}`}
        subtitle={`Here is how ${project.name} is doing today.`}
        actions={
          <Button onClick={() => setShare(true)}>
            <Send size={14} className="mr-2" /> Share update
          </Button>
        }
      />

      <section className="grid gap-6 rounded-card bg-navy p-6 text-white lg:grid-cols-[1.1fr_1fr]">
        <div>
          <div className="text-eyebrow uppercase text-white/60">
            {project.name} · {weekday(d.today)} {fmtDayYear(d.today).toUpperCase()}
          </div>
          <h2 className="mt-2 text-[30px] leading-[36px] font-semibold">
            {soldPct}% sold, {collectedPct}% collected.
          </h2>
          <p className="mt-2 max-w-[420px] text-body text-white/75">
            {sold} of {d.units.length} flats are sold. Of the {inrShort(totals.invoiced)} invoiced
            since June, {inrShort(totals.received)} is in the bank.
          </p>
        </div>
        <div className="grid gap-4 self-center sm:grid-cols-3">
          {tile(
            'Flats sold',
            `${sold} / ${d.units.length}`,
            soldPct,
            `${counts.open + counts.not_released + counts.hold} unsold, ${counts.open} open`,
            'bg-brand',
          )}
          {tile(
            'Collected',
            `${collectedPct}%`,
            collectedPct,
            `${inrShort(totals.pending)} pending`,
            'bg-mint',
          )}
          {tile(
            'Lead to booking',
            `${leadToBooking}%`,
            leadToBooking * 4,
            `${month.bookings} of ${month.leads} this month`,
            'bg-peach',
          )}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <div className="flex items-start justify-between">
            <div>
              <Eyebrow>This month</Eyebrow>
              <h3 className="text-heading">Lead to booking</h3>
            </div>
            <Popover
              align="right"
              trigger={({ toggle }) => (
                <Button className="h-[30px] px-[10px] text-caption" onClick={toggle}>
                  {group === 'all' ? 'By channel' : picked.label}
                  <ChevronDown size={12} className="ml-1" />
                </Button>
              )}
            >
              {(close) => (
                <>
                  {GROUPS.map((g) => (
                    <MenuItem
                      key={g.id}
                      onClick={() => {
                        setGroup(g.id)
                        close()
                      }}
                    >
                      {g.label}
                    </MenuItem>
                  ))}
                  <MenuItem
                    onClick={() => {
                      close()
                      navigate('/marketing')
                    }}
                  >
                    Open marketing
                  </MenuItem>
                </>
              )}
            </Popover>
          </div>
          <div className="mt-4 flex flex-col gap-4">
            {bars.map((b) => (
              <div
                key={b.label}
                className="grid grid-cols-[80px_1fr_40px] items-center gap-3 text-body"
              >
                <span>{b.label}</span>
                <div>
                  <ProgressBar
                    value={shown.leads ? (b.value / shown.leads) * 100 : 0}
                    tone="brand"
                    className="h-[14px]"
                  />
                  <div className="mt-1 text-tag font-normal text-foreground-muted">{b.note}</div>
                </div>
                <span className="text-right text-subheading">{b.value}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <Eyebrow>Your day</Eyebrow>
          <h3 className="text-heading">Today</h3>
          <ul className="mt-3 flex flex-col">
            {agenda.map((a) => (
              <li
                key={a.time}
                className="grid grid-cols-[44px_32px_1fr] items-center gap-2 border-t border-line py-[10px] first:border-t-0"
              >
                <span className="text-body text-foreground-muted">{a.time}</span>
                <span className="flex h-[28px] w-[28px] items-center justify-center rounded-control bg-pale text-brand">
                  {a.icon === 'visit' ? (
                    <Calendar size={14} />
                  ) : a.icon === 'call' ? (
                    <Phone size={14} />
                  ) : (
                    <Landmark size={14} />
                  )}
                </span>
                <span>
                  <span className="block text-subheading">{a.title}</span>
                  <span className="block text-caption text-foreground-muted">{a.sub}</span>
                </span>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <div className="flex items-start justify-between">
            <div>
              <Eyebrow>Project to date</Eyebrow>
              <h3 className="text-heading">Cash in hand</h3>
            </div>
            <Link to="/finance/cash-flow">
              <Button className="h-[30px] px-[10px] text-caption">Money map</Button>
            </Link>
          </div>
          <div className="mt-3 text-[32px] leading-[38px] font-semibold">
            {inrShort(cash.cashInHand)}
          </div>
          <div className="text-caption text-foreground-muted">Invested + inflow − outflow</div>
          <hr className="my-3 border-line" />
          <div className="grid grid-cols-2 gap-3 text-body">
            <div>
              <div className="text-caption text-foreground-muted">Invested</div>
              <div className="text-subheading">{inrShort(cash.invested)}</div>
            </div>
            <div>
              <div className="text-caption text-foreground-muted">Inflow</div>
              <div className="text-subheading text-success">{inrShort(cash.inflow)}</div>
            </div>
            <div>
              <div className="text-caption text-foreground-muted">Outflow</div>
              <div className="text-subheading">{inrShort(cash.outflow)}</div>
            </div>
            <div>
              <div className="text-caption text-foreground-muted">Net this month</div>
              <div
                className={`text-subheading ${netThisMonth >= 0 ? 'text-success' : 'text-danger'}`}
              >
                {netThisMonth >= 0 ? '+' : '−'}
                {inrShort(Math.abs(netThisMonth))}
              </div>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <Card>
          <div className="flex items-start justify-between">
            <div>
              <Eyebrow>Inventory</Eyebrow>
              <h3 className="text-heading">Availability by tower</h3>
            </div>
            <Link to="/inventory">
              <Button className="h-[30px] px-[10px] text-caption">Elevations</Button>
            </Link>
          </div>
          <div className="mt-4 flex flex-col gap-3">
            {towers.map((t) => (
              <div
                key={t.tower}
                className="grid grid-cols-[64px_1fr_110px] items-center gap-3 text-body"
              >
                <span>Tower {t.tower}</span>
                <StackedBar
                  segments={[
                    { value: t.counts.registered, className: 'bg-lavender', label: 'Registered' },
                    { value: t.counts.booked, className: 'bg-teal', label: 'Booked' },
                    { value: t.counts.hold, className: 'bg-peach', label: 'On hold' },
                    { value: t.counts.open, className: 'bg-mint', label: 'Open for booking' },
                    {
                      value: t.counts.not_released,
                      className: 'bg-grid-off',
                      label: 'Not released',
                    },
                  ]}
                />
                <span className="text-right text-caption text-foreground-muted">
                  {t.counts.open} open · {t.flats} flats
                </span>
              </div>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-caption text-foreground-muted">
            {[
              ['bg-lavender', 'Registered'],
              ['bg-teal', 'Booked'],
              ['bg-peach', 'On hold'],
              ['bg-mint', 'Open for booking'],
              ['bg-grid-off', 'Not released'],
            ].map(([c, l]) => (
              <span key={l} className="flex items-center gap-[6px]">
                <span className={`h-[9px] w-[9px] rounded-full ${c}`} />
                {l}
              </span>
            ))}
          </div>
        </Card>

        <Card>
          <div className="flex items-start justify-between">
            <div>
              <Eyebrow>Finance</Eyebrow>
              <h3 className="text-heading">Collections to chase</h3>
            </div>
            <Link to="/finance/invoices">
              <Button className="h-[30px] px-[10px] text-caption">All invoices</Button>
            </Link>
          </div>
          <ul className="mt-2 flex flex-col">
            {chase.map((r) => (
              <li
                key={r.id}
                className="flex items-center gap-3 border-t border-line py-[10px] first:border-t-0"
              >
                <Avatar name={r.buyer} size={32} className="bg-pale text-brand" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-subheading">{r.buyer}</div>
                  <div className="truncate text-caption text-foreground-muted">
                    {r.unit} · {r.milestone}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-subheading">{inr(r.balance)}</div>
                  {r.status === 'Overdue' ? (
                    <Badge tone="danger">{r.daysLate} days late</Badge>
                  ) : (
                    <Badge tone="warning">Due {fmtDay(r.dueOn)}</Badge>
                  )}
                </div>
                <Remind row={r} />
              </li>
            ))}
            {chase.length === 0 && (
              <li className="py-6 text-center text-body text-foreground-muted">Nothing to chase</li>
            )}
          </ul>
        </Card>
      </div>

      <Modal
        open={share}
        onClose={() => setShare(false)}
        title="Share update"
        subtitle="A summary of today, ready to paste into a message."
        footer={
          <Button
            variant="primary"
            onClick={() => {
              void navigator.clipboard?.writeText(summary)
              toast('Summary copied')
            }}
          >
            Copy summary
          </Button>
        }
      >
        <p className="rounded-control border border-line bg-canvas p-3 text-body">{summary}</p>
      </Modal>
    </div>
  )
}
