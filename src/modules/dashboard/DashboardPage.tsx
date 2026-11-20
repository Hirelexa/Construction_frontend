import { useMemo, useState, type ReactNode } from 'react'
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
  UNIT_STATUS_LABEL,
  type InvoiceView,
} from '@shared/data/selectors'
import { fmtDay, fmtDayYear, inrShort, pct, inr } from '@shared/utils/format'
import { useProject } from '@shared/project/project'
import { cn } from '@shared/utils/cn'
import { AgingBar, CashBridge, Funnel, Ring, Skyline, StatusDonut, StatusLegend } from './charts'
import { STATUS_FILL, STATUS_ORDER } from './chartColors'

type ChannelGroup = 'all' | 'physical' | 'digital'
const GROUPS: { id: ChannelGroup; label: string; note: string }[] = [
  { id: 'all', label: 'All channels', note: 'all channels' },
  { id: 'physical', label: 'Physical marketing', note: 'physical marketing' },
  { id: 'digital', label: 'Digital marketing', note: 'digital marketing' },
]

const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })

/** Shared card header so every card's eyebrow, title and action sit on the same lines. */
function CardHead({
  eyebrow,
  title,
  action,
}: {
  eyebrow: string
  title: string
  action?: ReactNode
}) {
  return (
    <div className="flex min-h-[44px] items-start justify-between gap-3">
      <div>
        <div className="text-eyebrow uppercase text-foreground-muted">{eyebrow}</div>
        <h3 className="mt-[2px] text-heading text-foreground-ink">{title}</h3>
      </div>
      {action}
    </div>
  )
}

const smallBtn = 'h-[30px] px-[10px] text-caption'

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

  const tile = (label: string, value: number, note: string, color: string, scaleMax = 100) => (
    <Ring value={value} label={label} note={note} color={color} scaleMax={scaleMax} />
  )

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={`${project.name} · Project overview`}
        title="Welcome back, Praveena"
        subtitle={`Your summary of sales, collections and site activity for ${longDate(d.today)}.`}
        actions={
          <Button onClick={() => setShare(true)}>
            <Send size={14} className="mr-2" /> Share update
          </Button>
        }
      />

      <section
        aria-label="Project snapshot"
        className="relative overflow-hidden rounded-card border border-[#d6e6c8] bg-navy text-navy-ink"
      >
        {/* faint blueprint grid — the site-plan texture behind the snapshot */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.35]"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgb(79 138 54 / 0.12) 1px, transparent 1px), linear-gradient(to bottom, rgb(79 138 54 / 0.12) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
        />
        <div className="relative grid grid-cols-1 items-center gap-8 p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,430px)] lg:p-8">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/70 px-3 py-1 text-eyebrow uppercase text-navy-ink/70 ring-1 ring-navy-ink/10">
              <span className="h-[6px] w-[6px] rounded-full bg-brand" />
              Project snapshot · {project.name}
            </div>
            <h2 className="mt-3 text-[30px] leading-[36px] font-semibold tracking-[-0.02em]">
              {soldPct}% sold · {collectedPct}% collected
            </h2>
            <p className="mt-2 max-w-[460px] text-body text-navy-ink/75">
              {sold} of {d.units.length} flats are sold. Of the {inrShort(totals.invoiced)} invoiced
              since June, {inrShort(totals.received)} has been received.
            </p>
            <div className="mt-6 grid grid-cols-1 gap-4 rounded-card bg-white/60 p-4 ring-1 ring-white sm:grid-cols-3">
              {tile(
                'Flats sold',
                soldPct,
                `${sold} of ${d.units.length} · ${counts.open} open`,
                'var(--color-chart-registered)',
              )}
              {tile(
                'Collected',
                collectedPct,
                `${inrShort(totals.pending)} pending`,
                'var(--color-brand)',
              )}
              {tile(
                'Lead to booking',
                leadToBooking,
                `${month.bookings} of ${month.leads} this month`,
                'var(--color-chart-booked)',
                25,
              )}
            </div>
          </div>
          <figure className="flex flex-col items-center gap-3">
            <Skyline units={d.units} />
            <StatusLegend className="justify-center" />
            <figcaption className="sr-only">
              Each cell is one flat; colour shows its status. Hover a cell for the flat number.
            </figcaption>
          </figure>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="flex flex-col">
          <CardHead
            eyebrow="This month"
            title="Lead to booking"
            action={
              <Popover
                align="right"
                trigger={({ toggle }) => (
                  <Button className={smallBtn} onClick={toggle}>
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
            }
          />
          <div className="mt-4 flex flex-1 flex-col">
            <Funnel stages={bars.map(({ label, value, note }) => ({ label, value, note }))} />
          </div>
        </Card>

        <Card className="flex flex-col">
          <CardHead
            eyebrow="Your day"
            title="Today's schedule"
            action={
              <span className="rounded-full bg-pale px-[10px] py-[3px] text-tag text-brand">
                {agenda.length} items
              </span>
            }
          />
          <ol className="relative mt-3 flex flex-col">
            {/* the day's spine */}
            <span
              aria-hidden="true"
              className="absolute top-3 bottom-3 left-[61px] w-px bg-line-input"
            />
            {agenda.map((a) => (
              <li
                key={a.time}
                className="relative grid grid-cols-[46px_32px_minmax(0,1fr)] items-start gap-3 py-[10px]"
              >
                <span className="pt-[6px] text-caption font-semibold tabular-nums text-foreground-muted">
                  {a.time}
                </span>
                <span
                  className={cn(
                    'relative z-10 flex h-[32px] w-[32px] items-center justify-center rounded-full ring-4 ring-surface',
                    a.icon === 'call'
                      ? 'bg-warning-soft text-warning'
                      : a.icon === 'bank'
                        ? 'bg-info-soft text-info'
                        : 'bg-pale text-brand',
                  )}
                >
                  {a.icon === 'visit' ? (
                    <Calendar size={14} />
                  ) : a.icon === 'call' ? (
                    <Phone size={14} />
                  ) : (
                    <Landmark size={14} />
                  )}
                </span>
                <span className="min-w-0 rounded-control px-2 py-1 transition-colors hover:bg-hover">
                  <span className="block truncate text-subheading">{a.title}</span>
                  <span className="block truncate text-caption text-foreground-muted">{a.sub}</span>
                </span>
              </li>
            ))}
          </ol>
        </Card>

        <Card className="flex flex-col">
          <CardHead
            eyebrow="Project to date"
            title="Cash in hand"
            action={
              <Link to="/finance/cash-flow">
                <Button className={smallBtn}>Money map</Button>
              </Link>
            }
          />
          <div className="mt-3 flex items-end justify-between gap-3">
            <div>
              <div className="text-stat tabular-nums text-foreground-ink">
                {inrShort(cash.cashInHand)}
              </div>
              <div className="text-caption text-foreground-muted">Invested + inflow − outflow</div>
            </div>
            <div className="text-right">
              <div className="text-tag font-normal text-foreground-muted">Net this month</div>
              <div
                className={cn(
                  'inline-flex items-center rounded-full px-[10px] py-[3px] text-caption font-semibold tabular-nums',
                  netThisMonth >= 0 ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger',
                )}
              >
                {netThisMonth >= 0 ? '▲ +' : '▼ −'}
                {inrShort(Math.abs(netThisMonth))}
              </div>
            </div>
          </div>
          <div className="mt-auto pt-4">
            <CashBridge
              invested={cash.invested}
              inflow={cash.inflow}
              outflow={cash.outflow}
              cash={cash.cashInHand}
              fmt={(n) => inrShort(n)}
            />
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="flex flex-col">
          <CardHead
            eyebrow="Inventory"
            title="Availability by tower"
            action={
              <Link to="/inventory">
                <Button className={smallBtn}>Elevations</Button>
              </Link>
            }
          />
          <div className="mt-4 flex items-center gap-5">
            <StatusDonut counts={counts} total={d.units.length} />
            <ul className="flex min-w-0 flex-1 flex-col gap-[7px] text-caption">
              {STATUS_ORDER.map((s) => (
                <li key={s} className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="h-[10px] w-[10px] shrink-0 rounded-[3px] ring-1 ring-black/5"
                    style={{ background: STATUS_FILL[s] }}
                  />
                  <span className="min-w-0 flex-1 truncate text-foreground-body">
                    {UNIT_STATUS_LABEL[s]}
                  </span>
                  <span className="font-semibold tabular-nums text-foreground-ink">
                    {counts[s]}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-auto flex flex-col gap-3 border-t border-line pt-4">
            {towers.map((t) => (
              <div
                key={t.tower}
                className="grid grid-cols-[62px_minmax(0,1fr)_56px] items-center gap-3"
              >
                <span className="text-caption font-semibold text-foreground-ink">
                  Tower {t.tower}
                </span>
                <div
                  className="flex h-[10px] gap-[2px] overflow-hidden rounded-full"
                  role="img"
                  aria-label={`Tower ${t.tower}: ${STATUS_ORDER.map((s) => `${t.counts[s]} ${UNIT_STATUS_LABEL[s]}`).join(', ')}`}
                >
                  {STATUS_ORDER.filter((s) => t.counts[s] > 0).map((s) => (
                    <span
                      key={s}
                      title={`${UNIT_STATUS_LABEL[s]}: ${t.counts[s]}`}
                      style={{ flexGrow: t.counts[s], background: STATUS_FILL[s] }}
                    />
                  ))}
                </div>
                <span className="text-right text-tag font-normal tabular-nums text-foreground-muted">
                  {t.counts.open} open
                </span>
              </div>
            ))}
          </div>
        </Card>

        <Card className="flex flex-col lg:col-span-2">
          <CardHead
            eyebrow="Finance"
            title="Collections to chase"
            action={
              <Link to="/finance/invoices">
                <Button className={smallBtn}>All invoices</Button>
              </Link>
            }
          />
          <ul className="mt-3 flex flex-col">
            {chase.map((r) => (
              <li
                key={r.id}
                className="grid grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-3 border-t border-line py-3 first:border-t-0 first:pt-1 sm:grid-cols-[32px_minmax(0,1fr)_140px_120px_auto]"
              >
                <Avatar name={r.buyer} size={32} className="bg-pale text-brand" />
                <div className="min-w-0">
                  <div className="truncate text-subheading">{r.buyer}</div>
                  <div className="truncate text-caption text-foreground-muted">
                    {r.unit} · {r.milestone}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-subheading tabular-nums">{inr(r.balance)}</div>
                  <div className="sm:hidden">
                    {r.status === 'Overdue' ? (
                      <Badge tone="danger">{r.daysLate} days late</Badge>
                    ) : (
                      <Badge tone="warning">Due {fmtDay(r.dueOn)}</Badge>
                    )}
                  </div>
                </div>
                <div className="hidden flex-col items-end gap-[6px] sm:flex">
                  {r.status === 'Overdue' ? (
                    <Badge tone="danger">{r.daysLate} days late</Badge>
                  ) : (
                    <Badge tone="warning">Due {fmtDay(r.dueOn)}</Badge>
                  )}
                  {r.daysLate > 0 && <AgingBar days={r.daysLate} />}
                </div>
                <div className="hidden sm:block">
                  <Remind row={r} />
                </div>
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
