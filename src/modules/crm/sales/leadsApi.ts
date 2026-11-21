/**
 * The Leads screens' connection to the backend (`/projects/{id}/leads`, `/lead-sources`, see the
 * backend's docs/LEADS_REQUIREMENTS.md). The list is loaded once per project and mapped to the
 * UI's `Lead`; every change goes to the server and the list is loaded again, so what is on screen
 * is what the server holds. Fields the backend does not hold (ad block details, profile) stay empty.
 */
import { findProjectId } from '@shared/api/projects'
import { authedFetch } from '@shared/auth/authedFetch'
import { CURRENT_USER_ID } from './constants'
import type { Activity, ActivityType, Label, Lead, LeadStatus, Rating, User } from './types'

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
  campaign: string | null
  owner_id: string | null
  owner_name: string | null
  next_follow_up_at: string | null
  site_visit_count: number
  labels: string[]
  duplicate_count: number
  is_favourite: boolean
  created_at: string
  activity_at: string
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
  let me: User | null = null
  try {
    const self = await authedFetch<{ id: string; name: string }>('/auth/me')
    setMe(self.id)
    me = { id: CURRENT_USER_ID, name: self.name, initials: initialsOf(self.name), role: 'Sales' }
  } catch {
    setMe(null)
  }
  let users: User[] = []
  try {
    const page = await authedFetch<{ items: { id: string; name: string }[] }>(
      '/admin/users?limit=100',
    )
    users = page.items
      .filter((u) => u.id !== meServerId)
      .map((u) => ({ id: u.id, name: u.name, initials: initialsOf(u.name), role: 'Sales' }))
  } catch {
    /* without the right to list people, the owners seen on the leads are used */
  }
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
    profile: {},
    reEngagedCount: 0,
    ivrMissed: false,
    emailReplied: false,
    duplicateCount: row.duplicate_count,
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

async function sources(): Promise<ApiSource[]> {
  return (await authedFetch<{ items: ApiSource[] }>('/lead-sources')).items
}

/** The source (and sub-source) ids for the names the form uses; a missing source is created. */
async function resolveSource(name: string, subName: string) {
  let found = (await sources()).find((s) => s.name.toLowerCase() === name.toLowerCase())
  if (!found) {
    await authedFetch('/lead-sources', { method: 'POST', body: { name, kind: 'digital' } })
    found = (await sources()).find((s) => s.name.toLowerCase() === name.toLowerCase())
  }
  if (!found) throw new Error(`The source ${name} could not be created.`)
  let sub = found.sub_sources.find((s) => s.name.toLowerCase() === subName.toLowerCase())
  if (!sub && subName) {
    const created = await authedFetch<{ id: string; name: string; is_active: boolean }>(
      `/lead-sources/${found.id}/sub-sources`,
      { method: 'POST', body: { name: subName } },
    )
    sub = created
  }
  return { sourceId: found.id, subSourceId: sub?.id ?? null }
}

export type CreateLeadBody = {
  firstName: string
  lastName?: string
  mobile: string
  countryCode?: string
  email?: string
  source: string
  subSource: string
  campaign?: string
  ownerId?: string
  description?: string
}

export async function createLeadApi(projectId: string, input: CreateLeadBody): Promise<void> {
  const { sourceId, subSourceId } = await resolveSource(input.source, input.subSource)
  await authedFetch(`/projects/${projectId}/leads`, {
    method: 'POST',
    body: {
      source_id: sourceId,
      sub_source_id: subSourceId,
      first_name: input.firstName,
      last_name: input.lastName || null,
      phone: `${input.countryCode ?? '+91'}${input.mobile}`,
      email: input.email || null,
      campaign: input.campaign || null,
      description: input.description ?? '',
      owner_id: serverUser(input.ownerId) ?? null,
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

export type FieldPatch = Partial<{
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
  if (patch.campaign !== undefined) body.campaign = patch.campaign
  if (patch.rating !== undefined) body.rating = patch.rating
  if (patch.qualificationStatus !== undefined) body.qualification_status = patch.qualificationStatus
  if (patch.company !== undefined) body.company = patch.company
  if (patch.designation !== undefined) body.designation = patch.designation
  if (patch.age !== undefined) body.age = patch.age
  if (patch.annualIncome !== undefined) body.annual_income = patch.annualIncome
  if (patch.referralName !== undefined) body.referral_name = patch.referralName
  if (patch.labels !== undefined) body.labels = patch.labels
  if (Object.keys(body).length === 1) return
  await authedFetch(`/projects/${projectId}/leads/${leadId}`, { method: 'PATCH', body })
}

export async function addNoteApi(projectId: string, leadId: string, text: string): Promise<void> {
  await authedFetch(`/projects/${projectId}/leads/${leadId}/activities`, {
    method: 'POST',
    body: { type: 'note', detail: text.slice(0, 1000) },
  })
}

/** A CSV import. Rows without a source use `Bulk Data Upload`, which is created if missing. */
export async function importCsv(projectId: string, rows: string[][]): Promise<number> {
  const { sourceId } = await resolveSource('Bulk Data Upload', '')
  const quote = (v: string) => `"${v.replace(/"/g, '""')}"`
  const csv = [
    'first_name,last_name,phone,email',
    ...rows.slice(1).map((r) =>
      r
        .slice(0, 4)
        .map((c) => quote(c ?? ''))
        .join(','),
    ),
  ].join('\n')
  const report = await authedFetch<{ created: number; duplicates: number; errors: unknown[] }>(
    `/projects/${projectId}/leads/import?dry_run=false&source_id=${sourceId}`,
    {
      method: 'POST',
      body: new Blob([csv], { type: 'text/csv' }),
      headers: { 'Content-Type': 'text/csv' },
    },
  )
  return report.created
}

const TYPE: Record<string, ActivityType> = {
  note: 'Notes',
  call: 'Calls Logged',
  follow_up: 'Tasks Activity',
  status_change: 'Status Changes',
}

/** The lead's latest timeline entries (the server bounds them). */
export async function loadActivities(projectId: string, leadId: string): Promise<Activity[]> {
  const detail = await authedFetch<ApiDetail>(
    `/projects/${projectId}/leads/${leadId}?include=activities`,
  )
  return detail.activities.map((a) => ({
    id: a.id,
    entityId: leadId,
    type: TYPE[a.type] ?? 'Profile Updates',
    actor: 'System',
    createdAt: a.created_at,
    title: `${a.actor_label}: ${a.detail}`,
  }))
}
