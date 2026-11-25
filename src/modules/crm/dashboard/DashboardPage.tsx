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
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  IconTile,
  MenuItem,
  PageHeader,
  PageLink,
  Popover,
  useToast,
  type IconTone,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { findProjectId } from '@shared/api/projects'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { useSession } from '@shared/auth/session'
import { useHeaderLine } from '@shared/layout/useHeaderLine'
import { useProject } from '@shared/project/project'
import { cn } from '@shared/utils/cn'
import { fmtDay, inr, inrShort, pct } from '@shared/utils/format'
import { sendReminder } from '../finance/api'
import {
  loadDashboard,
  type ChannelGroup,
  type Chase,
  type Dashboard,
  type Funnel as FunnelCounts,
} from './dashboardApi'
import { STATUS_FILL, STATUS_ORDER, UNIT_STATUS_LABEL } from './chartColors'
import { AgingBar, CashBridge, Funnel, Skyline, StatusDonut, StatusLegend } from './charts'

type Group = 'all' | ChannelGroup
const GROUPS: { id: Group; label: string; note: string }[] = [
  { id: 'all', label: 'All channels', note: 'all channels' },
  { id: 'physical', label: 'Physical marketing', note: 'physical marketing' },
  { id: 'digital', label: 'Digital marketing', note: 'digital marketing' },
  { id: 'partners', label: 'Channel partners', note: 'channel partners' },
]
const NO_FUNNEL: FunnelCounts = { leads: 0, visits: 0, bookings: 0 }

/** Where each "go to" link opens. Every path is a route registered in src/app/App.tsx. */
const GO = {
  marketing: '/marketing',
  inventory: '/inventory',
  invoices: '/finance/invoices',
  cashFlow: '/finance/cash-flow',
  sales: '/sales/leads',
  reconciliation: '/finance/reconciliation',
}

const greeting = () => {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
const dayOf = (iso: string) => iso.slice(0, 10)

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

/** What stands in for a card whose numbers the person may not see. */
function NotAvailable({ children }: { children: ReactNode }) {
  return <p className="mt-4 text-body text-foreground-muted">{children}</p>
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
        <polygon points="17,17.5 24,14 30,17 23,20.5" fill="var(--color-pale)" />
        <polygon points="23,20.5 30,17 30,24 23,27.5" fill="url(#b3d-right)" />
        <polygon points="17,17.5 23,20.5 23,27.5 17,24.5" fill="url(#b3d-left)" />
        <polygon points="5,7 12,3.5 19,7 12,10.5" fill="#ffffff" />
        <polygon points="5,7 12,10.5 12,29 5,25.5" fill="url(#b3d-left)" />
        <polygon points="12,10.5 19,7 19,25.5 12,29" fill="url(#b3d-right)" />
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

function Remind({ row, projectId }: { row: Chase; projectId: string }) {
  const toast = useToast()
  const can = useCan('finance:invoice')
  if (!can) return null
  return (
    <Button
      className="h-[32px] px-[12px] text-caption"
      onClick={() =>
        void sendReminder(projectId, row.id).then(
          () => toast(`Reminder logged for ${row.buyer}`),
          (e: unknown) => toast(errorMessage(e)),
        )
      }
    >
      <Send size={12} className="mr-[6px]" /> Remind
    </Button>
  )
}

function Header({ name }: { name: string }) {
  const firstName = useSession()?.name.split(' ')[0] ?? 'there'
  const headerLine = useHeaderLine('Project overview')
  return (
    <PageHeader
      eyebrow={headerLine}
      title={`${greeting()}, ${firstName}`}
      subtitle={`Here is how ${name} is doing today.`}
    />
  )
}

export default function DashboardPage() {
  const project = useProject()
  // Keyed by project so switching projects starts a fresh load.
  return <Loader key={project.id} name={project.name} />
}

function Loader({ name }: { name: string }) {
  const found = useAsync(`project:${name}`, () => findProjectId(name))
  if (found.data) return <DashboardView projectId={found.data} name={name} />
  return (
    <div className="flex flex-col gap-4">
      <Header name={name} />
      {found.error ? (
        <EmptyState title="Could not load the dashboard" description={errorMessage(found.error)} />
      ) : found.loading ? (
        <Card>
          <p role="status" className="text-body text-foreground-muted">
            Loading the dashboard…
          </p>
        </Card>
      ) : (
        <EmptyState
          title={`${name} is not set up in the backend yet`}
          description="Ask an administrator to create the project, then its numbers show up here."
        />
      )}
    </div>
  )
}

function DashboardView({ projectId, name }: { projectId: string; name: string }) {
  const loaded = useAsync(`dashboard:${projectId}`, () => loadDashboard(projectId))
  if (loaded.data) return <Board projectId={projectId} name={name} d={loaded.data} />
  return (
    <div className="flex flex-col gap-4">
      <Header name={name} />
      {loaded.error ? (
        <EmptyState title="Could not load the dashboard" description={errorMessage(loaded.error)} />
      ) : (
        <Card>
          <p role="status" className="text-body text-foreground-muted">
            Loading the dashboard…
          </p>
        </Card>
      )}
    </div>
  )
}

function Board({ projectId, name, d }: { projectId: string; name: string; d: Dashboard }) {
  const [group, setGroup] = useState<Group>('all')
  // tower whose row in "Tower absorption" is hovered; raised in the skyline
  const [absTower, setAbsTower] = useState<string | null>(null)
  const navigate = useNavigate()
  const firstName = useSession()?.name.split(' ')[0] ?? 'there'
  const headerLine = useHeaderLine('Project overview')

  const { flats, money, cash, funnels, chase } = d
  const total = flats?.total ?? 0
  const counts = flats?.counts
  const sold = flats ? flats.counts.booked + flats.counts.registered : 0
  const soldPct = pct(sold, total)
  const collectedPct = money ? pct(money.received, money.invoiced) : 0
  const month = funnels?.all ?? NO_FUNNEL
  const leadToBooking = month.leads ? Number(((month.bookings / month.leads) * 100).toFixed(1)) : 0
  const shown = funnels?.[group] ?? NO_FUNNEL
  const picked = GROUPS.find((g) => g.id === group) ?? GROUPS[0]
  const topChannels = (funnels?.channels ?? [])
    .filter((c) => group === 'all' || c.group === group)
    .sort((a, b) => b.leads - a.leads)
    .slice(0, 4)
  const topMax = Math.max(1, ...topChannels.map((c) => c.leads))

  const agenda = useMemo(() => {
    const items: {
      when: string
      title: string
      sub: string
      icon: keyof typeof AGENDA_ICON
      to: string
    }[] = []
    for (const v of d.visits ?? []) {
      items.push({
        when: dayOf(v.at) === d.today ? time(v.at) : `${fmtDay(dayOf(v.at))}`,
        title: 'Site visit',
        sub: `${v.who} · ${v.unit ? `flat ${v.unit}` : 'flat to be chosen'}${dayOf(v.at) === d.today ? '' : `, ${time(v.at)}`}`,
        icon: 'visit',
        to: GO.sales,
      })
    }
    const worst = chase[0]
    if (worst) {
      items.push({
        when: 'Today',
        title: 'Payment follow-up',
        sub: `${worst.buyer} · ${inr(worst.balance)}${worst.daysLate ? `, ${worst.daysLate} days overdue` : ''}`,
        icon: 'call',
        to: GO.invoices,
      })
    }
    if (d.toReview !== null && d.toReview > 0) {
      items.push({
        when: 'Today',
        title: 'Reconcile escrow',
        sub: `${d.toReview} statement lines to review`,
        icon: 'bank',
        to: GO.reconciliation,
      })
    }
    return items
  }, [d.visits, d.today, d.toReview, chase])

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
  const title = !money
    ? salesLine
    : money.overdueCount > 0
      ? `${salesLine}, receivables need follow-up`
      : `${salesLine} and collections are current`

  const attention = [
    ...(money && money.overdueCount > 0
      ? ([[ReceiptText, `${money.overdueCount} invoices past due`, GO.invoices, 'amber']] as const)
      : []),
    ...(d.toReview
      ? ([
          [Landmark, `${d.toReview} bank entries to reconcile`, GO.reconciliation, 'slate'],
        ] as const)
      : []),
    ...(counts && counts.hold > 0
      ? ([[Building2, `${counts.hold} units on hold`, GO.inventory, 'amber']] as const)
      : []),
  ]

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={headerLine}
        title={title}
        subtitle={`${greeting()}, ${firstName}. Here is where ${name} stands today.`}
        kpis={[
          ...(flats
            ? [
                {
                  label: 'Units sold',
                  icon: Building2,
                  value: String(sold),
                  suffix: `/ ${total}`,
                  note: `${((sold / Math.max(1, total)) * 100).toFixed(1)}% sold · ${total - sold} remaining`,
                  progress: soldPct,
                  tone: 'var(--color-brand)',
                },
              ]
            : []),
          ...(money
            ? [
                {
                  label: 'Collections',
                  icon: Wallet,
                  value: `${collectedPct}%`,
                  note: `${inrShort(money.pending)} pending`,
                  progress: collectedPct,
                  tone: 'var(--color-chart-booked)',
                },
              ]
            : []),
          ...(funnels
            ? [
                {
                  label: 'Conversion rate',
                  icon: Users,
                  value: `${leadToBooking}%`,
                  note: `${month.bookings} of ${month.leads} leads this month`,
                  progress: leadToBooking,
                  tone: 'var(--color-chart-registered)',
                },
              ]
            : []),
        ]}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <section
          aria-label="Inventory position"
          className="panel-soft relative overflow-hidden rounded-[22px] p-5 sm:px-6 sm:py-5 lg:col-span-2 xl:col-span-1"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <Building3D />
              <div className="min-w-0">
                <h2 className="text-heading">Inventory position</h2>
                {flats && counts && (
                  <p className="mt-[2px] flex flex-wrap items-center gap-x-2 text-caption text-foreground-muted">
                    <span>{total} units</span>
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
                )}
              </div>
            </div>
            <PageLink to={GO.inventory}>Open inventory</PageLink>
          </div>

          {flats ? (
            <div className="mt-4 flex flex-col gap-4">
              <div className="glass order-last rounded-[16px] px-4 py-3">
                <div className="flex items-baseline justify-between">
                  <h3 className="text-subheading">Tower absorption</h3>
                  <span className="text-tag font-normal text-foreground-muted">Units sold</span>
                </div>
                <ul className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-3 sm:gap-3">
                  {flats.towers.map((t) => {
                    const towerSold = t.counts.booked + t.counts.registered
                    const share = pct(towerSold, t.flats)
                    return (
                      <li
                        key={t.id}
                        onMouseEnter={() => setAbsTower(t.name)}
                        onMouseLeave={() => setAbsTower(null)}
                        className={cn(
                          '-mx-2 rounded-[10px] px-2 py-[6px] transition-colors duration-200',
                          absTower === t.name && 'bg-hover ring-1 ring-line',
                        )}
                      >
                        <div className="flex items-baseline justify-between text-caption">
                          <span className="font-medium text-foreground-body">Tower {t.name}</span>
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
                {flats.towers.length === 0 && (
                  <p className="mt-2 text-body text-foreground-muted">No towers yet.</p>
                )}
              </div>

              {flats.units && flats.units.length > 0 && (
                <figure className="flex flex-col items-center gap-3">
                  <Skyline
                    units={flats.units}
                    onOpen={(number) =>
                      navigate(`${GO.inventory}?unit=${encodeURIComponent(number)}`)
                    }
                    highlightTower={absTower}
                  />
                  <StatusLegend className="justify-center text-foreground-body" />
                  <figcaption className="sr-only">
                    Each cell is one flat; colour shows its status. Hover a cell for the flat
                    number.
                  </figcaption>
                </figure>
              )}
            </div>
          ) : (
            <NotAvailable>Inventory is not available to your role.</NotAvailable>
          )}
        </section>

        <Card className="flex flex-col">
          <CardHead
            title="Cash position"
            description="Capital and collections, less expenditure"
            icon={Wallet}
            action={<PageLink to={GO.cashFlow}>Open cash flow</PageLink>}
          />
          {cash ? (
            <>
              <div className="mt-4 flex items-end justify-between gap-3">
                <div className="text-stat tabular-nums text-foreground-ink">
                  {inrShort(cash.cashInHand)}
                </div>
                <div className="text-right">
                  <div className="text-tag font-normal text-foreground-muted">
                    Net movement, MTD
                  </div>
                  <div
                    className={cn(
                      'mt-[2px] inline-flex items-center rounded-full px-[10px] py-[3px] text-caption font-semibold tabular-nums',
                      cash.netThisMonth >= 0
                        ? 'bg-success-soft text-success'
                        : 'bg-danger-soft text-danger',
                    )}
                  >
                    {cash.netThisMonth >= 0 ? '+' : '−'}
                    {inrShort(Math.abs(cash.netThisMonth))}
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
              {money && (
                <dl className="mt-auto grid grid-cols-2 gap-3 border-t border-line pt-3">
                  <div>
                    <dt className="text-caption text-foreground-muted">
                      Receivable, open invoices
                    </dt>
                    <dd className="text-subheading tabular-nums text-foreground-ink">
                      {inrShort(money.pending)}
                    </dd>
                  </div>
                  <div className="text-right">
                    <dt className="text-caption text-foreground-muted">Projected cash</dt>
                    <dd className="text-subheading tabular-nums text-foreground-ink">
                      {inrShort(cash.cashInHand + money.pending)}
                    </dd>
                  </div>
                </dl>
              )}
            </>
          ) : (
            <NotAvailable>Finance numbers are not available to your role.</NotAvailable>
          )}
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
          <ol aria-label="Coming up" className="mt-3 flex flex-col gap-[6px]">
            {agenda.map((a, i) => (
              <li
                key={`${a.title}-${i}`}
                className="grid grid-cols-[52px_32px_minmax(0,1fr)_auto] items-center gap-3 rounded-[12px] border border-line px-3 py-[7px] transition-colors hover:bg-hover"
              >
                <span className="text-subheading tabular-nums text-foreground-ink">{a.when}</span>
                <IconTile icon={AGENDA_ICON[a.icon].icon} tone={AGENDA_ICON[a.icon].tone} />
                <span className="min-w-0">
                  <Link
                    to={a.to}
                    className="block truncate text-subheading hover:text-brand hover:underline"
                  >
                    {a.title}
                  </Link>
                  <span className="mt-[2px] block truncate text-caption text-foreground-muted">
                    {a.sub}
                  </span>
                </span>
                <span className="rounded-full bg-pale px-[9px] py-[2px] text-tag text-brand xl:hidden 2xl:inline">
                  {AGENDA_TAG[a.icon]}
                </span>
              </li>
            ))}
            {agenda.length === 0 && (
              <li className="py-6 text-center text-body text-foreground-muted">Nothing planned</li>
            )}
          </ol>
          {attention.length > 0 && (
            <div className="mt-auto pt-4">
              <div className="mb-2 text-caption font-medium text-foreground-muted">
                Also needs attention
              </div>
              <ul className="flex flex-col gap-[6px]">
                {attention.map(([Icon, text, to, tone]) => (
                  <li key={to}>
                    <Link
                      to={to}
                      className="flex items-center gap-3 rounded-[10px] px-2 py-[6px] text-body text-foreground-body transition-colors hover:bg-hover hover:text-foreground-ink"
                    >
                      <IconTile icon={Icon} size="sm" tone={tone} />
                      <span className="min-w-0 flex-1 truncate">{text}</span>
                      <ArrowUpRight size={13} className="shrink-0 text-foreground-muted" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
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
                        navigate(GO.marketing)
                      }}
                    >
                      Open channel performance
                    </MenuItem>
                  </>
                )}
              </Popover>
            }
          />
          {funnels ? (
            <div className="mt-5 grid flex-1 grid-cols-1 gap-6 sm:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
              <div className="flex flex-col">
                <Funnel stages={stages} />
              </div>
              <div className="sm:border-l sm:border-line sm:pl-6">
                <div className="mb-1 text-caption font-medium text-foreground-muted">
                  Top channels · {picked.note}
                </div>
                <ul className="flex flex-col">
                  {topChannels.map((c) => (
                    <li key={c.id} className="border-b border-line py-[8px] last:border-b-0">
                      <div className="flex items-baseline justify-between gap-2">
                        <Link
                          to={`${GO.marketing}/channels/${c.id}`}
                          className="truncate text-subheading text-foreground-ink hover:text-brand"
                        >
                          {c.name}
                        </Link>
                        <span className="shrink-0 text-caption text-foreground-muted">
                          <b className="font-semibold text-foreground-ink">{c.bookings}</b> booked
                        </span>
                      </div>
                      <div className="mt-[5px] h-[4px] overflow-hidden rounded-full bg-neutral-soft">
                        <div
                          className="h-full rounded-full bg-brand"
                          style={{ width: `${(c.leads / topMax) * 100}%` }}
                        />
                      </div>
                      <div className="mt-[3px] text-tag font-normal text-foreground-muted">
                        {c.leads} enquiries · {c.visits} site visits
                      </div>
                    </li>
                  ))}
                  {topChannels.length === 0 && (
                    <li className="py-3 text-body text-foreground-muted">No channels here yet.</li>
                  )}
                </ul>
              </div>
            </div>
          ) : (
            <NotAvailable>Marketing numbers are not available to your role.</NotAvailable>
          )}
        </Card>

        <Card className="flex flex-col">
          <CardHead
            title="Unit availability"
            icon={Building2}
            description={`All ${total} units by sales status`}
            action={<PageLink to={GO.inventory}>Open inventory</PageLink>}
          />
          {flats && counts ? (
            <>
              <div className="mt-5 flex items-center gap-6">
                <StatusDonut counts={counts} total={total} />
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
                        {pct(counts[s], total)}%
                      </span>
                      <span className="w-[32px] text-right font-semibold tabular-nums text-foreground-ink">
                        {counts[s]}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              {flats.stock.length > 0 && (
                <div className="mt-auto border-t border-line pt-4">
                  <div className="mb-2 text-caption font-medium text-foreground-muted">
                    Open stock by type
                  </div>
                  <ul className="flex flex-col gap-3">
                    {flats.stock.map((r) => (
                      <li key={r.type}>
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-subheading text-foreground-ink">{r.type}</span>
                          <span className="text-caption text-foreground-muted">
                            <b className="font-semibold text-foreground-ink">{r.open}</b> of{' '}
                            {r.total} open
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
              )}
            </>
          ) : (
            <NotAvailable>Inventory is not available to your role.</NotAvailable>
          )}
        </Card>
      </div>

      <Card padded={false} className="overflow-hidden">
        <div className="p-card pb-2">
          <CardHead
            title="Collections to chase"
            icon={ReceiptText}
            description={
              money
                ? `${money.overdueCount} invoices past due · ${inrShort(money.overdue)} outstanding`
                : undefined
            }
            action={<PageLink to={GO.invoices}>All invoices</PageLink>}
          />
        </div>
        <div className="hidden grid-cols-[36px_minmax(0,1fr)_140px_160px_130px] gap-4 border-y border-line bg-canvas px-card py-2 text-label text-foreground-muted sm:grid">
          <span />
          <span>Buyer · booking · milestone</span>
          <span className="text-right">Balance due</span>
          <span className="text-right">Status</span>
          <span />
        </div>
        <ul aria-label="Collections to chase" className="flex flex-col">
          {chase.map((r) => (
            <li
              key={r.id}
              className="grid grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-4 border-t border-line px-card py-3 first:border-t-0 sm:grid-cols-[36px_minmax(0,1fr)_140px_160px_130px]"
            >
              <Avatar name={r.buyer} size={34} className="bg-pale text-brand" />
              <div className="min-w-0">
                <div className="truncate text-subheading">{r.buyer}</div>
                <div className="truncate text-caption text-foreground-muted">
                  Booking {r.booking}
                  {r.milestone ? ` · ${r.milestone}` : ''}
                </div>
              </div>
              <div className="text-right text-subheading tabular-nums">{inr(r.balance)}</div>
              <div className="hidden flex-col items-end gap-[6px] sm:flex">
                {r.overdue ? (
                  <Badge tone="danger">{r.daysLate} days late</Badge>
                ) : (
                  <Badge tone="warning">Due {fmtDay(r.dueOn)}</Badge>
                )}
                {r.daysLate > 0 && <AgingBar days={r.daysLate} />}
              </div>
              <div className="hidden justify-end sm:flex">
                <Remind row={r} projectId={projectId} />
              </div>
            </li>
          ))}
          {chase.length === 0 && (
            <li className="py-8 text-center text-body text-foreground-muted">
              {money
                ? 'No receivables outstanding'
                : 'Finance numbers are not available to your role.'}
            </li>
          )}
        </ul>
      </Card>
    </div>
  )
}
