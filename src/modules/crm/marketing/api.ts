/**
 * The Marketing page's connection to the backend (`/projects/{id}/marketing/...`, see the backend's
 * docs/MARKETING_REQUIREMENTS.md). Money arrives as strings so nothing is rounded on the wire, and is
 * turned into numbers here, once, for display. The server computes every cost and ratio: a ratio it
 * cannot compute (no leads, no bookings) is `null`, never zero.
 */
import { authedFetch } from '@shared/auth/authedFetch'

type ApiMetrics = {
  leads: number
  junk_leads: number
  qualified_leads: number
  site_visit_leads: number
  converted_leads: number
  booked_leads: number
  spend: string
  cost_per_lead: string | null
  cost_per_qualified_lead: string | null
  cost_per_site_visit: string | null
  cost_per_booking: string | null
  visit_rate: string | null
}
type ApiRow = ApiMetrics & {
  key: string | null
  label: string
  kind: string | null
  state: string | null
  is_active: boolean | null
  low_volume: boolean
  no_leads_yet: boolean
}
type ApiSummary = {
  date_from: string
  date_to: string
  rows: ApiRow[]
  total: ApiMetrics
  ranking: string[]
  best: string | null
  worst: string | null
  previous_from?: string | null
  previous_to?: string | null
  previous?: ApiMetrics | null
}
type ApiSpend = {
  id: string
  source_id: string
  source_name: string
  spend_date: string
  campaign: string | null
  amount: string
  origin: 'manual' | 'invoice' | 'synced'
  note: string | null
  created_by_label: string
  voided_at: string | null
  void_reason: string | null
  version: number
  attachment_count: number
}
type ApiSpendPage = {
  items: ApiSpend[]
  next_cursor: string | null
  total_amount: string
  entry_count: number
}

const num = (value: string | null): number | null => (value === null ? null : Number(value))

export type Row = {
  /** The channel's id; null for the leads that have no channel. */
  key: string | null
  label: string
  /** "digital", "offline" or "built_in"; null for the unattributed row. */
  kind: string | null
  /** "Connected", "Built in", "Manual", "Not connected"; null for the unattributed row. */
  state: string | null
  isActive: boolean | null
  leads: number
  visits: number
  booked: number
  spend: number
  perLead: number | null
  perBooking: number | null
  /** A share from 0 to 1, or null when there are no leads. */
  visitRate: number | null
  lowVolume: boolean
  noLeadsYet: boolean
}

export type Summary = {
  from: string
  /** Exclusive: the day after the last day shown. */
  to: string
  rows: Row[]
  total: { leads: number; visits: number; booked: number; spend: number; perLead: number | null }
  ranking: string[]
  best: string | null
  worst: string | null
}

const toRow = (r: ApiRow): Row => ({
  key: r.key,
  label: r.label,
  kind: r.kind,
  state: r.state,
  isActive: r.is_active,
  leads: r.leads,
  visits: r.site_visit_leads,
  booked: r.booked_leads,
  spend: Number(r.spend),
  perLead: num(r.cost_per_lead),
  perBooking: num(r.cost_per_booking),
  visitRate: num(r.visit_rate),
  lowVolume: r.low_volume,
  noLeadsYet: r.no_leads_yet,
})

export type RangeKey = 'month' | 'quarter'

const pad = (n: number) => String(n).padStart(2, '0')
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** The calendar month or quarter so far, as `from` (first day) and `to` (tomorrow: exclusive). */
export function rangeDates(range: RangeKey, now = new Date()): { from: string; to: string } {
  const firstMonth = range === 'month' ? now.getMonth() : now.getMonth() - (now.getMonth() % 3)
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  return { from: iso(new Date(now.getFullYear(), firstMonth, 1)), to: iso(tomorrow) }
}

export async function loadSummary(projectId: string, from: string, to: string): Promise<Summary> {
  const query = new URLSearchParams({ from, to })
  const s = await authedFetch<ApiSummary>(`/projects/${projectId}/marketing/summary?${query}`)
  return {
    from: s.date_from,
    to: s.date_to,
    rows: s.rows.map(toRow),
    total: {
      leads: s.total.leads,
      visits: s.total.site_visit_leads,
      booked: s.total.booked_leads,
      spend: Number(s.total.spend),
      perLead: num(s.total.cost_per_lead),
    },
    ranking: s.ranking,
    best: s.best,
    worst: s.worst,
  }
}

/** One channel's numbers over a period (or one campaign's, or one month's). */
export type Metrics = {
  leads: number
  qualified: number
  visits: number
  booked: number
  junk: number
  spend: number
  perLead: number | null
  perQualified: number | null
  perVisit: number | null
  perBooking: number | null
  /** A share from 0 to 1, or null when there are no leads. */
  visitRate: number | null
}

const toMetrics = (m: ApiMetrics): Metrics => ({
  leads: m.leads,
  qualified: m.qualified_leads,
  visits: m.site_visit_leads,
  booked: m.booked_leads,
  junk: m.junk_leads,
  spend: Number(m.spend),
  perLead: num(m.cost_per_lead),
  perQualified: num(m.cost_per_qualified_lead),
  perVisit: num(m.cost_per_site_visit),
  perBooking: num(m.cost_per_booking),
  visitRate: num(m.visit_rate),
})

/** A campaign's or a month's share of one channel. `key` is the campaign name or `YYYY-MM`. */
export type Breakdown = { key: string; label: string; metrics: Metrics }

export type ChannelDetail = {
  /** The channel itself: its name, kind, state and whether it is switched on. */
  row: Row
  from: string
  /** Exclusive: the day after the last day shown. */
  to: string
  metrics: Metrics
  /** The period just before this one, the same length; null when the server did not send it. */
  previous: Metrics | null
  campaigns: Breakdown[]
  /** The last six calendar months, oldest first, with the empty months filled in. */
  months: Breakdown[]
}

/** The `YYYY-MM` keys of the six calendar months ending with the one that holds `now`. */
export function lastSixMonths(now = new Date()): string[] {
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1)
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
  })
}

const EMPTY: ApiMetrics = {
  leads: 0,
  junk_leads: 0,
  qualified_leads: 0,
  site_visit_leads: 0,
  converted_leads: 0,
  booked_leads: 0,
  spend: '0',
  cost_per_lead: null,
  cost_per_qualified_lead: null,
  cost_per_site_visit: null,
  cost_per_booking: null,
  visit_rate: null,
}

/**
 * Everything the channel's own page shows: the headline numbers against the period before, the
 * split by campaign, and the last six months. All three come from the same summary endpoint,
 * narrowed to this channel, so they agree with the cards on the Marketing page.
 * Resolves to null when the project has no such channel.
 */
export async function loadChannel(
  projectId: string,
  sourceId: string,
  from: string,
  to: string,
  now = new Date(),
): Promise<ChannelDetail | null> {
  const url = (params: Record<string, string>) =>
    `/projects/${projectId}/marketing/summary?${new URLSearchParams({ ...params, source_id: sourceId })}`
  const keys = lastSixMonths(now)
  const [head, byCampaign, byMonth] = await Promise.all([
    authedFetch<ApiSummary>(url({ from, to, compare: 'previous' })),
    authedFetch<ApiSummary>(url({ from, to, group_by: 'campaign' })),
    authedFetch<ApiSummary>(
      url({ from: `${keys[0]}-01`, to: rangeDates('month', now).to, group_by: 'month' }),
    ),
  ])
  const own = head.rows.find((r) => r.key === sourceId)
  if (!own) return null
  const months = new Map(byMonth.rows.map((r) => [r.key ?? '', r]))
  return {
    row: toRow(own),
    from: head.date_from,
    to: head.date_to,
    metrics: toMetrics(own),
    previous: head.previous ? toMetrics(head.previous) : null,
    campaigns: byCampaign.rows
      .map((r) => ({ key: r.key ?? '', label: r.label, metrics: toMetrics(r) }))
      .sort((a, b) => b.metrics.leads - a.metrics.leads || b.metrics.spend - a.metrics.spend),
    months: keys.map((key) => ({
      key,
      label: key,
      metrics: toMetrics(months.get(key) ?? { ...EMPTY }),
    })),
  }
}

export type SpendItem = {
  id: string
  sourceId: string
  source: string
  date: string
  campaign: string | null
  amount: number
  origin: ApiSpend['origin']
  note: string | null
  by: string
  voided: boolean
  voidReason: string | null
  files: number
}

export type SpendPage = { items: SpendItem[]; next: string | null; total: number; count: number }

export const SPEND_PAGE = 10

const toSpend = (e: ApiSpend): SpendItem => ({
  id: e.id,
  sourceId: e.source_id,
  source: e.source_name,
  date: e.spend_date,
  campaign: e.campaign,
  amount: Number(e.amount),
  origin: e.origin,
  note: e.note,
  by: e.created_by_label,
  voided: e.voided_at !== null,
  voidReason: e.void_reason,
  files: e.attachment_count,
})

export type SpendFilter = { from: string; to: string; sourceId?: string }

function spendQuery(filter: SpendFilter, extra: Record<string, string> = {}): string {
  const query = new URLSearchParams({ from: filter.from, to: filter.to })
  if (filter.sourceId) query.set('source_id', filter.sourceId)
  for (const [key, value] of Object.entries(extra)) query.set(key, value)
  return query.toString()
}

/** One page of the spend log, newest first. `cursor` is the previous page's `next`. */
export async function loadSpend(
  projectId: string,
  filter: SpendFilter,
  cursor?: string,
): Promise<SpendPage> {
  const extra: Record<string, string> = cursor ? { cursor } : {}
  const query = spendQuery(filter, { ...extra, limit: String(SPEND_PAGE) })
  const page = await authedFetch<ApiSpendPage>(`/projects/${projectId}/marketing/spend?${query}`)
  return {
    items: page.items.map(toSpend),
    next: page.next_cursor,
    total: Number(page.total_amount),
    count: page.entry_count,
  }
}

export type NewSpend = {
  sourceId: string
  date: string
  /** What the person typed. Sent as it is: the server keeps it exact (no float maths). */
  amount: string
  campaign: string
  note: string
}

/**
 * Record spend. The same `key` always gives the same entry, so a double click or a retry after a
 * dropped connection cannot add the money twice.
 */
export async function createSpend(
  projectId: string,
  input: NewSpend,
  key: string,
): Promise<{ id: string }> {
  return authedFetch<{ id: string }>(`/projects/${projectId}/marketing/spend`, {
    method: 'POST',
    headers: { 'Idempotency-Key': key },
    body: {
      source_id: input.sourceId,
      spend_date: input.date,
      amount: input.amount.trim(),
      campaign: input.campaign.trim() || undefined,
      note: input.note.trim() || undefined,
    },
  })
}

export const FILE_TYPES = ['application/pdf', 'image/png', 'image/jpeg'] as const
export const MAX_FILE_BYTES = 5 * 1024 * 1024

/** Why a file cannot be attached, or null. The server checks again, by content. */
export function fileProblem(file: File): string | null {
  if (!(FILE_TYPES as readonly string[]).includes(file.type))
    return 'Attach a PDF, PNG or JPEG file.'
  if (file.size > MAX_FILE_BYTES) return 'The file is larger than 5 MB.'
  if (file.size === 0) return 'The file is empty.'
  return null
}

/** Attach an invoice or receipt. The file is the request body; its name travels percent-encoded. */
export async function attachFile(projectId: string, entryId: string, file: File): Promise<void> {
  await authedFetch(`/projects/${projectId}/marketing/spend/${entryId}/attachments`, {
    method: 'POST',
    headers: { 'Content-Type': file.type, 'X-File-Name': encodeURIComponent(file.name) },
    body: file,
  })
}

export async function voidSpend(projectId: string, id: string, reason: string): Promise<void> {
  await authedFetch(`/projects/${projectId}/marketing/spend/${id}/void`, {
    method: 'POST',
    body: { reason: reason.trim() },
  })
}

/** The filtered spend log as a CSV file the browser saves. */
export async function exportSpend(projectId: string, filter: SpendFilter): Promise<void> {
  const blob = await authedFetch<Blob>(
    `/projects/${projectId}/marketing/spend/export?${spendQuery(filter)}`,
    { responseAs: 'blob' },
  )
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'spend.csv'
  link.click()
  URL.revokeObjectURL(url)
}

/** A fresh key for one "Add spend" attempt. */
export const newKey = (): string =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
