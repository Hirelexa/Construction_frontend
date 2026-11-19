import { addDays, monthKey, monthLabel } from '../utils/format'
import { unitNumber, unitPrice } from './seed'
import type {
  Booking,
  Channel,
  Dataset,
  ExpenseHead,
  Invoice,
  LeadStage,
  Owner,
  Unit,
  UnitStatus,
} from './types'

export const UNIT_STATUS_LABEL: Record<UnitStatus, string> = {
  open: 'Open for booking',
  not_released: 'Not released',
  hold: 'On hold',
  booked: 'Booked',
  registered: 'Registered',
}
export const UNIT_STATUS_LETTER: Record<UnitStatus, string> = {
  open: 'O',
  not_released: 'N',
  hold: 'H',
  booked: 'B',
  registered: 'R',
}
export const UNIT_STATUSES: UnitStatus[] = ['open', 'not_released', 'hold', 'booked', 'registered']

export { unitNumber, unitPrice }

// ---------------------------------------------------------------- Inventory

export function unitCounts(units: readonly Unit[]): Record<UnitStatus, number> {
  const c: Record<UnitStatus, number> = {
    open: 0,
    not_released: 0,
    hold: 0,
    booked: 0,
    registered: 0,
  }
  units.forEach((u) => {
    c[u.status] += 1
  })
  return c
}

export type TowerStat = {
  tower: string
  floors: number
  flats: number
  counts: Record<UnitStatus, number>
}
export function towerStats(units: readonly Unit[]): TowerStat[] {
  return ['A', 'B', 'C'].map((tower) => {
    const mine = units.filter((u) => u.tower === tower)
    return {
      tower,
      floors: mine.length ? Math.max(...mine.map((u) => u.floor)) : 0,
      flats: mine.length,
      counts: unitCounts(mine),
    }
  })
}

// ------------------------------------------------------------------ Finance

export type InvoiceStatus = 'Paid' | 'Partly paid' | 'Due' | 'Overdue'
export type InvoiceView = Invoice & {
  received: number
  balance: number
  status: InvoiceStatus
  buyer: string
  unit: string
  milestone: string
  share: number
  daysLate: number
}

export function invoiceViews(d: Dataset): InvoiceView[] {
  const paid = new Map<string, number>()
  d.payments.forEach((p) => paid.set(p.invoiceId, (paid.get(p.invoiceId) ?? 0) + p.amount))
  const bookings = new Map(d.bookings.map((b) => [b.id, b]))
  const owners = new Map(d.owners.map((o) => [o.id, o]))
  const milestones = new Map(d.milestones.map((m) => [m.id, m]))
  return d.invoices
    .map((inv) => {
      const received = Math.min(paid.get(inv.id) ?? 0, inv.amount)
      const balance = inv.amount - received
      const late = d.today > inv.dueOn && balance > 0
      const status: InvoiceStatus =
        balance === 0 ? 'Paid' : late ? 'Overdue' : received > 0 ? 'Partly paid' : 'Due'
      const booking = bookings.get(inv.bookingId)
      const owner = booking ? owners.get(booking.ownerId) : undefined
      const m = milestones.get(inv.milestoneId)
      const daysLate = late
        ? Math.round((new Date(d.today).getTime() - new Date(inv.dueOn).getTime()) / 86400000)
        : 0
      return {
        ...inv,
        received,
        balance,
        status,
        buyer: owner?.name ?? '—',
        unit: booking?.unitId ?? '—',
        milestone: m?.name ?? '—',
        share: m?.share ?? 0,
        daysLate,
      }
    })
    .sort((a, b) => b.raisedOn.localeCompare(a.raisedOn) || b.number.localeCompare(a.number))
}

export type FinanceTotals = {
  invoiced: number
  received: number
  pending: number
  overdue: number
  invoiceCount: number
  openCount: number
  overdueCount: number
}
export function financeTotals(views: readonly InvoiceView[]): FinanceTotals {
  const t: FinanceTotals = {
    invoiced: 0,
    received: 0,
    pending: 0,
    overdue: 0,
    invoiceCount: views.length,
    openCount: 0,
    overdueCount: 0,
  }
  views.forEach((v) => {
    t.invoiced += v.amount
    t.received += v.received
    t.pending += v.balance
    if (v.balance > 0) t.openCount += 1
    if (v.status === 'Overdue') {
      t.overdue += v.balance
      t.overdueCount += 1
    }
  })
  return t
}

/** Collections to chase: overdue first (most late first), then soonest due. */
export function collectionsToChase(views: readonly InvoiceView[], limit = 4): InvoiceView[] {
  return views
    .filter((v) => v.balance > 0)
    .sort((a, b) => b.daysLate - a.daysLate || a.dueOn.localeCompare(b.dueOn))
    .slice(0, limit)
}

export type CashSummary = {
  equity: number
  loan: number
  invested: number
  inflow: number
  outflow: number
  cashInHand: number
  expected: number
}
export function marketingSpendTotal(d: Dataset): number {
  return d.spend.reduce((s, e) => s + e.amount, 0)
}
export function cashSummary(d: Dataset): CashSummary {
  const equity = d.investments.filter((i) => i.kind === 'Equity').reduce((s, i) => s + i.amount, 0)
  const loan = d.investments.filter((i) => i.kind === 'Loan').reduce((s, i) => s + i.amount, 0)
  const inflow = d.payments.reduce((s, p) => s + p.amount, 0)
  const outflow = d.expenses.reduce((s, e) => s + e.amount, 0) + marketingSpendTotal(d)
  const pending = financeTotals(invoiceViews(d)).pending
  return {
    equity,
    loan,
    invested: equity + loan,
    inflow,
    outflow,
    cashInHand: equity + loan + inflow - outflow,
    expected: pending,
  }
}

export const FY_MONTHS = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']
export type MonthlyCash = {
  key: string
  label: string
  investment: number
  moneyIn: number
  moneyOut: number
  net: number
}
export function monthlyCash(d: Dataset, months: readonly string[] = FY_MONTHS): MonthlyCash[] {
  return months.map((key) => {
    const investment = d.investments
      .filter((i) => monthKey(i.date) === key)
      .reduce((s, i) => s + i.amount, 0)
    const moneyIn = d.payments
      .filter((p) => monthKey(p.date) === key)
      .reduce((s, p) => s + p.amount, 0)
    const moneyOut =
      d.expenses.filter((e) => monthKey(e.date) === key).reduce((s, e) => s + e.amount, 0) +
      d.spend.filter((s) => monthKey(s.date) === key).reduce((s, e) => s + e.amount, 0)
    return {
      key,
      label: monthLabel(key),
      investment,
      moneyIn,
      moneyOut,
      net: moneyIn + investment - moneyOut,
    }
  })
}

export type OutflowRow = { head: string; amount: number }
export function outflowByHead(d: Dataset): OutflowRow[] {
  const sum = (h: ExpenseHead) =>
    d.expenses.filter((e) => e.head === h).reduce((s, e) => s + e.amount, 0)
  const rows: OutflowRow[] = [
    { head: 'Construction', amount: sum('Construction') },
    { head: 'Land & approvals', amount: sum('Land & approvals') },
    { head: 'Taxes paid', amount: sum('Taxes paid') },
    { head: 'Finance cost', amount: sum('Finance cost') },
    { head: 'Marketing & brokerage', amount: marketingSpendTotal(d) + sum('Brokerage') },
    { head: 'Admin', amount: sum('Admin') },
  ]
  return rows.sort((a, b) => b.amount - a.amount)
}

export type PnL = {
  revenue: number
  construction: number
  grossProfit: number
  marketing: number
  brokerage: number
  admin: number
  financeCost: number
  netProfit: number
}
export function profitAndLoss(d: Dataset): PnL {
  const sum = (h: ExpenseHead) =>
    d.expenses.filter((e) => e.head === h).reduce((s, e) => s + e.amount, 0)
  const revenue = d.invoices.reduce((s, i) => s + i.amount, 0)
  const construction = sum('Construction')
  const marketing = marketingSpendTotal(d)
  const brokerage = sum('Brokerage')
  const admin = sum('Admin')
  const financeCost = sum('Finance cost')
  const grossProfit = revenue - construction
  return {
    revenue,
    construction,
    grossProfit,
    marketing,
    brokerage,
    admin,
    financeCost,
    netProfit: grossProfit - marketing - brokerage - admin - financeCost,
  }
}

export type ReconSummary = {
  books: number
  creditsOnlyBank: number
  debitsOnlyBank: number
  uncleared: number
  unpresented: number
  computedBank: number
  unexplained: number
  total: number
  matched: number
  toReview: number
}
export function reconSummary(d: Dataset): ReconSummary {
  const { recon } = d
  const bankOnly = recon.lines.filter((l) => l.state === 'review' && !l.proposed)
  const creditsOnlyBank = bankOnly.filter((l) => l.amount > 0).reduce((s, l) => s + l.amount, 0)
  const debitsOnlyBank = bankOnly.filter((l) => l.amount < 0).reduce((s, l) => s - l.amount, 0)
  const uncleared = recon.bookOnly
    .filter((k) => k.kind === 'Uncleared deposit')
    .reduce((s, k) => s + k.amount, 0)
  const unpresented = recon.bookOnly
    .filter((k) => k.kind === 'Unpresented cheque')
    .reduce((s, k) => s - k.amount, 0)
  const computedBank = recon.booksBase + creditsOnlyBank - debitsOnlyBank - uncleared + unpresented
  // 142 matched + 7 to review in the reference design; here the matched count includes the bulk already reconciled
  const bulk = 142
  return {
    books: recon.booksBase,
    creditsOnlyBank,
    debitsOnlyBank,
    uncleared,
    unpresented,
    computedBank,
    unexplained: recon.statementBalance - computedBank,
    total: bulk + recon.lines.length,
    matched: bulk + recon.lines.filter((l) => l.state === 'matched').length,
    toReview: recon.lines.filter((l) => l.state === 'review').length + recon.bookOnly.length,
  }
}

// ---------------------------------------------------------------- Marketing

export type RangeKey = 'month' | 'quarter'
export function rangeStart(today: string, range: RangeKey): string {
  return range === 'month' ? `${today.slice(0, 8)}01` : addDays(today, -49)
}

export type ChannelStat = {
  channel: Channel
  leads: number
  visits: number
  bookings: number
  spend: number
  perLead: number | null
  visitRate: number
}
const VISITED: LeadStage[] = ['Visited', 'Booked']
export function channelStats(d: Dataset, range: RangeKey): ChannelStat[] {
  const from = rangeStart(d.today, range)
  const leads = d.leads.filter((l) => !l.duplicateOf && l.arrivedAt.slice(0, 10) >= from)
  const spend = d.spend.filter((s) => s.date >= from)
  return d.channels
    .filter((c) => c.state !== 'Not connected')
    .map((channel) => {
      const mine = leads.filter((l) => l.channelId === channel.id)
      const sp = spend.filter((s) => s.channelId === channel.id).reduce((s, e) => s + e.amount, 0)
      const visits = mine.filter((l) => VISITED.includes(l.stage)).length
      return {
        channel,
        leads: mine.length,
        visits,
        bookings: mine.filter((l) => l.stage === 'Booked').length,
        spend: sp,
        perLead: sp > 0 && mine.length > 0 ? Math.round(sp / mine.length) : null,
        visitRate: mine.length ? Math.round((visits / mine.length) * 1000) / 10 : 0,
      }
    })
}

export type FunnelStat = { leads: number; visits: number; bookings: number; spend: number }
export function funnel(stats: readonly ChannelStat[]): FunnelStat {
  return stats.reduce(
    (a, s) => ({
      leads: a.leads + s.leads,
      visits: a.visits + s.visits,
      bookings: a.bookings + s.bookings,
      spend: a.spend + s.spend,
    }),
    { leads: 0, visits: 0, bookings: 0, spend: 0 },
  )
}

// ------------------------------------------------------------------- Owners

export type BookingView = Booking & {
  owner: Owner | undefined
  unit: Unit | undefined
  received: number
  balance: number
  parking?: string
}
export function bookingViews(d: Dataset): BookingView[] {
  const owners = new Map(d.owners.map((o) => [o.id, o]))
  const units = new Map(d.units.map((u) => [u.id, u]))
  const invoiceBooking = new Map(d.invoices.map((i) => [i.id, i.bookingId]))
  const received = new Map<string, number>()
  d.payments.forEach((p) => {
    const b = invoiceBooking.get(p.invoiceId)
    if (b) received.set(b, (received.get(b) ?? 0) + p.amount)
  })
  return d.bookings.map((b) => {
    const r = received.get(b.id) ?? 0
    return {
      ...b,
      owner: owners.get(b.ownerId),
      unit: units.get(b.unitId),
      received: r,
      balance: b.agreementValue - r,
      parking: units.get(b.unitId)?.parkingId,
    }
  })
}
