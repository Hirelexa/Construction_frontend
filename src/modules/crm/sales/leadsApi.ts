/**
 * The Leads screens' connection to the backend (`/projects/{id}/leads`, `/lead-sources`, see the
 * backend's docs/LEADS_REQUIREMENTS.md). The list is loaded once per project and mapped to the
 * UI's `Lead`; every change goes to the server and the list is loaded again, so what is on screen
 * is what the server holds. Fields the backend does not hold (ad block details, profile) stay empty.
 */
import { ApiError } from '@shared/api/client'
import { findProjectId } from '@shared/api/projects'
import type { ScoreBand, ScoreFactor } from '@shared/api/scoring'
import { authedFetch } from '@shared/auth/authedFetch'
import { saveFile } from '@shared/utils/fileSource'
import { sortTypes, type PurchaseTimeline } from '@shared/utils/leadPreferences'
import { CURRENT_USER_ID } from './constants'
import { IMPORT_SOURCE, isImportSource } from './importSource'
import type {
  Activity,
  ActivityType,
  CallLog,
  Email,
  Label,
  Lead,
  LeadDocument,
  LeadStatus,
  Note,
  Rating,
  SiteVisit,
  SiteVisitStatus,
  Task,
  User,
} from './types'

type ApiLeadRow = {
  id: string
  lead_number: string
  first_name: string
  last_name: string
  email: string | null
  phone: string | null
  status: LeadStatus
  qualification_status: Lead['qualificationStatus']
  rating: Rating | null
  source_name: string | null
  sub_source_name: string | null
  source_kind?: 'digital' | 'offline' | 'built_in' | null
  /** The channel partner who brought the lead; older servers leave these out. */
  partner_id?: string | null
  partner_name?: string | null
  campaign: string | null
  owner_id: string | null
  owner_name: string | null
  next_follow_up_at: string | null
  site_visit_count: number
  labels: string[]
  /** Rupees as a decimal string, e.g. "14000000.00". */
  budget: string | null
  lost_reason: string | null
  /** What the buyer is looking for; older servers leave these out. */
  property_types?: string[]
  purchase_timeline?: PurchaseTimeline | null
  city?: string | null
  nri?: boolean
  duplicate_count: number
  notes_count: number
  latest_note?: string | null
  latest_note_at?: string | null
  email_replied?: boolean
  latest_whatsapp_status?: string | null
  latest_email_status?: string | null
  latest_call_outcome?: string | null
  latest_call_disposition?: string | null
  is_favourite: boolean
  created_at: string
  activity_at: string
  /** 0–100 and its band; older servers leave them out. */
  score?: number | null
  score_band?: ScoreBand | null
}
type ApiPage = { items: ApiLeadRow[]; next_cursor: string | null }
type ApiSource = {
  id: string
  name: string
  is_active: boolean
  sub_sources: { id: string; name: string; is_active: boolean }[]
}
type ApiActivity = {
  id: string
  type: string
  actor_label: string
  detail: string
  created_at: string
  /** On a follow-up: when it is due. */
  follow_up_at?: string | null
  /** On a follow_up_done: the follow-up it completes. */
  ref_id?: string | null
}
type ApiDetail = ApiLeadRow & { version: number; activities: ApiActivity[] }

const MAX_PAGES = 20
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** A server id (the demo data uses short local ids, which never go to the server). */
export const isServerId = (id: string): boolean => UUID.test(id)

// The screens know the signed-in person as CURRENT_USER_ID; the server knows them by their own id.
let meServerId: string | null = null
export const setMe = (id: string | null): void => {
  meServerId = id
}
export const uiUser = (id: string | null | undefined): string | undefined =>
  id ? (id === meServerId ? CURRENT_USER_ID : id) : undefined
export const serverUser = (id: string | null | undefined): string | undefined =>
  id === CURRENT_USER_ID ? (meServerId ?? undefined) : (id ?? undefined)

/** The signed-in person and the organization's people (the people list needs a manager's rights). */
export async function loadPeople(): Promise<{ me: User | null; users: User[] }> {
  // Both requests go out together; the list is filtered once "me" is known.
  const [self, page] = await Promise.allSettled([
    authedFetch<{ id: string; name: string }>('/auth/me'),
    authedFetch<{ items: { id: string; name: string }[] }>('/admin/users?limit=100&module=crm'),
  ])
  let me: User | null = null
  if (self.status === 'fulfilled') {
    setMe(self.value.id)
    me = {
      id: CURRENT_USER_ID,
      name: self.value.name,
      initials: initialsOf(self.value.name),
      role: 'Sales',
    }
  } else {
    setMe(null)
  }
  // Without the right to list people, the owners seen on the leads are used.
  const users: User[] =
    page.status === 'fulfilled'
      ? page.value.items
          .filter((u) => u.id !== meServerId)
          .map((u) => ({ id: u.id, name: u.name, initials: initialsOf(u.name), role: 'Sales' }))
      : []
  return { me, users }
}

function splitPhone(phone: string | null): { countryCode: string; mobile: string } {
  if (!phone) return { countryCode: '+91', mobile: '' }
  const match = /^(\+91)(\d+)$/.exec(phone)
  return match ? { countryCode: match[1]!, mobile: match[2]! } : { countryCode: '', mobile: phone }
}

export function mapLead(row: ApiLeadRow): Lead {
  const { countryCode, mobile } = splitPhone(row.phone)
  return {
    id: row.id,
    leadId: row.lead_number,
    firstName: row.first_name,
    lastName: row.last_name,
    email: row.email ?? '',
    countryCode,
    mobile,
    secondaryNumbers: [],
    source: row.source_name ?? '',
    subSource: row.sub_source_name ?? '',
    sourceKind: row.source_kind ?? undefined,
    partnerId: row.partner_id ?? undefined,
    partnerName: row.partner_name ?? undefined,
    campaign: row.campaign ?? '',
    sourceUpdatedAt: row.created_at,
    leadOwnerId: uiUser(row.owner_id),
    status: row.status,
    qualificationStatus: row.qualification_status,
    labels: row.labels as Label[],
    rating: row.rating ?? undefined,
    isFavourite: row.is_favourite,
    createdAt: row.created_at,
    description: '',
    ad: {},
    activityAt: row.activity_at,
    nextFollowUpAt: row.next_follow_up_at ?? undefined,
    siteVisitCompletedCount: row.site_visit_count,
    budget: row.budget == null ? undefined : Number(row.budget),
    lostReason: row.lost_reason ?? undefined,
    propertyTypes: sortTypes(row.property_types ?? []),
    purchaseTimeline: row.purchase_timeline ?? undefined,
    city: row.city ?? undefined,
    nri: row.nri ?? false,
    profile: {},
    reEngagedCount: 0,
    ivrMissed: false,
    emailReplied: row.email_replied ?? false,
    latestNote: row.latest_note ?? undefined,
    latestNoteAt: row.latest_note_at ?? undefined,
    latestWhatsappStatus: row.latest_whatsapp_status ?? undefined,
    latestEmailStatus: row.latest_email_status ?? undefined,
    latestCallOutcome: row.latest_call_outcome ?? undefined,
    latestCallDisposition: row.latest_call_disposition ?? undefined,
    duplicateCount: row.duplicate_count,
    notesTotal: row.notes_count,
    score: row.score ?? undefined,
    scoreBand: row.score_band ?? undefined,
  }
}

const initialsOf = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('')

export type LiveLeads = { projectId: string; leads: Lead[]; owners: User[] }

/** Every lead of the backend project named `projectName` (bounded), or null if it has none. */
export async function loadLiveLeads(projectName: string): Promise<LiveLeads | null> {
  const projectId = await findProjectId(projectName)
  if (!projectId) return null
  const rows: ApiLeadRow[] = []
  let cursor = ''
  for (let i = 0; i < MAX_PAGES; i += 1) {
    const page = await authedFetch<ApiPage>(
      `/projects/${projectId}/leads?limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
    )
    rows.push(...page.items)
    if (!page.next_cursor) break
    cursor = page.next_cursor
  }
  const owners = new Map<string, User>()
  for (const r of rows) {
    if (r.owner_id && r.owner_name && r.owner_id !== meServerId && !owners.has(r.owner_id)) {
      owners.set(r.owner_id, {
        id: r.owner_id,
        name: r.owner_name,
        initials: initialsOf(r.owner_name),
        role: 'Sales',
      })
    }
  }
  return { projectId, leads: rows.map(mapLead), owners: [...owners.values()] }
}

/** One server-paginated page of leads (`limit=20` by default) plus total count. */
export async function loadLiveLeadPage(
  projectId: string,
  opts: {
    limit?: number
    cursor?: string
    sourceId?: string
    status?: string
    qualification?: string
    ownerId?: string
    followUpDue?: boolean
    q?: string
  } = {},
): Promise<{ leads: Lead[]; owners: User[]; nextCursor: string | null; total: number }> {
  const listParams = new URLSearchParams()
  const statsParams = new URLSearchParams()
  if (opts.sourceId) {
    listParams.set('source_id', opts.sourceId)
    statsParams.set('source_id', opts.sourceId)
  }
  if (opts.status) {
    listParams.set('status', opts.status)
    statsParams.set('status', opts.status)
  }
  if (opts.qualification) {
    listParams.set('qualification', opts.qualification)
    statsParams.set('qualification', opts.qualification)
  }
  if (opts.ownerId) {
    listParams.set('owner_id', opts.ownerId)
    statsParams.set('owner_id', opts.ownerId)
  }
  if (opts.followUpDue) {
    listParams.set('follow_up_due', 'true')
    statsParams.set('follow_up_due', 'true')
  }
  if (opts.q?.trim()) {
    listParams.set('q', opts.q.trim())
    statsParams.set('q', opts.q.trim())
  }
  listParams.set('limit', String(opts.limit ?? 20))
  if (opts.cursor) listParams.set('cursor', opts.cursor)
  statsParams.set('group_by', 'status')

  const [page, stats] = await Promise.all([
    authedFetch<ApiPage>(`/projects/${projectId}/leads?${listParams.toString()}`),
    authedFetch<{ total: number }>(
      `/projects/${projectId}/leads/stats?${statsParams.toString()}`,
    ).catch(() => ({ total: 0 })),
  ])
  const owners = new Map<string, User>()
  for (const r of page.items) {
    if (r.owner_id && r.owner_name && r.owner_id !== meServerId && !owners.has(r.owner_id)) {
      owners.set(r.owner_id, {
        id: r.owner_id,
        name: r.owner_name,
        initials: initialsOf(r.owner_name),
        role: 'Sales',
      })
    }
  }
  return {
    leads: page.items.map(mapLead),
    owners: [...owners.values()],
    nextCursor: page.next_cursor,
    total: stats.total || page.items.length,
  }
}

async function sources(): Promise<ApiSource[]> {
  return (await authedFetch<{ items: ApiSource[] }>('/lead-sources')).items
}

export type CreateLeadBody = {
  firstName: string
  lastName?: string
  mobile: string
  countryCode?: string
  email?: string
  source: string
  subSource: string
  /** The channel partner who brought the lead. */
  partnerId?: string
  campaign?: string
  ownerId?: string
  description?: string
  budget?: number
  propertyTypes?: string[]
  purchaseTimeline?: PurchaseTimeline
  city?: string
  nri?: boolean
}

export type CreateLeadResult = {
  outcome: 'created' | 'duplicate'
  lead_id: string
  lead_number: string
}

export async function createLeadApi(
  projectId: string,
  input: CreateLeadBody,
): Promise<CreateLeadResult> {
  const { sourceId, subSourceId } = await findSourceIds(input.source, input.subSource)
  return authedFetch<CreateLeadResult>(`/projects/${projectId}/leads`, {
    method: 'POST',
    body: {
      source_id: sourceId,
      sub_source_id: subSourceId,
      partner_id: input.partnerId ?? null,
      first_name: input.firstName,
      last_name: input.lastName || null,
      phone: input.mobile.trim().startsWith('+')
        ? input.mobile.trim()
        : `${input.countryCode ?? '+91'}${input.mobile.trim()}`,
      email: input.email || null,
      campaign: input.campaign || null,
      description: input.description ?? '',
      owner_id: serverUser(input.ownerId) ?? null,
      budget: input.budget ?? null,
      property_types: input.propertyTypes ?? [],
      purchase_timeline: input.purchaseTimeline ?? null,
      city: input.city?.trim() || null,
      nri: input.nri ?? false,
    },
  })
}

type Action = {
  action: 'assign' | 'set_status' | 'archive' | 'restore' | 'favourite' | 'unfavourite'
  lead_ids: string[]
  owner_id?: string | null
  status?: LeadStatus
  lost_reason?: string
}

export async function leadAction(projectId: string, body: Action): Promise<void> {
  if (body.lead_ids.length === 0) return
  await authedFetch(`/projects/${projectId}/leads/actions`, { method: 'POST', body })
}

/** The leads a channel partner brought to this project (as many as the person may see), newest first. */
export async function listLeadsOfPartner(
  projectId: string,
  partnerId: string,
  limit = 50,
): Promise<{ leads: Lead[]; more: boolean }> {
  const query = new URLSearchParams({ partner_id: partnerId, limit: String(limit) })
  const page = await authedFetch<ApiPage>(`/projects/${projectId}/leads?${query.toString()}`)
  return { leads: page.items.map(mapLead), more: page.next_cursor !== null }
}

/** The project's deactivated (archived) leads, newest activity first, for reactivating. */
export async function loadDeactivatedLeads(projectId: string): Promise<Lead[]> {
  const page = await authedFetch<ApiPage>(`/projects/${projectId}/leads?archived=true&limit=100`)
  return page.items.map(mapLead)
}

const notFound = (what: string): ApiError =>
  new ApiError(
    404,
    'source_not_found',
    `${what} Someone who manages sources can add it on Marketing, under Manage sources.`,
  )

/**
 * The ids of a source and a sub-source from their names, for adding a lead or changing its source.
 * One that is not there is an error: sources are only ever added by a person on Marketing, because
 * each one is a channel there. An empty sub-source name means none (`null`), which is how a source
 * without sub-sources is used.
 */
export async function findSourceIds(
  name: string,
  subName: string,
): Promise<{ sourceId: string; subSourceId: string | null }> {
  const found = (await sources()).find((s) => s.name.toLowerCase() === name.toLowerCase())
  if (!found) throw notFound(`The source ${name} does not exist.`)
  if (!subName) return { sourceId: found.id, subSourceId: null }
  const sub = found.sub_sources.find((s) => s.name.toLowerCase() === subName.toLowerCase())
  if (!sub) throw notFound(`${name} has no sub-source called ${subName}.`)
  return { sourceId: found.id, subSourceId: sub.id }
}

export type FieldPatch = Partial<{
  /** A source and sub-source by id (see `findSourceIds`); the sub-source `null` clears it. */
  sourceId: string
  subSourceId: string | null
  /** The channel partner who brought the lead; `null` takes the partner off. */
  partnerId: string | null
  firstName: string
  lastName: string
  email: string
  mobile: string
  countryCode: string
  campaign: string
  rating: Rating
  qualificationStatus: Lead['qualificationStatus']
  company: string
  designation: string
  age: number
  annualIncome: string
  referralName: string
  labels: string[]
  /** `null` clears it. */
  budget: number | null
  propertyTypes: string[]
  /** `null` clears it. */
  purchaseTimeline: PurchaseTimeline | null
  /** Empty clears it. */
  city: string
  nri: boolean
}>

/** Edit fields. The server wants the version the edit is based on, so the lead is read first. */
export async function patchLeadFields(
  projectId: string,
  leadId: string,
  patch: FieldPatch,
): Promise<void> {
  const current = await authedFetch<ApiDetail>(`/projects/${projectId}/leads/${leadId}`)
  const body: Record<string, unknown> = { version: current.version }
  if (patch.firstName !== undefined) body.first_name = patch.firstName
  if (patch.lastName !== undefined) body.last_name = patch.lastName
  if (patch.email !== undefined) body.email = patch.email || null
  if (patch.mobile !== undefined) body.phone = `${patch.countryCode ?? '+91'}${patch.mobile}`
  if (patch.sourceId !== undefined) body.source_id = patch.sourceId
  if (patch.subSourceId !== undefined) body.sub_source_id = patch.subSourceId
  if (patch.partnerId !== undefined) body.partner_id = patch.partnerId
  if (patch.campaign !== undefined) body.campaign = patch.campaign
  if (patch.rating !== undefined) body.rating = patch.rating
  if (patch.qualificationStatus !== undefined) body.qualification_status = patch.qualificationStatus
  if (patch.company !== undefined) body.company = patch.company
  if (patch.designation !== undefined) body.designation = patch.designation
  if (patch.age !== undefined) body.age = patch.age
  if (patch.annualIncome !== undefined) body.annual_income = patch.annualIncome
  if (patch.referralName !== undefined) body.referral_name = patch.referralName
  if (patch.labels !== undefined) body.labels = patch.labels
  if (patch.budget !== undefined) body.budget = patch.budget
  if (patch.propertyTypes !== undefined) body.property_types = patch.propertyTypes
  if (patch.purchaseTimeline !== undefined) body.purchase_timeline = patch.purchaseTimeline
  if (patch.city !== undefined) body.city = patch.city.trim() || null
  if (patch.nri !== undefined) body.nri = patch.nri
  if (Object.keys(body).length === 1) return
  await authedFetch(`/projects/${projectId}/leads/${leadId}`, { method: 'PATCH', body })
}

/** What the server keeps on a lead's timeline: a note, a call, or a follow-up with its due time. */
export type ActivityBody =
  | { type: 'note' | 'call'; detail: string }
  | { type: 'follow_up'; detail: string; follow_up_at: string }

export async function addActivityApi(
  projectId: string,
  leadId: string,
  body: ActivityBody,
): Promise<void> {
  await authedFetch(`/projects/${projectId}/leads/${leadId}/activities`, {
    method: 'POST',
    body: { ...body, detail: body.detail.slice(0, 1000) },
  })
}

export type AiCall = {
  id: string
  status: 'queued' | 'ringing' | 'completed' | 'failed' | 'unknown'
  outcome: 'connected' | 'no_answer' | 'busy' | 'failed' | null
  disposition:
    | 'hot_lead'
    | 'warm_lead'
    | 'cold_lead'
    | 'not_interested'
    | 'callback_requested'
    | 'wrong_person'
    | 'dnc'
    | null
  duration_seconds: number | null
  summary: string | null
  callback_at: string | null
  site_visit_at: string | null
  created_at: string
}

export type AiCallDetail = AiCall & {
  transcript: string | null
  qualification: Record<string, unknown>
}

const aiCallsPath = (projectId: string, leadId: string) =>
  `/projects/${projectId}/leads/${leadId}/ai-calls`

export async function startAiCallApi(
  projectId: string,
  leadId: string,
  idempotencyKey: string,
): Promise<AiCall> {
  return authedFetch<AiCall>(aiCallsPath(projectId, leadId), {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: { consent_confirmed: true },
  })
}

export async function listAiCallsApi(projectId: string, leadId: string): Promise<AiCall[]> {
  const result = await authedFetch<{ items: AiCall[] }>(aiCallsPath(projectId, leadId))
  return result.items
}

export async function getAiCallApi(
  projectId: string,
  leadId: string,
  callId: string,
): Promise<AiCallDetail> {
  return authedFetch<AiCallDetail>(`${aiCallsPath(projectId, leadId)}/${callId}`)
}

/** Mark a follow-up done. The server adds a completion entry; the follow-up itself stays. */
export async function completeFollowUpApi(
  projectId: string,
  leadId: string,
  activityId: string,
): Promise<void> {
  await authedFetch(`/projects/${projectId}/leads/${leadId}/activities/${activityId}/complete`, {
    method: 'POST',
  })
}

export const addNoteApi = (projectId: string, leadId: string, text: string): Promise<void> =>
  addActivityApi(projectId, leadId, { type: 'note', detail: text })

const pad2 = (n: number) => String(n).padStart(2, '0')

/** A date as the local `YYYY-MM-DDTHH:mm:ss` the screens use. */
export const localIso = (d: Date): string =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`

/**
 * A task's text. Its due time travels in its own field (`follow_up_at`). Follow-ups written before
 * that field existed carry the due time inside the text as "[due ...]"; `decodeTask` still reads
 * those.
 */
const DUE = /^([\s\S]*) \[due (\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?)\]$/

export function taskText(title: string, remarks = ''): string {
  const text = remarks.trim() ? `${title.trim()} — ${remarks.trim()}` : title.trim()
  return text.slice(0, 900)
}

export function decodeTask(detail: string): { title: string; dueAt: string | null } {
  const m = DUE.exec(detail)
  return m ? { title: m[1], dueAt: m[2] } : { title: detail, dueAt: null }
}

/** Why the server refused a row (counted from 2, like a spreadsheet). One refused row stops the file. */
export type ImportIssue = { row: number; field?: string | null; message: string }

export type ImportReport = {
  created: number
  duplicates: number
  errors: ImportIssue[]
  list_added?: number
  list_already?: number
}

/**
 * The headings a file may use for each of these columns, in lower case: the template's own, and the
 * ones the server knows (`ALIASES` in the backend's `leads/importer.py`). A heading missing here
 * would drop the column without a word, so the two lists are kept the same.
 */
const HEADINGS = {
  channel: ['channel', 'source', 'lead source', 'lead_source'],
  subSource: ['sub_source', 'sub source', 'sub-source', 'subsource'],
  campaign: ['campaign', 'campaign name', 'campaign_name'],
  notes: ['notes', 'description', 'note', 'remarks', 'message'],
} as const satisfies Record<string, readonly string[]>

/** The position of a column, by its heading; -1 when the file has none. */
export const columnOf = (rows: readonly string[][], column: keyof typeof HEADINGS): number => {
  const names: readonly string[] = HEADINGS[column]
  return (rows[0] ?? []).findIndex((h) => names.includes(h.trim().toLowerCase()))
}

/**
 * Import rows as leads. Each row keeps the channel, campaign and notes the file gives it; a row with
 * no channel goes under `IMPORT_SOURCE`, and the file is refused when there is no such source. With
 * `listId` the server also adds them to that list: people who are already leads are matched, never
 * created twice, and each lands in the list once.
 */
export async function importCsv(
  projectId: string,
  rows: string[][],
  listId?: string,
): Promise<ImportReport> {
  const body = rows.slice(1)
  // These columns are found by their heading, so a file with other columns there is not misread.
  const channel = columnOf(rows, 'channel')
  const subSource = columnOf(rows, 'subSource')
  const named = [
    channel,
    ...(subSource >= 0 ? [subSource] : []),
    columnOf(rows, 'campaign'),
    columnOf(rows, 'notes'),
  ]
  const tail = [7, 8, 9, 10, 11].map((i) => (named.includes(i) ? -1 : i))
  const quote = (v: string) => `"${v.replace(/"/g, '""')}"`
  const csv = [
    `first_name,last_name,phone,email,source,${subSource >= 0 ? 'sub_source,' : ''}campaign,notes,budget,bhk,timeline,city,nri`,
    // The template's columns: firstName, lastName, mobile, email, channel, campaign, notes, budget,
    // bhk, timeline, city, nri. Files made before the last four existed simply leave them empty.
    ...body.map((r) =>
      [0, 1, 2, 3, ...named, ...tail].map((i) => quote(r[i] ?? '')).join(','),
    ),
  ].join('\n')
  const query = new URLSearchParams({ dry_run: 'false' })
  if (body.some((r) => r.some((c) => c?.trim()) && !r[channel]?.trim())) {
    const fallback = (await sources()).find((s) => isImportSource(s.name) && s.is_active)
    if (!fallback) {
      throw new ApiError(
        404,
        'source_not_found',
        `Nothing was imported. Some rows do not name a channel. Fill in the channel column for every row, or ask someone who manages sources to add one called ${IMPORT_SOURCE} on Marketing, under Manage sources.`,
      )
    }
    query.set('source_id', fallback.id)
  }
  if (listId) query.set('list_id', listId)
  return authedFetch<ImportReport>(`/projects/${projectId}/leads/import?${query}`, {
    method: 'POST',
    body: new Blob([csv], { type: 'text/csv' }),
    headers: { 'Content-Type': 'text/csv' },
  })
}

const TYPE: Record<string, ActivityType> = {
  note: 'Notes',
  call: 'Calls Logged',
  email: 'Notes',
  follow_up: 'Tasks Activity',
  follow_up_done: 'Tasks Activity',
  status_change: 'Status Changes',
}

export type LeadTimeline = {
  activities: Activity[]
  notes: Note[]
  calls: CallLog[]
  tasks: Task[]
  emails: Email[]
}

/**
 * The lead's latest timeline entries (the server bounds them), and the notes, calls and tasks that
 * are among them. This is what the Notes, Calls and Tasks tabs show: what the server holds.
 */
export async function loadLeadTimeline(projectId: string, leadId: string): Promise<LeadTimeline> {
  const detail = await authedFetch<ApiDetail>(
    `/projects/${projectId}/leads/${leadId}?include=activities`,
  )
  const out: LeadTimeline = { activities: [], notes: [], calls: [], tasks: [], emails: [] }
  // When each follow-up was completed: a completion entry points at the follow-up it completes.
  const doneAt = new Map<string, string>()
  for (const a of detail.activities) {
    if (a.type === 'follow_up_done' && a.ref_id)
      doneAt.set(a.ref_id, localIso(new Date(a.created_at)))
  }
  for (const a of detail.activities) {
    const when = localIso(new Date(a.created_at))
    const decoded = a.type === 'follow_up' ? decodeTask(a.detail) : null
    const task = decoded
      ? {
          title: decoded.title,
          dueAt: a.follow_up_at ? localIso(new Date(a.follow_up_at)) : decoded.dueAt,
        }
      : null
    if (a.type === 'note') {
      out.notes.push({
        id: a.id,
        entityId: leadId,
        text: a.detail,
        createdById: '',
        createdBy: a.actor_label,
        createdAt: when,
      })
    } else if (a.type === 'call') {
      out.calls.push({
        id: a.id,
        entityId: leadId,
        summary: a.detail,
        date: when.slice(0, 10),
        startTime: when.slice(11, 16),
        durationSec: 0,
        loggedById: '',
        loggedBy: a.actor_label,
        loggedAt: when,
        channel: 'Logs',
      })
    } else if (a.type === 'email') {
      const lines = a.detail.split('\n')
      const first = lines[0] ?? ''
      const subject = first.startsWith('Subject: ') ? first.slice(9) : 'Email'
      const body = first.startsWith('Subject: ') ? lines.slice(1).join('\n').trim() : a.detail
      out.emails.push({
        id: a.id,
        entityId: leadId,
        subject,
        body,
        sentAt: when,
      })
    } else if (task) {
      out.tasks.push({
        id: a.id,
        entityId: leadId,
        title: task.title,
        dueAt: task.dueAt ?? when,
        completedAt: doneAt.get(a.id),
        createdById: '',
        createdBy: a.actor_label,
      })
    }
    out.activities.push({
      id: a.id,
      entityId: leadId,
      type: TYPE[a.type] ?? 'Profile Updates',
      actor: 'System',
      createdAt: a.created_at,
      title:
        a.type === 'follow_up_done'
          ? `${a.actor_label} completed: ${decodeTask(a.detail).title}`
          : `${a.actor_label}: ${task ? task.title : a.detail}`,
      ...(task?.dueAt ? { chips: [`Due: ${task.dueAt.replace('T', ' ')}`] } : {}),
    })
  }
  return out
}

export type LeadScore = { score: number; band: ScoreBand; breakdown: ScoreFactor[] }

/**
 * The lead's score as the server works it out now, and why: each factor that applied with its
 * points (they add up to the score). Null from a server without lead scoring.
 */
export async function loadLeadScore(projectId: string, leadId: string): Promise<LeadScore | null> {
  const detail = await authedFetch<ApiLeadRow & { score_breakdown?: ScoreFactor[] | null }>(
    `/projects/${projectId}/leads/${leadId}`,
  )
  if (detail.score == null || !detail.score_band) return null
  return { score: detail.score, band: detail.score_band, breakdown: detail.score_breakdown ?? [] }
}

/** Kept for callers that only want the timeline. */
export async function loadActivities(projectId: string, leadId: string): Promise<Activity[]> {
  return (await loadLeadTimeline(projectId, leadId)).activities
}

type ApiVisit = {
  id: string
  lead_id: string
  host_id: string | null
  scheduled_at: string
  status: 'scheduled' | 'completed' | 'no_show' | 'cancelled'
  outcome_note: string | null
  version: number
}
const VISIT_STATUS: Record<ApiVisit['status'], SiteVisitStatus> = {
  scheduled: 'Scheduled',
  completed: 'Completed',
  no_show: 'No show',
  cancelled: 'Cancelled',
}
const VISIT_API: Partial<Record<SiteVisitStatus, 'completed' | 'no_show' | 'cancelled'>> = {
  Completed: 'completed',
  'No show': 'no_show',
  Cancelled: 'cancelled',
}

function mapVisit(v: ApiVisit, now: number): SiteVisit {
  const at = new Date(v.scheduled_at)
  const status = VISIT_STATUS[v.status]
  return {
    id: v.id,
    entityId: v.lead_id,
    scheduledAt: localIso(at),
    status: status === 'Scheduled' && at.getTime() < now ? 'Overdue' : status,
    assignedToId: uiUser(v.host_id) ?? '',
    notes: v.outcome_note ?? undefined,
    version: v.version,
  }
}

/** The lead's site visits. A scheduled visit whose time has passed shows as Overdue. */
export async function loadSiteVisits(projectId: string, leadId: string): Promise<SiteVisit[]> {
  const page = await authedFetch<{ items: ApiVisit[] }>(
    `/projects/${projectId}/site-visits?lead_id=${leadId}&limit=100`,
  )
  const now = Date.now()
  return page.items.map((v) => mapVisit(v, now))
}

/** All scheduled/completed site visits in the project. */
export async function loadProjectSiteVisits(
  projectId: string,
  limit = 20,
): Promise<SiteVisit[]> {
  const page = await authedFetch<{ items: ApiVisit[] }>(
    `/projects/${projectId}/site-visits?limit=${limit}`,
  )
  const now = Date.now()
  return page.items.map((v) => mapVisit(v, now))
}

export async function createSiteVisitApi(
  projectId: string,
  input: { leadId: string; scheduledAt: string; hostId?: string },
): Promise<void> {
  await authedFetch(`/projects/${projectId}/site-visits`, {
    method: 'POST',
    body: {
      lead_id: input.leadId,
      scheduled_at: new Date(input.scheduledAt).toISOString(),
      host_id: input.hostId,
    },
  })
}

/** Record how a scheduled visit went. Only completed, no-show and cancelled can be set. */
export async function setSiteVisitOutcomeApi(
  projectId: string,
  visit: { id: string; version: number },
  status: SiteVisitStatus,
): Promise<void> {
  const to = VISIT_API[status]
  if (!to) throw new Error('A visit can only be marked completed, no show or cancelled.')
  await authedFetch(`/projects/${projectId}/site-visits/${visit.id}`, {
    method: 'PATCH',
    body: { version: visit.version, status: to },
  })
}

export async function sendLeadEmailApi(
  projectId: string,
  leadId: string,
  input: { subject: string; body: string },
): Promise<void> {
  await authedFetch(`/projects/${projectId}/leads/${leadId}/emails`, {
    method: 'POST',
    body: input,
  })
}

type ApiLeadDocument = {
  id: string
  lead_id: string
  file_name: string
  content_type: string
  size_bytes: number
  uploaded_by: string | null
  uploaded_by_name: string | null
  created_at: string
}

export async function listLeadDocumentsApi(
  projectId: string,
  leadId: string,
): Promise<LeadDocument[]> {
  const rows = await authedFetch<ApiLeadDocument[]>(
    `/projects/${projectId}/leads/${leadId}/documents`,
  )
  return rows.map((r) => ({
    id: r.id,
    entityId: r.lead_id,
    fileName: r.file_name,
    uploadedById: r.uploaded_by ? (uiUser(r.uploaded_by) ?? '') : '',
    uploadedBy: r.uploaded_by_name ?? undefined,
    uploadedAt: localIso(new Date(r.created_at)),
    sizeBytes: r.size_bytes,
  }))
}

export async function uploadLeadDocumentApi(
  projectId: string,
  leadId: string,
  file: File,
): Promise<void> {
  const body = new FormData()
  body.append('file', file)
  await authedFetch(`/projects/${projectId}/leads/${leadId}/documents`, {
    method: 'POST',
    body,
  })
}

export async function downloadLeadDocumentApi(
  projectId: string,
  leadId: string,
  documentId: string,
  fileName: string,
): Promise<void> {
  const blob = await authedFetch<Blob>(
    `/projects/${projectId}/leads/${leadId}/documents/${documentId}/download`,
    { responseAs: 'blob' },
  )
  saveFile(fileName, blob)
}

export async function deleteLeadDocumentApi(
  projectId: string,
  leadId: string,
  documentId: string,
): Promise<void> {
  await authedFetch(`/projects/${projectId}/leads/${leadId}/documents/${documentId}`, {
    method: 'DELETE',
  })
}

export type ApiLeadInsights = {
  professional: string[]
  salary: string | null
  keywords: { word: string; count: number }[]
  activity_counts: Record<string, number>
  bot_summary: string | null
}

export async function loadLeadInsightsApi(
  projectId: string,
  leadId: string,
): Promise<ApiLeadInsights> {
  return authedFetch<ApiLeadInsights>(`/projects/${projectId}/leads/${leadId}/insights`)
}

export async function draftLeadMessageApi(
  projectId: string,
  leadId: string,
  channel: 'whatsapp' | 'email',
): Promise<{ channel: 'whatsapp' | 'email'; subject: string | null; body: string }> {
  return authedFetch(`/projects/${projectId}/leads/${leadId}/draft-message`, {
    method: 'POST',
    body: { channel },
  })
}

export type BotConversationItem = {
  id: string
  channel: string
  status: string
  subject: string | null
  body: string
  created_at: string
}

export async function loadBotConversationsApi(
  projectId: string,
  leadId: string,
): Promise<BotConversationItem[]> {
  return authedFetch<BotConversationItem[]>(
    `/projects/${projectId}/leads/${leadId}/bot-conversations`,
  )
}
