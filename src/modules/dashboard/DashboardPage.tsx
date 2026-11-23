import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowUpRight,
  Building2,
  CalendarDays,
  ChevronDown,
  Filter,
  Landmark,
  MapPin,
  PhoneCall,
  ReceiptText,
  Send,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import {
  Avatar,
  Badge,
  Button,
  Card,
  IconTile,
  MenuItem,
  PageHeader,
  Popover,
  useToast,
  type IconTone,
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
import { fmtDay, inrShort, pct, inr } from '@shared/utils/format'
import { useProject } from '@shared/project/project'
import { useHeaderLine } from '@shared/layout/useHeaderLine'
import { cn } from '@shared/utils/cn'
import { AgingBar, CashBridge, Funnel, Skyline, StatusDonut, StatusLegend } from './charts'
import { STATUS_FILL, STATUS_ORDER } from './chartColors'

type ChannelGroup = 'all' | 'physical' | 'digital'
const GROUPS: { id: ChannelGroup; label: string; note: string }[] = [
  { id: 'all', label: 'All channels', note: 'All channels' },
  { id: 'physical', label: 'Offline channels', note: 'Offline channels' },
  { id: 'digital', label: 'Digital channels', note: 'Digital channels' },
]

/** Card header: title with a one-line description underneath, optional action on the right. */
function CardHead({
  title,
  description,
  icon,
  action,
}: {
  title: string
  description?: string
  icon?: LucideIcon
  action?: ReactNode
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        {icon && <IconTile icon={icon} size="lg" />}
        <div className="min-w-0">
          <h3 className="text-heading text-foreground-ink">{title}</h3>
          {description && (
            <p className="mt-[3px] text-caption text-foreground-muted">{description}</p>
          )}
        </div>
      </div>
      {action}
    </div>
  )
}

/**
 * Isometric building mark for the Inventory position panel: a glass tower with a low wing,
 * lit from the left (bright left faces, deeper right faces), on a frosted tile.
 */
function Building3D() {
  return (
    <span
      aria-hidden="true"
      className="icon-tile icon-tile-brand flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[12px]"
    >
      <svg viewBox="0 0 32 32" className="building-3d h-[30px] w-[30px]">
        <defs>
          <linearGradient id="b3d-left" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" style={{ stopColor: 'var(--color-pale)' }} />
          </linearGradient>
          <linearGradient id="b3d-right" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--color-brand-light)' }} />
            <stop
              offset="1"
              style={{
                stopColor: 'color-mix(in srgb, var(--color-brand-light) 55%, var(--color-brand))',
              }}
            />
          </linearGradient>
        </defs>
        {/* low wing (behind, right) */}
        <polygon points="17,17.5 24,14 30,17 23,20.5" fill="var(--color-pale)" />
        <polygon points="23,20.5 30,17 30,24 23,27.5" fill="url(#b3d-right)" />
        <polygon points="17,17.5 23,20.5 23,27.5 17,24.5" fill="url(#b3d-left)" />
        {/* main tower */}
        <polygon points="5,7 12,3.5 19,7 12,10.5" fill="#ffffff" />
        <polygon points="5,7 12,10.5 12,29 5,25.5" fill="url(#b3d-left)" />
        <polygon points="12,10.5 19,7 19,25.5 12,29" fill="url(#b3d-right)" />
        {/* window bands */}
        {[13, 16.5, 20, 23.5].map((y) => (
          <g key={y}>
            <polygon
              points={`6.3,${y - 4.2} 10.7,${y - 2} 10.7,${y - 0.8} 6.3,${y - 3}`}
              fill="var(--color-brand)"
              fillOpacity="0.28"
            />
            <polygon
              points={`13.3,${y - 2} 17.7,${y - 4.2} 17.7,${y - 3} 13.3,${y - 0.8}`}
              fill="var(--color-brand-dark)"
              fillOpacity="0.35"
            />
          </g>
        ))}
      </svg>
    </span>
  )
}

/** Quiet text link used in card headers ("View cash flow ↗"). */
function HeadLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-caption font-medium text-brand transition-colors hover:bg-pale"
    >
      {children}
      <ArrowUpRight size={13} />
    </Link>
  )
}

const AGENDA_ICON: Record<'visit' | 'call' | 'bank', { icon: LucideIcon; tone: IconTone }> = {
  visit: { icon: MapPin, tone: 'brand' },
  call: { icon: PhoneCall, tone: 'amber' },
  bank: { icon: Landmark, tone: 'slate' },
}
const AGENDA_TAG: Record<keyof typeof AGENDA_ICON, string> = {
  visit: 'Sales',
  call: 'Collections',
  bank: 'Finance',
}

function Remind({ row }: { row: InvoiceView }) {
  const toast = useToast()
  return (
    <Button
      className="h-[32px] px-[12px] text-caption"
      onClick={() => toast(`Payment reminder sent to ${row.buyer}`)}
    >
      <Send size={12} className="mr-[6px]" /> Send reminder
    </Button>
  )
}

const greeting = () => {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

export default function DashboardPage() {
  const d = useDataset()
  const project = useProject()
  const navigate = useNavigate()
  const headerLine = useHeaderLine('Project overview')
  const [group, setGroup] = useState<ChannelGroup>('all')
  // tower whose row in "Tower absorption" is hovered; raised in the skyline
  const [absTower, setAbsTower] = useState<string | null>(null)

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
    return {
      counts,
      sold,
      totals,
      month,
      byGroup,
      cash,
      towers,
      chase,
      stats,
      recon: reconSummary(d),
    }
  }, [d])
  const { counts, sold, totals, month, byGroup, cash, towers, chase, stats, recon } = model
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
    const items: { time: string; title: string; sub: string; icon: keyof typeof AGENDA_ICON }[] = []
    if (visits[0])
      items.push({
        time: '10:30',
        title: 'Site visit',
        sub: `${visits[0].name} · Sample flat, Tower A`,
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
      title: 'Escrow reconciliation',
      sub: `${recon.toReview} bank entries pending review`,
      icon: 'bank',
    })
    return items
  }, [d.leads, chase, recon.toReview])

  // open stock per flat type, with the lowest total price among the open flats
  const openByType = (['2 BHK', '3 BHK'] as const).map((type) => {
    const all = d.units.filter((u) => u.type === type)
    const open = all.filter((u) => u.status === 'open')
    const prices = open.map((u) => u.saleable * u.rate + u.floorRise + u.viewCharge)
    return {
      type,
      total: all.length,
      open: open.length,
      from: prices.length ? Math.min(...prices) : 0,
    }
  })
  const picked = GROUPS.find((g) => g.id === group) ?? GROUPS[0]
  const topChannels = stats
    .filter(
      (s) =>
        group === 'all' ||
        (group === 'physical' ? s.channel.kind === 'offline' : s.channel.kind !== 'offline'),
    )
    .sort((a, b) => b.leads - a.leads)
    .slice(0, 4)
  const topMax = Math.max(1, ...topChannels.map((s) => s.leads))
  const shown = byGroup[group]
  const stages = [
    { label: 'Enquiries', value: shown.leads, note: picked.note },
    {
      label: 'Site visits',
      value: shown.visits,
      note: `${pct(shown.visits, shown.leads, 1)}% of enquiries`,
    },
    {
      label: 'Bookings',
      value: shown.bookings,
      note: `${pct(shown.bookings, shown.visits, 0)}% of visits`,
    },
  ]

  const salesLine = soldPct >= 50 ? 'Sales are strong' : 'Sales are steady'
  const title =
    totals.overdueCount > 0
      ? `${salesLine}, receivables need follow-up`
      : `${salesLine} and collections are current`

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={headerLine}
        title={title}
        subtitle={`${greeting()}, Praveena. Here is where ${project.name} stands today.`}
        kpis={[
          {
            label: 'Flats sold',
            value: `${sold}/${d.units.length}`,
            note: `${d.units.length - sold} unsold, ${counts.open} open`,
            progress: soldPct,
            tone: 'var(--color-chart-registered)',
          },
          {
            label: 'Collected',
            value: `${collectedPct}%`,
            note: `${inrShort(totals.pending)} pending`,
            progress: collectedPct,
            tone: 'var(--color-chart-open)',
          },
          {
            label: 'Lead to booking',
            value: `${leadToBooking}%`,
            note: `${month.bookings} of ${month.leads} this month`,
            // conversion is plotted on a 0-25% scale so small rates stay visible
            progress: (leadToBooking / 25) * 100,
            tone: 'var(--color-chart-hold)',
          },
        ]}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <section
          aria-label="Inventory position"
          className="panel-soft relative overflow-hidden rounded-[22px] p-5 lg:col-span-2 xl:col-span-1 sm:px-6 sm:py-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <Building3D />
              <div className="min-w-0">
                <h2 className="text-heading">Inventory position</h2>
                <p className="mt-[2px] flex flex-wrap items-center gap-x-2 text-caption text-foreground-muted">
                  <span>{d.units.length} units</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-[6px]">
                    <span className="h-[7px] w-[7px] rounded-full bg-[var(--color-chart-open)]" />
                    <b className="font-semibold text-foreground-ink">{counts.open}</b> open for
                    booking
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    <b className="font-semibold text-foreground-ink">{counts.hold}</b> on hold
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    <b className="font-semibold text-foreground-ink">{counts.not_released}</b> not
                    released
                  </span>
                </p>
              </div>
            </div>
            <Link
              to="/inventory"
              className="glass inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-[6px] text-caption font-medium whitespace-nowrap text-foreground-ink transition-colors hover:bg-hover"
            >
              Open inventory <ArrowUpRight size={13} />
            </Link>
          </div>

          <div className="mt-4 flex flex-col gap-4">
            <div className="glass order-last rounded-[16px] px-4 py-3">
              <div className="flex items-baseline justify-between">
                <h3 className="text-subheading">Tower absorption</h3>
                <span className="text-tag font-normal text-foreground-muted">Units sold</span>
              </div>
              <ul className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-3 sm:gap-3">
                {towers.map((t) => {
                  const towerSold = t.counts.booked + t.counts.registered
                  const share = pct(towerSold, t.flats)
                  return (
                    <li
                      key={t.tower}
                      onMouseEnter={() => setAbsTower(t.tower)}
                      onMouseLeave={() => setAbsTower(null)}
                      className={cn(
                        '-mx-2 rounded-[10px] px-2 py-[6px] transition-colors duration-200',
                        absTower === t.tower && 'bg-hover ring-1 ring-line',
                      )}
                    >
                      <div className="flex items-baseline justify-between text-caption">
                        <span className="font-medium text-foreground-body">Tower {t.tower}</span>
                        <span className="font-semibold tabular-nums">{share}%</span>
                      </div>
                      <div className="mt-[6px] h-[5px] overflow-hidden rounded-full bg-neutral-soft">
                        <div
                          className="h-full rounded-full bg-[linear-gradient(90deg,var(--color-brand),var(--color-brand-light))]"
                          style={{ width: `${share}%` }}
                        />
                      </div>
                      <div className="mt-[5px] text-tag font-normal text-foreground-muted">
                        {towerSold} of {t.flats} units · {t.counts.open} open
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>

            <figure className="flex flex-col items-center gap-3">
              <Skyline
                units={d.units}
                onOpen={(id) => navigate(`/inventory?unit=${encodeURIComponent(id)}`)}
                highlightTower={absTower}
              />
              <StatusLegend className="justify-center text-foreground-body" />
              <figcaption className="sr-only">
                Each cell is one flat; colour shows its status. Hover a cell for the flat number.
              </figcaption>
            </figure>
          </div>
        </section>

        <Card className="flex flex-col">
          <CardHead
            title="Cash position"
            description="Capital and collections, less expenditure"
            icon={Wallet}
            action={<HeadLink to="/finance/cash-flow">Cash flow</HeadLink>}
          />
          <div className="mt-4 flex items-end justify-between gap-3">
            <div className="text-stat tabular-nums text-foreground-ink">
              {inrShort(cash.cashInHand)}
            </div>
            <div className="text-right">
              <div className="text-tag font-normal text-foreground-muted">Net movement, MTD</div>
              <div
                className={cn(
                  'mt-[2px] inline-flex items-center rounded-full px-[10px] py-[3px] text-caption font-semibold tabular-nums',
                  netThisMonth >= 0 ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger',
                )}
              >
                {netThisMonth >= 0 ? '+' : '−'}
                {inrShort(Math.abs(netThisMonth))}
              </div>
            </div>
          </div>
          <div className="my-4 flex flex-1 items-center">
            <CashBridge
              invested={cash.invested}
              inflow={cash.inflow}
              outflow={cash.outflow}
              cash={cash.cashInHand}
              fmt={(n) => inrShort(n)}
            />
          </div>
          <dl className="mt-auto grid grid-cols-2 gap-3 border-t border-line pt-3">
            <div>
              <dt className="text-caption text-foreground-muted">Receivable, open invoices</dt>
              <dd className="text-subheading tabular-nums text-foreground-ink">
                {inrShort(cash.expected)}
              </dd>
            </div>
            <div className="text-right">
              <dt className="text-caption text-foreground-muted">Projected cash</dt>
              <dd className="text-subheading tabular-nums text-foreground-ink">
                {inrShort(cash.cashInHand + cash.expected)}
              </dd>
            </div>
          </dl>
        </Card>

        <Card className="flex flex-col">
          <CardHead
            title="Today's agenda"
            description="Site visits, follow-ups and finance tasks"
            icon={CalendarDays}
            action={
              <span className="rounded-full bg-neutral-soft px-[10px] py-[3px] text-tag text-foreground-body">
                {agenda.length} items
              </span>
            }
          />
          <ol className="mt-3 flex flex-col gap-[6px]">
            {agenda.map((a) => {
              return (
                <li
                  key={a.time}
                  className="grid grid-cols-[46px_32px_minmax(0,1fr)_auto] items-center gap-3 rounded-[12px] border border-line px-3 py-[7px] transition-colors hover:bg-hover"
                >
                  <span className="text-subheading tabular-nums text-foreground-ink">{a.time}</span>
                  <IconTile icon={AGENDA_ICON[a.icon].icon} tone={AGENDA_ICON[a.icon].tone} />
                  <span className="min-w-0">
                    <span className="block truncate text-subheading">{a.title}</span>
                    <span className="mt-[2px] block truncate text-caption text-foreground-muted">
                      {a.sub}
                    </span>
                  </span>
                  <span className="rounded-full bg-pale px-[9px] py-[2px] text-tag text-brand xl:hidden 2xl:inline">
                    {AGENDA_TAG[a.icon]}
                  </span>
                </li>
              )
            })}
          </ol>
          <div className="mt-auto pt-4">
            <div className="mb-2 text-caption font-medium text-foreground-muted">
              Also needs attention
            </div>
            <ul className="flex flex-col gap-[6px]">
              {(
                [
                  [
                    ReceiptText,
                    `${totals.overdueCount} invoices past due`,
                    '/finance/invoices',
                    'danger',
                  ],
                  [
                    Landmark,
                    `${recon.toReview} bank entries to reconcile`,
                    '/finance/reconciliation',
                    'slate',
                  ],
                  [Building2, `${counts.hold} units on hold`, '/inventory', 'amber'],
                ] as const
              ).map(([Icon, text, to, tone]) => (
                <li key={to}>
                  <Link
                    to={to}
                    className="flex items-center gap-3 rounded-[10px] px-2 py-[6px] text-body text-foreground-body transition-colors hover:bg-hover hover:text-foreground-ink"
                  >
                    <IconTile icon={Icon} size="sm" tone={tone === 'danger' ? 'amber' : tone} />
                    <span className="min-w-0 flex-1 truncate">{text}</span>
                    <ArrowUpRight size={13} className="shrink-0 text-foreground-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="flex flex-col">
          <CardHead
            title="Lead conversion"
            description="Enquiry to booking, month to date"
            icon={Filter}
            action={
              <Popover
                align="right"
                trigger={({ toggle }) => (
                  <Button className="h-[30px] px-[12px] text-caption" onClick={toggle}>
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
                      Open channel performance
                    </MenuItem>
                  </>
                )}
              </Popover>
            }
          />
          <div className="mt-5 grid flex-1 grid-cols-1 gap-6 sm:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
            <div className="flex flex-col">
              <Funnel stages={stages} />
            </div>
            <div className="sm:border-l sm:border-line sm:pl-6">
              <div className="mb-1 text-caption font-medium text-foreground-muted">
                Top channels · {picked.note.toLowerCase()}
              </div>
              <ul className="flex flex-col">
                {topChannels.map((s) => (
                  <li key={s.channel.id} className="border-b border-line py-[8px] last:border-b-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-subheading text-foreground-ink">
                        {s.channel.name}
                      </span>
                      <span className="shrink-0 text-caption text-foreground-muted">
                        <b className="font-semibold text-foreground-ink">{s.bookings}</b> booked
                      </span>
                    </div>
                    <div className="mt-[5px] h-[4px] overflow-hidden rounded-full bg-neutral-soft">
                      <div
                        className="h-full rounded-full bg-brand"
                        style={{ width: `${(s.leads / topMax) * 100}%` }}
                      />
                    </div>
                    <div className="mt-[3px] text-tag font-normal text-foreground-muted">
                      {s.leads} enquiries · {s.visits} site visits
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Card>

        <Card className="flex flex-col">
          <CardHead
            title="Unit availability"
            icon={Building2}
            description={`All ${d.units.length} units by sales status`}
            action={<HeadLink to="/inventory">Inventory</HeadLink>}
          />
          <div className="mt-5 flex items-center gap-6">
            <StatusDonut counts={counts} total={d.units.length} />
            <ul className="flex min-w-0 flex-1 flex-col gap-[9px] text-caption">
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
                  <span className="w-[38px] text-right tabular-nums text-foreground-muted">
                    {pct(counts[s], d.units.length)}%
                  </span>
                  <span className="w-[32px] text-right font-semibold tabular-nums text-foreground-ink">
                    {counts[s]}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-auto border-t border-line pt-4">
            <div className="mb-2 text-caption font-medium text-foreground-muted">
              Open stock by type
            </div>
            <ul className="flex flex-col gap-3">
              {openByType.map((r) => (
                <li key={r.type}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-subheading text-foreground-ink">{r.type}</span>
                    <span className="text-caption text-foreground-muted">
                      <b className="font-semibold text-foreground-ink">{r.open}</b> of {r.total}{' '}
                      open
                      {r.from ? ` · from ${inrShort(r.from)}` : ''}
                    </span>
                  </div>
                  <div className="mt-[6px] h-[6px] overflow-hidden rounded-full bg-neutral-soft">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${pct(r.open, r.total)}%`,
                        background: 'var(--color-chart-open)',
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </Card>
      </div>

      <Card padded={false} className="overflow-hidden">
        <div className="p-card pb-2">
          <CardHead
            title="Receivables follow-up"
            icon={ReceiptText}
            description={`${totals.overdueCount} invoices past due · ${inrShort(totals.overdue)} outstanding`}
            action={<HeadLink to="/finance/invoices">All receivables</HeadLink>}
          />
        </div>
        <div className="hidden grid-cols-[36px_minmax(0,1fr)_140px_160px_130px] gap-4 border-y border-line bg-canvas px-card py-2 text-label text-foreground-muted sm:grid">
          <span />
          <span>Buyer · unit · milestone</span>
          <span className="text-right">Balance due</span>
          <span className="text-right">Status</span>
          <span />
        </div>
        <ul className="flex flex-col">
          {chase.map((r) => (
            <li
              key={r.id}
              className="grid grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-4 border-t border-line px-card py-3 first:border-t-0 sm:grid-cols-[36px_minmax(0,1fr)_140px_160px_130px]"
            >
              <Avatar name={r.buyer} size={34} className="bg-pale text-brand" />
              <div className="min-w-0">
                <div className="truncate text-subheading">{r.buyer}</div>
                <div className="truncate text-caption text-foreground-muted">
                  {r.unit} · {r.milestone}
                </div>
              </div>
              <div className="text-right text-subheading tabular-nums">{inr(r.balance)}</div>
              <div className="hidden flex-col items-end gap-[6px] sm:flex">
                {r.status === 'Overdue' ? (
                  <Badge tone="danger">{r.daysLate} days overdue</Badge>
                ) : (
                  <Badge tone="warning">Due {fmtDay(r.dueOn)}</Badge>
                )}
                {r.daysLate > 0 && <AgingBar days={r.daysLate} />}
              </div>
              <div className="hidden justify-end sm:flex">
                <Remind row={r} />
              </div>
            </li>
          ))}
          {chase.length === 0 && (
            <li className="py-8 text-center text-body text-foreground-muted">
              No receivables outstanding
            </li>
          )}
        </ul>
      </Card>
    </div>
  )
}
