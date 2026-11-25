/**
 * The Dashboard's connection to the backend. Every figure comes from an endpoint that already
 * exists (units, invoices, cash flow, marketing, site visits, reconciliation); nothing is worked
 * out from a sample dataset. A part the person may not see (no permission) comes back as `null`,
 * and the page leaves it out, so one missing permission never blanks the whole page.
 */
import { ApiError } from '@shared/api/client'
import { allPages } from '@shared/api/projects'
import { authedFetch } from '@shared/auth/authedFetch'
import { loadSummary, rangeDates } from '../marketing/api'

const base = (projectId: string) => `/projects/${projectId}`

/** The answer, or null when the person is not allowed it (or it does not exist yet). */
async function soft<T>(work: Promise<T>): Promise<T | null> {
  try {
    return await work
  } catch (error) {
    if (error instanceof ApiError && [401, 403, 404].includes(error.status)) return null
    throw error
  }
}

export type UnitStatus = 'not_released' | 'open' | 'hold' | 'booked' | 'registered'
export type UnitCounts = Record<UnitStatus, number>
const EMPTY: UnitCounts = { not_released: 0, open: 0, hold: 0, booked: 0, registered: 0 }

type ApiStats = { total: number; rows: { key: string; count: number }[] }
const toCounts = (stats: ApiStats): UnitCounts => {
  const counts = { ...EMPTY }
  for (const r of stats.rows) if (r.key in counts) counts[r.key as UnitStatus] = r.count
  return counts
}

/** One flat, as the towers drawing and the open-stock list need it. */
export type SkyUnit = {
  id: string
  number: string
  /** the tower's name, e.g. "A" */
  tower: string
  floor: number
  /** position on the floor, from 1 */
  col: number
  status: UnitStatus
  type: string
  facing: string
  saleable: number
  price: number
}

export type StockByType = { type: string; total: number; open: number; from: number }

export type Flats = {
  total: number
  counts: UnitCounts
  towers: { id: string; name: string; flats: number; counts: UnitCounts }[]
  /** Every flat of the project; null when the person may not list them. */
  units: SkyUnit[] | null
  /** Open flats per flat type, with the lowest total price among the open ones. */
  stock: StockByType[]
}

type ApiGridUnit = {
  id: string
  number: string
  tower_id: string
  unit_type_id: string
  floor: number
  position: number
  facing: string
  status: UnitStatus
  saleable_area: string
  price: string
}

/** The flats grouped by type: how many there are, how many are open, and the cheapest open one. */
export function stockByType(units: readonly SkyUnit[]): StockByType[] {
  const rows = new Map<string, StockByType>()
  for (const u of units) {
    const row = rows.get(u.type) ?? { type: u.type, total: 0, open: 0, from: 0 }
    row.total += 1
    if (u.status === 'open') {
      row.open += 1
      row.from = row.from ? Math.min(row.from, u.price) : u.price
    }
    rows.set(u.type, row)
  }
  return [...rows.values()].sort((a, b) =>
    a.type.localeCompare(b.type, undefined, { numeric: true }),
  )
}

async function loadFlats(projectId: string): Promise<Flats | null> {
  const [all, structure, grid] = await Promise.all([
    soft(authedFetch<ApiStats>(`${base(projectId)}/units/stats?group_by=status`)),
    soft(
      authedFetch<{
        towers: { id: string; name: string }[]
        unit_types?: { id: string; name: string }[]
      }>(`${base(projectId)}/structure`),
    ),
    soft(allPages<ApiGridUnit>(`${base(projectId)}/units?view=grid`, 1000)),
  ])
  if (!all || !structure) return null
  const towers = await Promise.all(
    structure.towers.map(async (t) => {
      const stats = await authedFetch<ApiStats>(
        `${base(projectId)}/units/stats?group_by=status&tower_id=${t.id}`,
      )
      return { id: t.id, name: t.name, flats: stats.total, counts: toCounts(stats) }
    }),
  )
  const towerName = new Map(structure.towers.map((t) => [t.id, t.name]))
  const typeName = new Map((structure.unit_types ?? []).map((t) => [t.id, t.name]))
  const units: SkyUnit[] | null = grid
    ? grid.map((u) => ({
        id: u.id,
        number: u.number,
        tower: towerName.get(u.tower_id) ?? '',
        floor: u.floor,
        col: u.position,
        status: u.status,
        type: typeName.get(u.unit_type_id) ?? '',
        facing: u.facing,
        saleable: Number(u.saleable_area),
        price: Number(u.price),
      }))
    : null
  return {
    total: all.total,
    counts: toCounts(all),
    towers,
    units,
    stock: units ? stockByType(units) : [],
  }
}

export type Money = {
  invoiced: number
  received: number
  pending: number
  overdue: number
  count: number
  overdueCount: number
}

export type Chase = {
  id: string
  buyer: string
  booking: number
  milestone: string | null
  balance: number
  dueOn: string
  overdue: boolean
  daysLate: number
}

type ApiInvoice = {
  id: string
  billed_to_name: string
  booking_number: number
  milestone_name: string | null
  due_date: string
  balance: string
  status: 'open' | 'partly_paid' | 'paid' | 'overdue' | 'void'
}

const DAY = 86_400_000
const dayStart = (iso: string) => new Date(`${iso}T00:00:00`).getTime()
const isoOf = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

async function loadMoney(
  projectId: string,
  today: string,
): Promise<{ money: Money; chase: Chase[] } | null> {
  const [stats, open, overdue] = await Promise.all([
    soft(
      authedFetch<{
        invoiced: string
        received: string
        pending: string
        overdue: string
        invoice_count: number
        overdue_count: number
      }>(`${base(projectId)}/invoices/stats?status=all`),
    ),
    soft(authedFetch<{ items: ApiInvoice[] }>(`${base(projectId)}/invoices?status=open&limit=100`)),
    soft(
      authedFetch<{ items: ApiInvoice[] }>(`${base(projectId)}/invoices?status=overdue&limit=100`),
    ),
  ])
  if (!stats) return null
  const rows = [...(overdue?.items ?? []), ...(open?.items ?? [])]
    .filter((i) => Number(i.balance) > 0 && i.status !== 'void' && i.status !== 'paid')
    .map<Chase>((i) => ({
      id: i.id,
      buyer: i.billed_to_name,
      booking: i.booking_number,
      milestone: i.milestone_name,
      balance: Number(i.balance),
      dueOn: i.due_date,
      overdue: i.status === 'overdue',
      daysLate: Math.max(0, Math.round((dayStart(today) - dayStart(i.due_date)) / DAY)),
    }))
    // The most overdue first, then what falls due soonest.
    .sort((a, b) => Number(b.overdue) - Number(a.overdue) || a.dueOn.localeCompare(b.dueOn))
  return {
    money: {
      invoiced: Number(stats.invoiced),
      received: Number(stats.received),
      pending: Number(stats.pending),
      overdue: Number(stats.overdue),
      count: stats.invoice_count,
      overdueCount: stats.overdue_count,
    },
    chase: rows.slice(0, 6),
  }
}

export type Cash = {
  invested: number
  inflow: number
  outflow: number
  cashInHand: number
  netThisMonth: number
}

async function loadCash(projectId: string, today: string): Promise<Cash | null> {
  const c = await soft(
    authedFetch<{
      invested: string
      inflow: string
      outflow: string
      cash_in_hand: string
      series: { period: string; net: string }[]
    }>(`${base(projectId)}/cash-flow?granularity=month`),
  )
  if (!c) return null
  const current = c.series.find((p) => p.period === today.slice(0, 7))
  return {
    invested: Number(c.invested),
    inflow: Number(c.inflow),
    outflow: Number(c.outflow),
    cashInHand: Number(c.cash_in_hand),
    netThisMonth: current ? Number(current.net) : 0,
  }
}

export type Funnel = { leads: number; visits: number; bookings: number }
export type ChannelGroup = 'physical' | 'digital' | 'partners'
/** One channel's month: what the "top channels" list shows. */
export type ChannelStat = {
  id: string
  name: string
  group: ChannelGroup
  leads: number
  visits: number
  bookings: number
}
export type Funnels = {
  all: Funnel
  physical: Funnel
  digital: Funnel
  partners: Funnel
  channels: ChannelStat[]
}

/** The channel partners source: its leads are counted on their own, not as physical marketing. */
const isPartner = (r: { label: string }): boolean => /channel partner/i.test(r.label)

async function loadFunnels(projectId: string): Promise<Funnels | null> {
  const { from, to } = rangeDates('month')
  const summary = await soft(loadSummary(projectId, from, to))
  if (!summary) return null
  const add = (rows: typeof summary.rows): Funnel =>
    rows.reduce<Funnel>(
      (f, r) => ({
        leads: f.leads + r.leads,
        visits: f.visits + r.visits,
        bookings: f.bookings + r.booked,
      }),
      { leads: 0, visits: 0, bookings: 0 },
    )
  const groupOf = (r: { label: string; kind: string | null }): ChannelGroup =>
    isPartner(r) ? 'partners' : r.kind === 'offline' ? 'physical' : 'digital'
  return {
    all: add(summary.rows),
    physical: add(summary.rows.filter((r) => groupOf(r) === 'physical')),
    digital: add(summary.rows.filter((r) => groupOf(r) === 'digital')),
    partners: add(summary.rows.filter((r) => groupOf(r) === 'partners')),
    channels: summary.rows.flatMap((r) =>
      r.key
        ? [
            {
              id: r.key,
              name: r.label,
              group: groupOf(r),
              leads: r.leads,
              visits: r.visits,
              bookings: r.booked,
            },
          ]
        : [],
    ),
  }
}

export type Visit = {
  id: string
  at: string
  who: string
  unit: string | null
  host: string | null
}

async function loadVisits(projectId: string): Promise<Visit[] | null> {
  const page = await soft(
    authedFetch<{
      items: {
        id: string
        lead_name: string
        unit_number: string | null
        host_name: string | null
        scheduled_at: string
      }[]
    }>(
      `${base(projectId)}/site-visits?status=scheduled&from=${encodeURIComponent(new Date().toISOString())}&limit=20`,
    ),
  )
  if (!page) return null
  return page.items
    .map((v) => ({
      id: v.id,
      at: v.scheduled_at,
      who: v.lead_name,
      unit: v.unit_number,
      host: v.host_name,
    }))
    .sort((a, b) => a.at.localeCompare(b.at))
    .slice(0, 3)
}

/** How many escrow statement lines still need someone, for the current month. */
async function loadToReview(projectId: string, today: string): Promise<number | null> {
  const accounts = await soft(
    authedFetch<{ id: string; is_active: boolean }[]>(`${base(projectId)}/bank-accounts`),
  )
  const account = accounts?.find((a) => a.is_active)
  if (!account) return null
  const month = `${today.slice(0, 7)}-01`
  const r = await soft(
    authedFetch<{ summary: { to_review_lines: number } }>(
      `${base(projectId)}/bank-accounts/${account.id}/reconciliation?month=${month}&tab=to_review`,
    ),
  )
  return r ? r.summary.to_review_lines : null
}

export type Dashboard = {
  today: string
  flats: Flats | null
  money: Money | null
  chase: Chase[]
  cash: Cash | null
  funnels: Funnels | null
  visits: Visit[] | null
  toReview: number | null
}

export async function loadDashboard(projectId: string): Promise<Dashboard> {
  const today = isoOf(new Date())
  const [flats, money, cash, funnels, visits, toReview] = await Promise.all([
    loadFlats(projectId),
    loadMoney(projectId, today),
    loadCash(projectId, today),
    loadFunnels(projectId),
    loadVisits(projectId),
    loadToReview(projectId, today),
  ])
  return {
    today,
    flats,
    money: money?.money ?? null,
    chase: money?.chase ?? [],
    cash,
    funnels,
    visits,
    toReview,
  }
}
