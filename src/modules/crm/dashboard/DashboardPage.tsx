import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Calendar, ChevronDown, Phone, Send, Landmark } from 'lucide-react'
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  MenuItem,
  PageHeader,
  Popover,
  ProgressBar,
  StackedBar,
  useToast,
} from '@shared/components'
import LinkCard, { TileLink } from './LinkCard'
import { errorMessage } from '@shared/api/client'
import { findProjectId } from '@shared/api/projects'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { useSession } from '@shared/auth/session'
import { useProject } from '@shared/project/project'
import { fmtDay, fmtDayYear, inr, inrShort, pct } from '@shared/utils/format'
import { sendReminder } from '../finance/api'
import { loadDashboard, type Chase, type Dashboard, type Funnel } from './dashboardApi'

type ChannelGroup = 'all' | 'physical' | 'digital' | 'partners'
const GROUPS: { id: ChannelGroup; label: string; note: string }[] = [
  { id: 'all', label: 'All channels', note: 'all channels' },
  { id: 'physical', label: 'Physical marketing', note: 'physical marketing' },
  { id: 'digital', label: 'Digital marketing', note: 'digital marketing' },
  { id: 'partners', label: 'Channel partners', note: 'channel partners' },
]
const NO_FUNNEL: Funnel = { leads: 0, visits: 0, bookings: 0 }

/** Where each card opens. Every path is a route registered in src/app/App.tsx or its module router. */
const GO = {
  marketing: { to: '/marketing', page: 'Marketing' },
  inventory: { to: '/inventory', page: 'Inventory' },
  invoices: { to: '/finance/invoices', page: 'Invoices' },
  cashFlow: { to: '/finance/cash-flow', page: 'Cash flow' },
  sales: { to: '/sales/leads', page: 'Sales leads' },
}
const RECONCILIATION = '/finance/reconciliation'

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

function Remind({ row, projectId }: { row: Chase; projectId: string }) {
  const toast = useToast()
  const can = useCan('finance:invoice')
  if (!can) return null
  return (
    <Button
      className="relative z-10 h-[32px] px-[10px]"
      onClick={() =>
        void sendReminder(projectId, row.id).then(
          () => toast(`Reminder logged for ${row.buyer}`),
          (e: unknown) => toast(errorMessage(e)),
        )
      }
    >
      <Send size={12} className="mr-1" /> Remind
    </Button>
  )
}

function Header({ name, actions }: { name: string; actions?: ReactNode }) {
  const firstName = useSession()?.name.split(' ')[0] ?? 'there'
  return (
    <PageHeader
      eyebrow="Dashboard"
      title={`${greeting()}, ${firstName}`}
      subtitle={`Here is how ${name} is doing today.`}
      actions={actions}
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

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
const dayOf = (iso: string) => iso.slice(0, 10)

function Board({ projectId, name, d }: { projectId: string; name: string; d: Dashboard }) {
  const [group, setGroup] = useState<ChannelGroup>('all')
  const navigate = useNavigate()

  const { flats, money, cash, funnels, chase } = d
  const total = flats?.total ?? 0
  const sold = flats ? flats.counts.booked + flats.counts.registered : 0
  const soldPct = pct(sold, total)
  const collectedPct = money ? pct(money.received, money.invoiced) : 0
  const month = funnels?.all ?? NO_FUNNEL
  const leadToBooking = month.leads ? Number(((month.bookings / month.leads) * 100).toFixed(1)) : 0
  const shown = funnels?.[group] ?? NO_FUNNEL
  const picked = GROUPS.find((g) => g.id === group) ?? GROUPS[0]

  const agenda = useMemo(() => {
    const items: {
      when: string
      title: string
      sub: string
      icon: 'visit' | 'call' | 'bank'
      to: string
    }[] = []
    for (const v of d.visits ?? []) {
      items.push({
        when: dayOf(v.at) === d.today ? time(v.at) : `${fmtDay(dayOf(v.at))}`,
        title: 'Site visit',
        sub: `${v.who} · ${v.unit ? `flat ${v.unit}` : 'flat to be chosen'}${dayOf(v.at) === d.today ? '' : `, ${time(v.at)}`}`,
        icon: 'visit',
        to: GO.sales.to,
      })
    }
    const worst = chase[0]
    if (worst) {
      items.push({
        when: 'Today',
        title: 'Payment follow-up',
        sub: `${worst.buyer} · ${inr(worst.balance)}${worst.daysLate ? `, ${worst.daysLate} days overdue` : ''}`,
        icon: 'call',
        to: GO.invoices.to,
      })
    }
    if (d.toReview !== null && d.toReview > 0) {
      items.push({
        when: 'Today',
        title: 'Reconcile escrow',
        sub: `${d.toReview} statement lines to review`,
        icon: 'bank',
        to: RECONCILIATION,
      })
    }
    return items
  }, [d.visits, d.today, d.toReview, chase])

  const bars = [
    { label: 'Leads', value: shown.leads, note: picked.note },
    {
      label: 'Site visits',
      value: shown.visits,
      note: `${pct(shown.visits, shown.leads, 1)}% of leads`,
    },
    {
      label: 'Bookings',
      value: shown.bookings,
      note: `${pct(shown.bookings, shown.visits, 0)}% of visits`,
    },
  ]

  const tile = (
    label: string,
    value: string,
    bar: number,
    note: string,
    color: string,
    go: { to: string; page: string },
  ) => (
    <TileLink to={go.to} page={go.page}>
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
    </TileLink>
  )

  return (
    <div className="flex flex-col gap-4">
      <Header name={name} />

      <section className="grid gap-6 rounded-card bg-navy p-6 text-white lg:grid-cols-[1.1fr_1fr]">
        <div>
          <div className="text-eyebrow uppercase text-white/60">
            {name} · {weekday(d.today)} {fmtDayYear(d.today).toUpperCase()}
          </div>
          <h2 className="mt-2 text-[30px] leading-[36px] font-semibold">
            {flats ? `${soldPct}% sold` : 'Sales'}
            {money ? `, ${collectedPct}% collected.` : '.'}
          </h2>
          <p className="mt-2 max-w-[420px] text-body text-white/75">
            {flats ? `${sold} of ${total} flats are sold. ` : ''}
            {money
              ? `Of the ${inrShort(money.invoiced)} invoiced so far, ${inrShort(money.received)} is in the bank.`
              : ''}
          </p>
        </div>
        <div className="grid gap-4 self-center sm:grid-cols-3">
          {flats &&
            tile(
              'Flats sold',
              `${sold} / ${total}`,
              soldPct,
              `${flats.counts.open + flats.counts.not_released + flats.counts.hold} unsold, ${flats.counts.open} open`,
              'bg-brand',
              GO.inventory,
            )}
          {money &&
            tile(
              'Collected',
              `${collectedPct}%`,
              collectedPct,
              `${inrShort(money.pending)} pending`,
              'bg-mint',
              GO.invoices,
            )}
          {funnels &&
            tile(
              'Lead to booking',
              `${leadToBooking}%`,
              leadToBooking * 4,
              `${month.bookings} of ${month.leads} this month`,
              'bg-peach',
              GO.marketing,
            )}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <LinkCard {...GO.marketing}>
          <div className="flex items-start justify-between">
            <div>
              <Eyebrow>This month</Eyebrow>
              <h3 className="text-heading">Lead to booking</h3>
            </div>
            {/* Above the card link, and above the other cards' controls while its menu is open. */}
            <div className="relative z-20">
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
                  </>
                )}
              </Popover>
            </div>
          </div>
          {funnels ? (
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
          ) : (
            <p className="mt-4 text-body text-foreground-muted">
              Marketing numbers are not available to your role.
            </p>
          )}
        </LinkCard>

        <LinkCard {...GO.sales}>
          <Eyebrow>Your day</Eyebrow>
          <h3 className="text-heading">Coming up</h3>
          <ul className="mt-3 flex flex-col" aria-label="Coming up">
            {agenda.map((a, i) => (
              <li
                key={`${a.title}-${i}`}
                className="grid grid-cols-[52px_32px_1fr] items-center gap-2 border-t border-line py-[10px] first:border-t-0"
              >
                <span className="text-body text-foreground-muted">{a.when}</span>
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
                  <Link
                    to={a.to}
                    className="relative z-10 block w-fit text-subheading hover:text-brand hover:underline focus-visible:outline-2 focus-visible:outline-brand"
                  >
                    {a.title}
                  </Link>
                  <span className="block text-caption text-foreground-muted">{a.sub}</span>
                </span>
              </li>
            ))}
            {agenda.length === 0 && (
              <li className="py-6 text-center text-body text-foreground-muted">Nothing planned</li>
            )}
          </ul>
        </LinkCard>

        <LinkCard {...GO.cashFlow}>
          <div className="flex items-start justify-between">
            <div>
              <Eyebrow>Project to date</Eyebrow>
              <h3 className="text-heading">Cash in hand</h3>
            </div>
            <Button
              className="relative z-10 h-[30px] px-[10px] text-caption"
              onClick={() => navigate(GO.cashFlow.to)}
            >
              Money map
            </Button>
          </div>
          {cash ? (
            <>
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
                    className={`text-subheading ${cash.netThisMonth >= 0 ? 'text-success' : 'text-danger'}`}
                  >
                    {cash.netThisMonth >= 0 ? '+' : '−'}
                    {inrShort(Math.abs(cash.netThisMonth))}
                  </div>
                </div>
              </div>
            </>
          ) : (
            <p className="mt-3 text-body text-foreground-muted">
              Finance numbers are not available to your role.
            </p>
          )}
        </LinkCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <LinkCard {...GO.inventory}>
          <div className="flex items-start justify-between">
            <div>
              <Eyebrow>Inventory</Eyebrow>
              <h3 className="text-heading">Availability by tower</h3>
            </div>
            <Button
              className="relative z-10 h-[30px] px-[10px] text-caption"
              onClick={() => navigate(GO.inventory.to)}
            >
              Elevations
            </Button>
          </div>
          {flats ? (
            <div className="mt-4 flex flex-col gap-3">
              {flats.towers.map((t) => (
                <div
                  key={t.id}
                  className="grid grid-cols-[64px_1fr_110px] items-center gap-3 text-body"
                >
                  <span>Tower {t.name}</span>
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
              {flats.towers.length === 0 && (
                <p className="text-body text-foreground-muted">No towers yet.</p>
              )}
            </div>
          ) : (
            <p className="mt-4 text-body text-foreground-muted">
              Inventory is not available to your role.
            </p>
          )}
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
        </LinkCard>

        <LinkCard {...GO.invoices}>
          <div className="flex items-start justify-between">
            <div>
              <Eyebrow>Finance</Eyebrow>
              <h3 className="text-heading">Collections to chase</h3>
            </div>
            <Button
              className="relative z-10 h-[30px] px-[10px] text-caption"
              onClick={() => navigate(GO.invoices.to)}
            >
              All invoices
            </Button>
          </div>
          <ul className="mt-2 flex flex-col" aria-label="Collections to chase">
            {chase.map((r) => (
              <li
                key={r.id}
                className="flex items-center gap-3 border-t border-line py-[10px] first:border-t-0"
              >
                <Avatar name={r.buyer} size={32} className="bg-pale text-brand" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-subheading">{r.buyer}</div>
                  <div className="truncate text-caption text-foreground-muted">
                    Booking {r.booking} · {r.milestone ?? 'Invoice'}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-subheading">{inr(r.balance)}</div>
                  {r.overdue ? (
                    <Badge tone="danger">{r.daysLate} days late</Badge>
                  ) : (
                    <Badge tone="warning">Due {fmtDay(r.dueOn)}</Badge>
                  )}
                </div>
                <Remind row={r} projectId={projectId} />
              </li>
            ))}
            {chase.length === 0 && (
              <li className="py-6 text-center text-body text-foreground-muted">Nothing to chase</li>
            )}
          </ul>
        </LinkCard>
      </div>
    </div>
  )
}
