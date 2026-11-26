/**
 * Analytics of a project's leads (`/projects/{id}/analytics/...`, see the backend's docs/ANALYTICS.md).
 * Read only. The server works out every count, cost and rate: money and rates arrive as decimal
 * strings and are turned into numbers here, once. A cost or rate it cannot work out (no leads, no
 * bookings) is `null`, never zero.
 *
 * A period is calendar days: `from` included, `to` excluded (the day after the last day shown).
 * Leads count in the period they were created in, and are followed to where they stand now.
 */
import { authedFetch } from '../auth/authedFetch'

// --- periods ------------------------------------------------------------------------------------

export type PeriodPreset = '30d' | '90d' | 'year'

export type Period = {
  /** First day, `YYYY-MM-DD`. */
  from: string
  /** The day after the last day (exclusive). */
  to: string
}

/** The longest period the server accepts, in days. */
export const MAX_PERIOD_DAYS = 366

const pad = (n: number) => String(n).padStart(2, '0')
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** Last 30 days and last 90 days end today; this year runs from 1 January to today. */
export function presetPeriod(preset: PeriodPreset, now = new Date()): Period {
  const day = (offset: number) =>
    iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset))
  if (preset === 'year') return { from: `${now.getFullYear()}-01-01`, to: day(1) }
  return { from: day(preset === '30d' ? -29 : -89), to: day(1) }
}

// --- server shapes ------------------------------------------------------------------------------

type ApiFunnel = {
  leads: number
  contacted: number
  qualified: number
  site_visits: number
  opportunities: number
  bookings: number
  spend: string
  cost_per_lead: string | null
  cost_per_qualified_lead: string | null
  cost_per_booking: string | null
  lead_to_booking_rate: string | null
  revenue?: string
  roas?: string | null
  contact_rate?: string | null
  qualification_rate?: string | null
}
type ApiTotals = ApiFunnel & {
  first_response: {
    responded: number
    median_hours: string | null
    average_hours: string | null
    within_hour: number
    within_hour_rate: string | null
  }
  visits?: { planned: number; no_shows: number; no_show_rate: string | null } | null
}
type ApiOverview = {
  date_from: string
  date_to: string
  current: ApiTotals
  previous_from: string
  previous_to: string
  previous: ApiTotals
}
type ApiSourceRow = ApiFunnel & { key: string | null; label: string }
type ApiSources = {
  date_from: string
  date_to: string
  rows: ApiSourceRow[]
  total: ApiFunnel
  folded: number
}
type ApiTrend = {
  points: {
    start: string
    end: string
    leads: number
    qualified: number
    site_visits: number
    bookings: number
    spend: string
  }[]
}
type ApiCampaignRow = {
  id: string
  name: string
  kind: 'engagement' | 'acquisition'
  status: string
  people_basis: PeopleBasis
  people: number
  qualified: number
  site_visits: number
  converted: number
  booked: number
  spend: string | null
  spend_basis: 'recorded' | 'tracked' | null
  cost_per_qualified_lead: string | null
  cost_per_booking: string | null
  revenue?: string
  roas?: string | null
  sent?: number
  delivered?: number
  responded?: number | null
  response_rate?: string | null
}

// --- screen shapes ------------------------------------------------------------------------------

/** Counts are whole leads, except with linear attribution: shares of leads (2 places). */
export type Funnel = {
  leads: number
  /** Status no longer Not Contacted. */
  contacted: number
  qualified: number
  /** Leads with at least one completed site visit. */
  siteVisits: number
  /** Leads converted to an opportunity. */
  opportunities: number
  /** Leads with a booking that is not cancelled. */
  bookings: number
  /** Rupees. */
  spend: number
  perLead: number | null
  perQualified: number | null
  perBooking: number | null
  /** Bookings ÷ leads, from 0 to 1. */
  leadToBooking: number | null
  /** Rupees: the agreement value of the live bookings. */
  revenue: number
  /** Revenue ÷ spend; null without spend. */
  roas: number | null
  /** Contacted ÷ leads, from 0 to 1. */
  contactRate: number | null
  /** Qualified ÷ leads, from 0 to 1. */
  qualificationRate: number | null
}

export type FirstResponse = {
  /** Leads a person has answered so far. */
  responded: number
  medianHours: number | null
  averageHours: number | null
  withinHour: number
  /** Of all the period's leads, answered within an hour: 0 to 1. */
  withinHourRate: number | null
}

/** The site visits of the period's leads (any but cancelled). */
export type Visits = {
  planned: number
  noShows: number
  /** No-shows ÷ planned, from 0 to 1. */
  noShowRate: number | null
}

export type Totals = Funnel & { firstResponse: FirstResponse; visits: Visits | null }

export type Overview = {
  period: Period
  current: Totals
  previousPeriod: Period
  previous: Totals
}

/** Linear shares each lead across every source it came through, so counts can be decimals. */
export type Attribution = 'first' | 'last' | 'linear'
export type GroupBy = 'source' | 'campaign'

export type SourceRow = Funnel & {
  /** Source id or normalised campaign name; null for "Other / not set". */
  key: string | null
  label: string
}

export type Sources = {
  rows: SourceRow[]
  total: Funnel
  /** Smaller rows added into "Other / not set" to keep the list short. */
  folded: number
}

export type TrendInterval = 'week' | 'month'

export type TrendPoint = {
  /** First day shown in the bucket. */
  start: string
  /** The day after its last day. */
  end: string
  leads: number
  qualified: number
  siteVisits: number
  bookings: number
  spend: number
}

/** Engagement: fixed members once started, nobody before. Acquisition: leads with its name. */
export type PeopleBasis = 'members' | 'not_started' | 'tracking_name' | 'no_tracking_name'

export type CampaignResult = {
  id: string
  name: string
  kind: 'engagement' | 'acquisition'
  status: string
  peopleBasis: PeopleBasis
  people: number
  qualified: number
  siteVisits: number
  converted: number
  booked: number
  /** Rupees: the actual spend recorded, else the tracked spend; null when there is neither. */
  spend: number | null
  spendBasis: 'recorded' | 'tracked' | null
  perQualified: number | null
  perBooking: number | null
  /** Rupees: the agreement value of its people's live bookings. */
  revenue: number
  roas: number | null
  /** Messages sent and delivered (from the app, or recorded by hand when larger). */
  sent: number
  delivered: number
  /** Recorded by hand; null when not recorded. */
  responded: number | null
  /** Responded ÷ delivered (or sent), from 0 to 1. */
  responseRate: number | null
}

export type CampaignResults = { items: CampaignResult[]; total: number }

const num = (value: string | null | undefined): number | null =>
  value === null || value === undefined ? null : Number(value)

const toFunnel = (f: ApiFunnel): Funnel => ({
  leads: f.leads,
  contacted: f.contacted,
  qualified: f.qualified,
  siteVisits: f.site_visits,
  opportunities: f.opportunities,
  bookings: f.bookings,
  spend: Number(f.spend),
  perLead: num(f.cost_per_lead),
  perQualified: num(f.cost_per_qualified_lead),
  perBooking: num(f.cost_per_booking),
  leadToBooking: num(f.lead_to_booking_rate),
  revenue: Number(f.revenue ?? 0),
  roas: num(f.roas),
  contactRate: num(f.contact_rate),
  qualificationRate: num(f.qualification_rate),
})

const toTotals = (t: ApiTotals): Totals => ({
  ...toFunnel(t),
  firstResponse: {
    responded: t.first_response.responded,
    medianHours: num(t.first_response.median_hours),
    averageHours: num(t.first_response.average_hours),
    withinHour: t.first_response.within_hour,
    withinHourRate: num(t.first_response.within_hour_rate),
  },
  visits: t.visits
    ? {
        planned: t.visits.planned,
        noShows: t.visits.no_shows,
        noShowRate: num(t.visits.no_show_rate),
      }
    : null,
})

const base = (projectId: string) => `/projects/${projectId}/analytics`
const query = (period: Period, extra: Record<string, string> = {}) =>
  new URLSearchParams({ from: period.from, to: period.to, ...extra }).toString()

// --- requests -----------------------------------------------------------------------------------

/** Totals, funnel, costs and first response time, with the period of equal length before. */
export async function loadOverview(projectId: string, period: Period): Promise<Overview> {
  const o = await authedFetch<ApiOverview>(`${base(projectId)}/overview?${query(period)}`)
  return {
    period: { from: o.date_from, to: o.date_to },
    current: toTotals(o.current),
    previousPeriod: { from: o.previous_from, to: o.previous_to },
    previous: toTotals(o.previous),
  }
}

/** One row per source or campaign name; each lead in exactly one row, so the rows add up. */
export async function loadSources(
  projectId: string,
  period: Period,
  attribution: Attribution,
  groupBy: GroupBy,
): Promise<Sources> {
  const s = await authedFetch<ApiSources>(
    `${base(projectId)}/sources?${query(period, { attribution, group_by: groupBy })}`,
  )
  return {
    rows: s.rows.map((r) => ({ ...toFunnel(r), key: r.key, label: r.label })),
    total: toFunnel(s.total),
    folded: s.folded,
  }
}

/** One point per week (from Monday) or month of the period, empty ones too. */
export async function loadTrend(
  projectId: string,
  period: Period,
  interval: TrendInterval,
): Promise<TrendPoint[]> {
  const t = await authedFetch<ApiTrend>(`${base(projectId)}/trend?${query(period, { interval })}`)
  return t.points.map((p) => ({
    start: p.start,
    end: p.end,
    leads: p.leads,
    qualified: p.qualified,
    siteVisits: p.site_visits,
    bookings: p.bookings,
    spend: Number(p.spend),
  }))
}

/** The newest campaigns (at most 100), each over its whole life: not limited by a period. */
export async function loadCampaignResults(projectId: string): Promise<CampaignResults> {
  const page = await authedFetch<{ items: ApiCampaignRow[]; total: number }>(
    `${base(projectId)}/campaigns?limit=100&offset=0`,
  )
  return {
    total: page.total,
    items: page.items.map((c) => ({
      id: c.id,
      name: c.name,
      kind: c.kind,
      status: c.status,
      peopleBasis: c.people_basis,
      people: c.people,
      qualified: c.qualified,
      siteVisits: c.site_visits,
      converted: c.converted,
      booked: c.booked,
      spend: num(c.spend),
      spendBasis: c.spend_basis,
      perQualified: num(c.cost_per_qualified_lead),
      perBooking: num(c.cost_per_booking),
      revenue: Number(c.revenue ?? 0),
      roas: num(c.roas),
      sent: c.sent ?? 0,
      delivered: c.delivered ?? 0,
      responded: c.responded ?? null,
      responseRate: num(c.response_rate),
    })),
  }
}
