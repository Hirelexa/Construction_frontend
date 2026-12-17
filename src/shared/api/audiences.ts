/**
 * Lists and segments of a project's leads (`/projects/{id}/lead-lists`, `/lead-segments`).
 *
 * A list is a group of leads picked by hand; a segment is a saved set of rules whose members the
 * server works out every time it is asked. Both point at the same leads: nothing is copied, and the
 * server keeps a lead in a list at most once. Shared by the Campaign page and the Sales leads table.
 */
import { authedFetch } from '../auth/authedFetch'
import { allPages } from './projects'

// --- server values ------------------------------------------------------------------------------

export const LIST_CATEGORIES = [
  { id: 'event', label: 'Event' },
  { id: 'database', label: 'Database' },
  { id: 'project', label: 'Project' },
  { id: 'partner', label: 'Partner' },
  { id: 'sales', label: 'Sales shortlist' },
  { id: 'vip', label: 'VIP' },
  { id: 'import', label: 'Import' },
  { id: 'referral', label: 'Referral' },
  { id: 'other', label: 'Other' },
] as const
export type ListCategory = (typeof LIST_CATEGORIES)[number]['id']
export const categoryLabel = (id: string): string =>
  LIST_CATEGORIES.find((c) => c.id === id)?.label ?? id

export const LEAD_STATUS_VALUES = [
  'Not Contacted',
  'Active',
  'Interested',
  'Requested Callback',
  'Junk/Invalid',
  'Lost',
  'Converted to Opportunity',
] as const
export const QUALIFICATION_VALUES = ['Qualification Pending', 'Qualified', 'Unqualified'] as const
export const RATING_VALUES = ['Cold', 'Warm', 'Hot', 'Hold', 'Booked'] as const
export const LABEL_VALUES = [
  'Booked',
  'Prospect/Qualified',
  'Contacted',
  'Site Visit Scheduled',
  'Opportunity/ SV done',
  'Unqualified',
  'Lost',
  'Cold',
  'Warm',
  'Hot',
] as const

/** The most ids the server takes in one members call. */
const MEMBER_BATCH = 500

// --- lists --------------------------------------------------------------------------------------

type ApiList = {
  id: string
  name: string
  category: string
  description: string
  member_count: number
  created_by_name: string | null
  created_at: string
  updated_at: string
  version: number
}

export type LeadList = {
  id: string
  name: string
  category: string
  description: string
  memberCount: number
  createdByName: string | null
  createdAt: string
  updatedAt: string
  version: number
}

const mapList = (l: ApiList): LeadList => ({
  id: l.id,
  name: l.name,
  category: l.category,
  description: l.description,
  memberCount: l.member_count,
  createdByName: l.created_by_name,
  createdAt: l.created_at,
  updatedAt: l.updated_at,
  version: l.version,
})

export type ListInput = { name: string; category: string; description: string }

const lists = (projectId: string) => `/projects/${projectId}/lead-lists`

/** Every list of the project, sorted by name (all pages). */
export async function listLists(projectId: string): Promise<LeadList[]> {
  return (await allPages<ApiList>(lists(projectId), 100)).map(mapList)
}

/** A search and a page of a list or segment screen, like the Campaigns screen. */
export type AudienceQuery = { q?: string; limit?: number; offset?: number }

function pageParams(query: AudienceQuery): string {
  const params = new URLSearchParams()
  const q = query.q?.trim()
  if (q) params.set('q', q)
  params.set('limit', String(query.limit ?? 50))
  params.set('offset', String(query.offset ?? 0))
  return params.toString()
}

/** One page of the project's lists, sorted by name, matching `q` by name. */
export async function listListsPage(
  projectId: string,
  query: AudienceQuery = {},
): Promise<{ items: LeadList[]; total: number }> {
  const page = await authedFetch<{ items: ApiList[]; total: number }>(
    `${lists(projectId)}?${pageParams(query)}`,
  )
  return { items: page.items.map(mapList), total: page.total }
}

export async function getList(projectId: string, listId: string): Promise<LeadList> {
  return mapList(await authedFetch<ApiList>(`${lists(projectId)}/${listId}`))
}

export async function createList(projectId: string, input: ListInput): Promise<LeadList> {
  return mapList(await authedFetch<ApiList>(lists(projectId), { method: 'POST', body: input }))
}

export async function updateList(
  projectId: string,
  listId: string,
  version: number,
  input: Partial<ListInput>,
): Promise<LeadList> {
  return mapList(
    await authedFetch<ApiList>(`${lists(projectId)}/${listId}`, {
      method: 'PATCH',
      body: { version, ...input },
    }),
  )
}

export const deleteList = (projectId: string, listId: string): Promise<void> =>
  authedFetch<void>(`${lists(projectId)}/${listId}`, { method: 'DELETE' })

export type AddResult = { added: number; alreadyInList: number; skipped: number }

/** Add leads to a list, in batches the server accepts. Ids repeated across calls stay single. */
export async function addMembers(
  projectId: string,
  listId: string,
  leadIds: readonly string[],
): Promise<AddResult> {
  const total: AddResult = { added: 0, alreadyInList: 0, skipped: 0 }
  const unique = [...new Set(leadIds)]
  for (let i = 0; i < unique.length; i += MEMBER_BATCH) {
    const r = await authedFetch<{ added: number; already_in_list: number; skipped: number }>(
      `${lists(projectId)}/${listId}/members`,
      { method: 'POST', body: { lead_ids: unique.slice(i, i + MEMBER_BATCH) } },
    )
    total.added += r.added
    total.alreadyInList += r.already_in_list
    total.skipped += r.skipped
  }
  return total
}

export async function removeMembers(
  projectId: string,
  listId: string,
  leadIds: readonly string[],
): Promise<number> {
  let removed = 0
  const unique = [...new Set(leadIds)]
  for (let i = 0; i < unique.length; i += MEMBER_BATCH) {
    const r = await authedFetch<{ removed: number }>(
      `${lists(projectId)}/${listId}/members/remove`,
      { method: 'POST', body: { lead_ids: unique.slice(i, i + MEMBER_BATCH) } },
    )
    removed += r.removed
  }
  return removed
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** "12 leads added to Expo, 3 were already in it, 1 skipped": the toast after adding. */
export function addedMessage(r: AddResult, listName?: string): string {
  const parts = [`${plural(r.added, 'lead', 'leads')} added${listName ? ` to ${listName}` : ''}`]
  if (r.alreadyInList)
    parts.push(`${r.alreadyInList} ${r.alreadyInList === 1 ? 'was' : 'were'} already in it`)
  if (r.skipped) parts.push(`${r.skipped} skipped`)
  return parts.join(', ')
}

// --- segments -----------------------------------------------------------------------------------

export type YesNo = 'yes' | 'no'

/** Rating "Unknown": not rated. */
export const RATING_CHOICES = [
  ...RATING_VALUES.map((r) => ({ id: r as string, name: r as string })),
  { id: 'Unknown', name: 'Not rated' },
]

/** done / none: visits completed or not; scheduled: one coming up; missed / cancelled: the latest. */
export const SITE_VISIT_STATES = [
  { id: 'done', name: 'Done' },
  { id: 'none', name: 'Not yet' },
  { id: 'scheduled', name: 'Scheduled' },
  { id: 'missed', name: 'Missed' },
  { id: 'cancelled', name: 'Cancelled' },
] as const
export type SiteVisitState = (typeof SITE_VISIT_STATES)[number]['id']

export const CALL_OUTCOMES = [
  { id: 'connected', name: 'Connected' },
  { id: 'no_answer', name: 'No answer' },
  { id: 'busy', name: 'Busy' },
  { id: 'failed', name: 'Failed' },
] as const
export type CallOutcome = (typeof CALL_OUTCOMES)[number]['id']

export const CALL_DISPOSITIONS = [
  { id: 'hot_lead', name: 'Hot lead' },
  { id: 'warm_lead', name: 'Warm lead' },
  { id: 'cold_lead', name: 'Cold lead' },
  { id: 'not_interested', name: 'Not interested' },
  { id: 'callback_requested', name: 'Callback requested' },
  { id: 'wrong_person', name: 'Wrong person' },
  { id: 'dnc', name: 'Do not call' },
] as const
export type CallDisposition = (typeof CALL_DISPOSITIONS)[number]['id']

export const MESSAGE_CHANNELS = [
  { id: 'whatsapp', name: 'WhatsApp' },
  { id: 'sms', name: 'SMS' },
  { id: 'email', name: 'Email' },
  { id: 'call', name: 'Call' },
] as const
export type MessageChannel = (typeof MESSAGE_CHANNELS)[number]['id']

export const SOURCE_KINDS = [
  { id: 'offline', name: 'Physical marketing' },
  { id: 'digital', name: 'Digital marketing' },
  { id: 'built_in', name: 'Built-in' },
] as const
export type SourceKind = (typeof SOURCE_KINDS)[number]['id']

export const MESSAGE_STATUSES = [
  { id: 'queued', name: 'Queued' },
  { id: 'sent', name: 'Sent' },
  { id: 'delivered', name: 'Delivered' },
  { id: 'failed', name: 'Failed' },
  { id: 'skipped', name: 'Skipped' },
] as const
export type MessageStatus = (typeof MESSAGE_STATUSES)[number]['id']

/** The conditions a segment can use, as the server stores them. A list matches any of its values. */
export type SegmentConditions = {
  source_id?: string[]
  source_kind?: string[]
  status?: string[]
  qualification?: string[]
  rating?: string[]
  owner_id?: string[]
  unassigned?: boolean
  labels?: string[]
  campaign?: string
  created_within_days?: number
  inactive_for_days?: number
  site_visit?: SiteVisitState
  follow_up_due?: boolean
  list_id?: string
  /** Leads in any of these lists (combine 2+ lists into one segment). */
  in_lists?: string[]
  /** Budget at least this many rupees. */
  budget_min?: number
  /** Budget at most this many rupees. */
  budget_max?: number
  /** Looking for any of these (1 BHK … Commercial). */
  property_types?: string[]
  /** Buying within any of these (immediate, 30_days, …). */
  purchase_timeline?: string[]
  /** Living in any of these cities (the server ignores case). */
  cities?: string[]
  /** Absent: either. */
  nri?: 'yes' | 'no'
  /** Lead score at least this (0–100). */
  score_min?: number
  /** Lead score at most this (0–100). */
  score_max?: number
  /** no: no budget recorded. */
  budget_known?: YesNo
  /** no: no property type recorded. */
  property_type_known?: YesNo
  /** The opportunity is in any of these stages (by name, ignoring case). */
  opportunity_stage?: string[]
  /** A live booking (yes) or none (no). */
  booking?: YesNo
  email_replied?: YesNo
  ai_call_outcome?: CallOutcome[]
  ai_call_disposition?: CallDisposition[]
  /** A member of any of these campaigns (ids). */
  in_campaigns?: string[]
  /** Absent: any channel. Needs `message_status`. */
  message_channel?: MessageChannel
  /** A campaign or automation message (on `message_channel`) is in any of these states. */
  message_status?: MessageStatus[]
}

/** `all`: every condition must hold (the default, and not stored); `any`: one is enough. */
export type Match = 'all' | 'any'

/** A group of conditions, or the leads to leave out, combined by its own `match`. */
export type SegmentBlock = SegmentConditions & { match?: Match }

/**
 * A segment's rules. The top-level conditions combine by `match`; each group is one more term
 * beside them; leads matching `exclude` are left out. Rules saved before groups existed have
 * conditions only, which read as "all".
 */
export type SegmentRules = SegmentConditions & {
  match?: Match
  groups?: SegmentBlock[]
  exclude?: SegmentBlock
}

/** The most groups a segment can have (one level, no groups in groups). */
export const MAX_GROUPS = 5

const LIST_KEYS = [
  'source_id',
  'source_kind',
  'status',
  'qualification',
  'rating',
  'owner_id',
  'labels',
  'in_lists',
  'property_types',
  'purchase_timeline',
  'opportunity_stage',
  'ai_call_outcome',
  'ai_call_disposition',
  'in_campaigns',
  'message_status',
] as const

const YES_NO_KEYS = ['budget_known', 'property_type_known', 'booking', 'email_replied'] as const

/** The conditions without empty ones: what is sent, and what decides "no condition yet". */
export function cleanConditions(rules: SegmentConditions): SegmentConditions {
  const out: SegmentConditions = {}
  for (const key of LIST_KEYS) {
    const values = rules[key]
    if (values && values.length > 0) (out as Record<string, unknown>)[key] = values
  }
  for (const key of YES_NO_KEYS) if (rules[key]) out[key] = rules[key]
  // A channel means something only with the states of its messages; until one is ticked it waits.
  if (rules.message_channel && out.message_status) out.message_channel = rules.message_channel
  if (rules.unassigned) out.unassigned = true
  const campaign = rules.campaign?.trim()
  if (campaign) out.campaign = campaign
  for (const key of ['created_within_days', 'inactive_for_days'] as const) {
    const days = rules[key]
    if (days !== undefined && Number.isInteger(days) && days > 0) out[key] = days
  }
  if (rules.site_visit) out.site_visit = rules.site_visit
  if (rules.follow_up_due) out.follow_up_due = true
  if (rules.list_id) out.list_id = rules.list_id
  for (const key of ['budget_min', 'budget_max'] as const) {
    const rupees = rules[key]
    if (rupees !== undefined && Number.isFinite(rupees) && rupees > 0) out[key] = rupees
  }
  for (const key of ['score_min', 'score_max'] as const) {
    const score = rules[key]
    if (score !== undefined && Number.isInteger(score) && score >= 0 && score <= 100)
      out[key] = score
  }
  const cities = [...new Set((rules.cities ?? []).map((c) => c.trim()).filter(Boolean))]
  if (cities.length > 0) out.cities = cities
  if (rules.nri) out.nri = rules.nri
  return out
}

const hasConditions = (rules: SegmentConditions): boolean =>
  Object.keys(cleanConditions(rules)).length > 0

const cleanBlock = (block: SegmentBlock): SegmentBlock => ({
  ...cleanConditions(block),
  ...(block.match === 'any' && { match: 'any' as const }),
})

/**
 * The rules as they are sent: no empty conditions, no `match` where it is "all", and no group or
 * leave-out block without a condition (one still being filled in is left out, not refused).
 */
export function cleanRules(rules: SegmentRules): SegmentRules {
  const out: SegmentRules = cleanBlock(rules)
  const groups = (rules.groups ?? []).filter(hasConditions).map(cleanBlock)
  if (groups.length > 0) out.groups = groups
  if (rules.exclude && hasConditions(rules.exclude)) out.exclude = cleanBlock(rules.exclude)
  return out
}

/** The server sends money as decimal strings ("10000000.00"); the screens work in numbers. */
const blockNumbers = <T extends SegmentConditions>(block: T): T => ({
  ...block,
  ...(block.budget_min !== undefined && { budget_min: Number(block.budget_min) }),
  ...(block.budget_max !== undefined && { budget_max: Number(block.budget_max) }),
})

const withNumbers = (rules: SegmentRules): SegmentRules => ({
  ...blockNumbers(rules),
  ...(rules.groups && { groups: rules.groups.map(blockNumbers) }),
  ...(rules.exclude && { exclude: blockNumbers(rules.exclude) }),
})

/** At least one condition, at the top, in a group or in the leave-out block. */
export const hasRules = (rules: SegmentRules): boolean => {
  const clean = cleanRules(rules)
  return hasConditions(clean) || !!clean.groups || !!clean.exclude
}

/** A group or leave-out block that is there but has no condition yet. */
export const emptyBlocks = (rules: SegmentRules): boolean =>
  (rules.groups ?? []).some((g) => !hasConditions(g)) ||
  (rules.exclude !== undefined && !hasConditions(rules.exclude))

type ApiSegment = {
  id: string
  name: string
  description: string
  rules: SegmentRules
  member_count: number
  created_by_name: string | null
  created_at: string
  updated_at: string
  version: number
}

export type Segment = {
  id: string
  name: string
  description: string
  rules: SegmentRules
  memberCount: number
  createdByName: string | null
  createdAt: string
  updatedAt: string
  version: number
}

const mapSegment = (s: ApiSegment): Segment => ({
  id: s.id,
  name: s.name,
  description: s.description,
  rules: withNumbers(s.rules),
  memberCount: s.member_count,
  createdByName: s.created_by_name,
  createdAt: s.created_at,
  updatedAt: s.updated_at,
  version: s.version,
})

export type SegmentInput = { name: string; description: string; rules: SegmentRules }

const segments = (projectId: string) => `/projects/${projectId}/lead-segments`

export async function listSegments(projectId: string): Promise<Segment[]> {
  return (await allPages<ApiSegment>(segments(projectId), 100)).map(mapSegment)
}

/** One page of the project's segments, matching `q` by name. */
export async function listSegmentsPage(
  projectId: string,
  query: AudienceQuery = {},
): Promise<{ items: Segment[]; total: number }> {
  const page = await authedFetch<{ items: ApiSegment[]; total: number }>(
    `${segments(projectId)}?${pageParams(query)}`,
  )
  return { items: page.items.map(mapSegment), total: page.total }
}

export async function getSegment(projectId: string, segmentId: string): Promise<Segment> {
  return mapSegment(await authedFetch<ApiSegment>(`${segments(projectId)}/${segmentId}`))
}

export async function createSegment(projectId: string, input: SegmentInput): Promise<Segment> {
  return mapSegment(
    await authedFetch<ApiSegment>(segments(projectId), {
      method: 'POST',
      body: { ...input, rules: cleanRules(input.rules) },
    }),
  )
}

export async function updateSegment(
  projectId: string,
  segmentId: string,
  version: number,
  input: SegmentInput,
): Promise<Segment> {
  return mapSegment(
    await authedFetch<ApiSegment>(`${segments(projectId)}/${segmentId}`, {
      method: 'PATCH',
      body: { version, ...input, rules: cleanRules(input.rules) },
    }),
  )
}

export const deleteSegment = (projectId: string, segmentId: string): Promise<void> =>
  authedFetch<void>(`${segments(projectId)}/${segmentId}`, { method: 'DELETE' })

/** A message channel is chosen but not what happened to its messages: the server refuses it. */
export const channelWithoutStatus = (c: SegmentConditions): boolean =>
  !!c.message_channel && !c.message_status?.length

/** The leads the rules match, and the leads the viewer may see in all (0 when not known). */
export type SegmentPreview = { count: number; ofTotal: number }

/** How many leads the rules match right now (the builder's live count). */
export async function previewSegment(
  projectId: string,
  rules: SegmentRules,
  signal?: AbortSignal,
): Promise<SegmentPreview> {
  const r = await authedFetch<{ count: number; of_total?: number }>(
    `${segments(projectId)}/preview`,
    { method: 'POST', body: { rules: cleanRules(rules) }, signal },
  )
  return { count: r.count, ofTotal: r.of_total ?? 0 }
}

/** Values to choose from in the builder: the labels in use (most used first) and the stages. */
export type SegmentOptions = {
  labels: { label: string; leads: number }[]
  opportunityStages: string[]
}

export async function loadSegmentOptions(projectId: string): Promise<SegmentOptions> {
  const r = await authedFetch<{
    labels: { label: string; leads: number }[]
    opportunity_stages: string[]
  }>(`${segments(projectId)}/options`)
  return { labels: r.labels, opportunityStages: r.opportunity_stages }
}

// --- members: the leads endpoint, filtered by list or segment -----------------------------------

type ApiLeadRow = {
  id: string
  lead_number: string
  first_name: string
  last_name: string
  email: string | null
  phone: string | null
  status: string
  rating: string | null
  source_name: string | null
  source_kind?: string | null
  owner_name: string | null
  labels: string[]
  /** Rupees as a decimal string; older servers leave it out. */
  budget?: string | null
  created_at: string
}

export type MemberRow = {
  id: string
  number: string
  name: string
  phone: string | null
  email: string | null
  status: string
  rating: string | null
  sourceName: string | null
  sourceKind: string | null
  ownerName: string | null
  labels: string[]
  budget: number | null
  createdAt: string
}

const mapMember = (r: ApiLeadRow): MemberRow => ({
  id: r.id,
  number: r.lead_number,
  name: `${r.first_name} ${r.last_name}`.trim() || r.lead_number,
  phone: r.phone,
  email: r.email,
  status: r.status,
  rating: r.rating,
  sourceName: r.source_name,
  sourceKind: r.source_kind ?? null,
  ownerName: r.owner_name,
  labels: r.labels,
  budget: r.budget == null ? null : Number(r.budget),
  createdAt: r.created_at,
})

export type MemberPage = { items: MemberRow[]; nextCursor: string | null }

export type MemberQuery = {
  listId?: string
  segmentId?: string
  /** A campaign's people: its fixed members once started, its live audience or tracked leads. */
  campaignId?: string
  sourceKind?: readonly string[]
  labels?: readonly string[]
  q?: string
  cursor?: string | null
  limit?: number
}

/**
 * One page of leads: a list's, a segment's or a campaign's people, or a plain search when none is
 * given.
 */
export async function loadMembers(
  projectId: string,
  query: MemberQuery,
  signal?: AbortSignal,
): Promise<MemberPage> {
  const params = new URLSearchParams()
  if (query.listId) params.set('list_id', query.listId)
  if (query.segmentId) params.set('segment_id', query.segmentId)
  if (query.campaignId) params.set('campaign_id', query.campaignId)
  for (const kind of query.sourceKind ?? []) params.append('source_kind', kind)
  for (const label of query.labels ?? []) if (label.trim()) params.append('label', label.trim())
  const q = query.q?.trim()
  if (q) params.set('q', q)
  params.set('limit', String(query.limit ?? 25))
  if (query.cursor) params.set('cursor', query.cursor)
  const page = await authedFetch<{ items: ApiLeadRow[]; next_cursor: string | null }>(
    `/projects/${projectId}/leads?${params.toString()}`,
    { signal },
  )
  return { items: page.items.map(mapMember), nextCursor: page.next_cursor }
}

// --- lookups for the segment builder ------------------------------------------------------------

export type Named = { id: string; name: string }

/** Active lead sources of the organization. */
export async function loadSources(): Promise<Named[]> {
  const r = await authedFetch<{ items: { id: string; name: string; is_active: boolean }[] }>(
    '/lead-sources',
  )
  return r.items.filter((s) => s.is_active).map((s) => ({ id: s.id, name: s.name }))
}

/** The organization's people, when the caller may list them; otherwise none. */
export async function loadOwners(): Promise<Named[]> {
  try {
    const r = await authedFetch<{ items: { id: string; name: string }[] }>('/admin/users?limit=100')
    return r.items.map((u) => ({ id: u.id, name: u.name }))
  } catch {
    return []
  }
}
