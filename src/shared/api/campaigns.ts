/**
 * Campaigns of a project's leads (`/projects/{id}/lead-campaigns`). Plan and track only: nothing is
 * sent from the app.
 *
 * An engagement campaign reaches leads already in the project through lists and segments (its
 * audience); starting it fixes the audience, each person once. An acquisition campaign brings in new
 * leads: its leads and its tracked spend are the ones carrying its campaign name. The people of a
 * campaign come from the leads endpoint (`loadMembers` with `campaignId`).
 */
import { authedFetch } from '../auth/authedFetch'
import { PAGE_SIZE } from './pagination'

// --- server values ------------------------------------------------------------------------------

export type CampaignKind = 'engagement' | 'acquisition'

export const kindLabel = (kind: CampaignKind): string =>
  kind === 'engagement' ? 'Engagement' : 'Acquisition'

export const CAMPAIGN_STATUSES = [
  { id: 'draft', label: 'Draft' },
  { id: 'scheduled', label: 'Scheduled' },
  { id: 'running', label: 'Running' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
] as const
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number]['id']
export const statusLabel = (status: string): string =>
  CAMPAIGN_STATUSES.find((s) => s.id === status)?.label ?? status

/** Every channel, with the kind of campaign it usually serves (`other` suits both). */
export const CAMPAIGN_CHANNELS = [
  { id: 'whatsapp', label: 'WhatsApp', suits: 'engagement' },
  { id: 'email', label: 'Email', suits: 'engagement' },
  { id: 'sms', label: 'SMS', suits: 'engagement' },
  { id: 'ai_calling', label: 'AI calling', suits: 'engagement' },
  { id: 'phone_call', label: 'Phone calls', suits: 'engagement' },
  { id: 'site_visit_event', label: 'Site visit event', suits: 'engagement' },
  { id: 'google_ads', label: 'Google Ads', suits: 'acquisition' },
  { id: 'meta_ads', label: 'Meta Ads', suits: 'acquisition' },
  { id: 'property_portals', label: 'Property portals', suits: 'acquisition' },
  { id: 'website', label: 'Website', suits: 'acquisition' },
  { id: 'exhibition', label: 'Exhibition', suits: 'acquisition' },
  { id: 'print', label: 'Print & hoardings', suits: 'acquisition' },
  { id: 'other', label: 'Other', suits: null },
] as const
export type CampaignChannel = (typeof CAMPAIGN_CHANNELS)[number]
export const channelLabel = (id: string): string =>
  CAMPAIGN_CHANNELS.find((c) => c.id === id)?.label ?? id

/** The most channels one campaign takes. */
export const MAX_CHANNELS = 6

/**
 * The channels in the order to offer them: the ones that suit the kind first, then the rest (the
 * server accepts any channel for either kind).
 */
export function channelsFor(kind: CampaignKind): {
  suggested: CampaignChannel[]
  others: CampaignChannel[]
} {
  return {
    suggested: CAMPAIGN_CHANNELS.filter((c) => c.suits === kind),
    others: [
      ...CAMPAIGN_CHANNELS.filter((c) => c.suits !== kind && c.suits !== null),
      ...CAMPAIGN_CHANNELS.filter((c) => c.suits === null),
    ],
  }
}

const PHYSICAL_CHANNELS: readonly string[] = ['site_visit_event', 'exhibition', 'print']
const EITHER_CHANNELS: readonly string[] = ['phone_call', 'other']

/** Whether a campaign on these channels can bring in physical (or else digital) marketing leads. */
export const campaignFits = (channels: readonly string[], physical: boolean): boolean =>
  channels.some((id) => EITHER_CHANNELS.includes(id) || PHYSICAL_CHANNELS.includes(id) === physical)

// --- campaigns ----------------------------------------------------------------------------------

/** Who an engagement campaign reaches, as the server stores it. Ids are lists and segments. */
export type CampaignAudience = {
  include_lists: string[]
  include_segments: string[]
  exclude_lists: string[]
  exclude_segments: string[]
  /** Leave out leads already converted to an opportunity. */
  skip_converted: boolean
  /** Leave out Lost and Junk/Invalid leads. */
  skip_lost: boolean
  /** Leave out customers: a live booking or rated Booked (at the start and at every send). */
  skip_booked: boolean
  /** At every send: skip a lead another campaign or automation messaged within these days (1–30). */
  skip_contacted_within_days: number | null
}

export const EMPTY_AUDIENCE: CampaignAudience = {
  include_lists: [],
  include_segments: [],
  exclude_lists: [],
  exclude_segments: [],
  skip_converted: true,
  skip_lost: true,
  skip_booked: true,
  skip_contacted_within_days: null,
}

/** The most days between two occurrences of a recurring campaign, and of "contacted within". */
export const MAX_REPEAT_DAYS = 90
export const MAX_CONTACTED_DAYS = 30

export const hasIncluded = (a: CampaignAudience): boolean =>
  a.include_lists.length + a.include_segments.length > 0

/** Results entered by hand. Rupees for the spend. */
export type Recorded = {
  sent: number | null
  delivered: number | null
  responded: number | null
  actualSpend: number | null
}

type ApiRecorded = {
  sent: number | null
  delivered: number | null
  responded: number | null
  actual_spend: string | null
}

type ApiCampaign = {
  id: string
  name: string
  kind: CampaignKind
  status: CampaignStatus
  objective: string
  channels: string[]
  owner_id: string | null
  owner_name: string | null
  budget: string | null
  start_date: string | null
  end_date: string | null
  message: string
  tracking_name: string | null
  audience: CampaignAudience
  recorded: ApiRecorded
  audience_size: number
  repeat_every_days?: number | null
  repeat_until?: string | null
  series_id?: string | null
  started_at: string | null
  completed_at: string | null
  created_by_name: string | null
  created_at: string
  updated_at: string
  version: number
}

export type Campaign = {
  id: string
  name: string
  kind: CampaignKind
  status: CampaignStatus
  objective: string
  channels: string[]
  ownerId: string | null
  ownerName: string | null
  /** Planned budget in rupees. */
  budget: number | null
  startDate: string | null
  endDate: string | null
  message: string
  /** Acquisition: the campaign name its incoming leads and spend carry. */
  trackingName: string | null
  audience: CampaignAudience
  recorded: Recorded
  /** Engagement: fixed member count once started, live count before. Acquisition: leads tracked. */
  audienceSize: number
  /** Recurring: a new occurrence (its own campaign) every this many days, until `repeatUntil`. */
  repeatEveryDays: number | null
  repeatUntil: string | null
  /** An occurrence: the first campaign of its series. Null on the first one and on one-offs. */
  seriesId: string | null
  startedAt: string | null
  completedAt: string | null
  createdByName: string | null
  createdAt: string
  updatedAt: string
  version: number
}

type ApiPerformance = {
  people: number
  contacted: number
  qualified: number
  site_visits: number
  converted: number
  booked: number
  new_qualified: number | null
  new_site_visits: number | null
  new_converted: number | null
  tracked_spend: string | null
}

/** Worked out by the server from the leads, never typed in. */
export type Performance = {
  people: number
  contacted: number
  qualified: number
  siteVisits: number
  converted: number
  booked: number
  /** Since start: engagement campaigns that have started; null otherwise. */
  newQualified: number | null
  newSiteVisits: number | null
  newConverted: number | null
  /** Acquisition: Marketing spend entries with the same campaign name, in rupees. */
  trackedSpend: number | null
}

export type CampaignSource = {
  kind: 'list' | 'segment'
  id: string
  name: string
  include: boolean
}

type ApiDetail = ApiCampaign & { performance: ApiPerformance; sources: CampaignSource[] }

export type CampaignDetail = Campaign & { performance: Performance; sources: CampaignSource[] }

/** The server sends money as decimal strings ("14000000.00"); the screens work in numbers. */
const money = (value: string | null | undefined): number | null =>
  value == null ? null : Number(value)

const mapCampaign = (c: ApiCampaign): Campaign => ({
  id: c.id,
  name: c.name,
  kind: c.kind,
  status: c.status,
  objective: c.objective,
  channels: c.channels,
  ownerId: c.owner_id,
  ownerName: c.owner_name,
  budget: money(c.budget),
  startDate: c.start_date,
  endDate: c.end_date,
  message: c.message,
  trackingName: c.tracking_name,
  // Older answers lack the newer skip rules: the server's defaults apply.
  audience: { ...EMPTY_AUDIENCE, ...c.audience },
  recorded: {
    sent: c.recorded.sent,
    delivered: c.recorded.delivered,
    responded: c.recorded.responded,
    actualSpend: money(c.recorded.actual_spend),
  },
  audienceSize: c.audience_size,
  repeatEveryDays: c.repeat_every_days ?? null,
  repeatUntil: c.repeat_until ?? null,
  seriesId: c.series_id ?? null,
  startedAt: c.started_at,
  completedAt: c.completed_at,
  createdByName: c.created_by_name,
  createdAt: c.created_at,
  updatedAt: c.updated_at,
  version: c.version,
})

const mapDetail = (d: ApiDetail): CampaignDetail => ({
  ...mapCampaign(d),
  performance: {
    people: d.performance.people,
    contacted: d.performance.contacted,
    qualified: d.performance.qualified,
    siteVisits: d.performance.site_visits,
    converted: d.performance.converted,
    booked: d.performance.booked,
    newQualified: d.performance.new_qualified,
    newSiteVisits: d.performance.new_site_visits,
    newConverted: d.performance.new_converted,
    trackedSpend: money(d.performance.tracked_spend),
  },
  sources: d.sources,
})

export type CampaignInput = {
  name: string
  kind: CampaignKind
  objective: string
  channels: string[]
  ownerId: string | null
  /** Rupees. */
  budget: number | null
  startDate: string | null
  endDate: string | null
  message: string
  /** Acquisition only. */
  trackingName?: string | null
  /** Engagement only. */
  audience?: CampaignAudience
  /** Recurring: needs a start date. */
  repeatEveryDays?: number | null
  repeatUntil?: string | null
}

/** The request body for the fields given; fields left out are not sent. */
function toApi(input: Partial<CampaignInput>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  if (input.name !== undefined) out.name = input.name
  if (input.kind !== undefined) out.kind = input.kind
  if (input.objective !== undefined) out.objective = input.objective
  if (input.channels !== undefined) out.channels = input.channels
  if (input.ownerId !== undefined) out.owner_id = input.ownerId
  if (input.budget !== undefined) out.budget = input.budget
  if (input.startDate !== undefined) out.start_date = input.startDate
  if (input.endDate !== undefined) out.end_date = input.endDate
  if (input.message !== undefined) out.message = input.message
  if (input.trackingName !== undefined) out.tracking_name = input.trackingName
  if (input.audience !== undefined) out.audience = input.audience
  if (input.repeatEveryDays !== undefined) out.repeat_every_days = input.repeatEveryDays
  if (input.repeatUntil !== undefined) out.repeat_until = input.repeatUntil
  return out
}

const campaigns = (projectId: string) => `/projects/${projectId}/lead-campaigns`

export type CampaignQuery = {
  q?: string
  status?: CampaignStatus | null
  limit?: number
  offset?: number
}

export type CampaignPage = { items: Campaign[]; total: number }

/** One page of the project's campaigns, newest first. */
export async function listCampaigns(
  projectId: string,
  query: CampaignQuery = {},
): Promise<CampaignPage> {
  const params = new URLSearchParams()
  const q = query.q?.trim()
  if (q) params.set('q', q)
  if (query.status) params.set('status', query.status)
  params.set('limit', String(query.limit ?? 50))
  params.set('offset', String(query.offset ?? 0))
  const page = await authedFetch<{ items: ApiCampaign[]; total: number }>(
    `${campaigns(projectId)}?${params.toString()}`,
  )
  return { items: page.items.map(mapCampaign), total: page.total }
}

/**
 * A campaign a new lead can come from. The lead stores `trackingName`, because that is the name a
 * campaign finds its leads by; `name` is what people call it.
 */
export type CampaignChoice = { name: string; trackingName: string; channels: string[] }

/** The campaigns to offer when a lead is added, newest first. Needs no access to Marketing. */
export async function listCampaignChoices(projectId: string): Promise<CampaignChoice[]> {
  const rows = await authedFetch<{ name: string; tracking_name: string; channels: string[] }[]>(
    `${campaigns(projectId)}/options`,
  )
  return rows.map((c) => ({ name: c.name, trackingName: c.tracking_name, channels: c.channels }))
}

/** The first campaign of a series: its own id when it is the first or a one-off. */
export const seriesOf = (c: Pick<Campaign, 'id' | 'seriesId'>): string => c.seriesId ?? c.id

/** Most campaigns looked through for a series (the list has no series filter). */
const SERIES_SCAN = 500

/** Every campaign of the series `seriesId` (the first one included), earliest start first. */
export async function listSeries(projectId: string, seriesId: string): Promise<Campaign[]> {
  const found: Campaign[] = []
  for (let offset = 0; offset < SERIES_SCAN; offset += PAGE_SIZE) {
    const page = await listCampaigns(projectId, { limit: PAGE_SIZE, offset })
    found.push(...page.items.filter((c) => seriesOf(c) === seriesId))
    if (offset + page.items.length >= page.total || page.items.length === 0) break
  }
  return found.sort((a, b) => (a.startDate ?? '').localeCompare(b.startDate ?? ''))
}

export async function getCampaign(projectId: string, campaignId: string): Promise<CampaignDetail> {
  return mapDetail(await authedFetch<ApiDetail>(`${campaigns(projectId)}/${campaignId}`))
}

export async function createCampaign(projectId: string, input: CampaignInput): Promise<Campaign> {
  return mapCampaign(
    await authedFetch<ApiCampaign>(campaigns(projectId), { method: 'POST', body: toApi(input) }),
  )
}

export type CampaignChanges = Partial<CampaignInput> & { recorded?: Recorded }

/** Change some fields. The server refuses (409) a stale version and fields locked by the status. */
export async function updateCampaign(
  projectId: string,
  campaignId: string,
  version: number,
  changes: CampaignChanges,
): Promise<CampaignDetail> {
  const { recorded, ...fields } = changes
  const body: Record<string, unknown> = { version, ...toApi(fields) }
  if (recorded) {
    body.recorded = {
      sent: recorded.sent,
      delivered: recorded.delivered,
      responded: recorded.responded,
      actual_spend: recorded.actualSpend,
    }
  }
  return mapDetail(
    await authedFetch<ApiDetail>(`${campaigns(projectId)}/${campaignId}`, {
      method: 'PATCH',
      body,
    }),
  )
}

/** Only a draft or cancelled campaign can be deleted. */
export const deleteCampaign = (projectId: string, campaignId: string): Promise<void> =>
  authedFetch<void>(`${campaigns(projectId)}/${campaignId}`, { method: 'DELETE' })

export type CampaignAction = 'schedule' | 'start' | 'complete' | 'cancel'

/** Move the campaign on: schedule, start (fixes an engagement audience), complete or cancel. */
export async function campaignAction(
  projectId: string,
  campaignId: string,
  action: CampaignAction,
  version: number,
): Promise<CampaignDetail> {
  return mapDetail(
    await authedFetch<ApiDetail>(`${campaigns(projectId)}/${campaignId}/actions`, {
      method: 'POST',
      body: { action, version },
    }),
  )
}

// --- previews -----------------------------------------------------------------------------------

export type AudiencePreview = {
  /** People the campaign would reach now, each counted once. */
  total: number
  /** The included lists' and segments' own counts added up. */
  picked: number
  /** People in more than one included list or segment, counted once. */
  duplicatesRemoved: number
  /** Unique people removed by the exclusions and skip rules. */
  excluded: number
  /** The included lists and segments with their own counts. */
  sources: { kind: 'list' | 'segment'; id: string; name: string; count: number }[]
}

/** Who an audience reaches right now, and how the duplicates and exclusions were handled. */
export async function previewAudience(
  projectId: string,
  audience: CampaignAudience,
  signal?: AbortSignal,
): Promise<AudiencePreview> {
  const r = await authedFetch<{
    total: number
    picked: number
    duplicates_removed: number
    excluded: number
    sources: AudiencePreview['sources']
  }>(`${campaigns(projectId)}/audience-preview`, {
    method: 'POST',
    body: audience,
    signal,
    quiet: true,
  })
  return {
    total: r.total,
    picked: r.picked,
    duplicatesRemoved: r.duplicates_removed,
    excluded: r.excluded,
    sources: r.sources,
  }
}

/** Leads and Marketing spend (rupees) already carrying a campaign name. */
export async function previewTracking(
  projectId: string,
  trackingName: string,
  signal?: AbortSignal,
): Promise<{ leads: number; spend: number }> {
  const r = await authedFetch<{ leads: number; spend: string }>(
    `${campaigns(projectId)}/tracking-preview`,
    { method: 'POST', body: { tracking_name: trackingName }, signal },
  )
  return { leads: r.leads, spend: Number(r.spend) }
}
