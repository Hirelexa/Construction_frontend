/**
 * The Marketing page's connection to the backend (`/projects/{id}/marketing/...`, see the backend's
 * docs/MARKETING_REQUIREMENTS.md). Money arrives as strings so nothing is rounded on the wire, and is
 * turned into numbers here, once, for display. The server computes every cost and ratio: a ratio it
 * cannot compute (no leads, no bookings) is `null`, never zero.
 */
import { createLeadSource, createSubSource } from '@shared/api/leadSources'
import { authedFetch } from '@shared/auth/authedFetch'
import { apiFetch } from '@shared/api/client'
import { isRemote, openFile, saveFile, type FileSource } from '@shared/utils/fileSource'
import { addDays, fmtDay, fmtDayYear } from '@shared/utils/format'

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
  /** Agreement value of the live bookings these leads made. Not sent by older servers. */
  booking_value?: string | null
  /** (booking value - spend) / spend; null while nothing was spent. Not sent by older servers. */
  roi?: string | null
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

export type RangeKey = 'month' | 'quarter' | 'year'
export type MarketingDateRange = { from: string; to: string }

const pad = (n: number) => String(n).padStart(2, '0')
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** An explicit date range from a shared URL; `to` is exclusive. */
export function parseDateRange(from: string | null, to: string | null): MarketingDateRange | null {
  const validDate = (value: string | null): value is string => {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
    const parsed = new Date(`${value}T00:00:00Z`)
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
  }
  if (!validDate(from) || !validDate(to) || from >= to) return null
  return { from, to }
}

/** A period in words: "1 Dec – 15 Dec 2026", or with both years when they differ. */
export function periodLabel({ from, to }: MarketingDateRange): string {
  const last = addDays(to, -1)
  const first = from.slice(0, 4) === last.slice(0, 4) ? fmtDay(from) : fmtDayYear(from)
  return `${first} – ${fmtDayYear(last)}`
}

/** The period named in a link (`?range=`); this month when there is none. */
export const rangeFromParam = (value: string | null): RangeKey =>
  value === 'quarter' || value === 'year' ? value : 'month'

/**
 * The calendar month or quarter so far, or the last 12 months, as `from` (first day) and `to`
 * (tomorrow: exclusive). The 12 months are 365 days: the server takes at most 366.
 */
export function rangeDates(range: RangeKey, now = new Date()): { from: string; to: string } {
  const firstMonth = range === 'month' ? now.getMonth() : now.getMonth() - (now.getMonth() % 3)
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  if (range === 'year') {
    const first = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 364)
    return { from: iso(first), to: iso(tomorrow) }
  }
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
  /** What the bookings are worth, and the return on spend. Undefined when the server sends neither. */
  bookingValue?: number | null
  roi?: number | null
}

const optionalNum = (value: string | null | undefined): number | null | undefined =>
  value === undefined ? undefined : num(value)

const toMetrics = (m: ApiMetrics): Metrics => ({
  bookingValue: optionalNum(m.booking_value),
  roi: optionalNum(m.roi),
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

export type ChannelDetail = {
  /** The channel itself: its name, kind, state and whether it is switched on. */
  row: Row
  from: string
  /** Exclusive: the day after the last day shown. */
  to: string
  metrics: Metrics
  /** The period just before this one, the same length; null when the server did not send it. */
  previous: Metrics | null
}

/**
 * Everything the channel's own page shows: the headline numbers against the period before. They
 * come from the same summary endpoint, narrowed to this channel, so they agree with the cards on
 * the Marketing page.
 * Resolves to null when the project has no such channel.
 */
export async function loadChannel(
  projectId: string,
  sourceId: string,
  from: string,
  to: string,
): Promise<ChannelDetail | null> {
  const url = (params: Record<string, string>) =>
    `/projects/${projectId}/marketing/summary?${new URLSearchParams({ ...params, source_id: sourceId })}`
  const head = await authedFetch<ApiSummary>(url({ from, to, compare: 'previous' }))
  const own = head.rows.find((r) => r.key === sourceId)
  if (!own) return null
  return {
    row: toRow(own),
    from: head.date_from,
    to: head.date_to,
    metrics: toMetrics(own),
    previous: head.previous ? toMetrics(head.previous) : null,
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

export type MarketingAsset = {
  id: string
  fileName: string
  contentType: string
  sizeBytes: number
  createdAt: string
}

export type MarketingAssetPage = { items: MarketingAsset[]; total: number }

type ApiMarketingAsset = {
  id: string
  file_name: string
  content_type: string
  size_bytes: number
  created_at: string
}

export type IntakeKeyCreated = {
  id: string
  name: string
  key_prefix: string
  key: string
}

export type IntakeKeyStatus = {
  id: string
  sourceId: string
  name: string
  keyPrefix: string
  lastUsedAt: string | null
  revokedAt: string | null
  createdAt: string
  rejectedLast7Days: number
}

export type CaptureForm = {
  id: string
  projectId: string
  sourceId: string
  sourceName: string
  name: string
  token: string
  campaign: string | null
  headline: string
  subtitle: string
  isActive: boolean
  submissionsCount: number
  lastSubmittedAt: string | null
  createdAt: string
}

export type PublicCaptureForm = {
  token: string
  organizationName: string
  projectName: string
  projectCity: string | null
  sourceName: string
  campaign: string | null
  name: string
  headline: string
  subtitle: string
  isActive: boolean
}

export type PublicFormSubmitResult = {
  outcome: 'created' | 'duplicate'
  reference: string
  message: string
}

type ApiCaptureForm = {
  id: string
  project_id: string
  source_id: string
  source_name: string
  name: string
  token: string
  campaign: string | null
  headline: string
  subtitle: string
  is_active: boolean
  submissions_count: number
  last_submitted_at: string | null
  created_at: string
}

const toCaptureForm = (f: ApiCaptureForm): CaptureForm => ({
  id: f.id,
  projectId: f.project_id,
  sourceId: f.source_id,
  sourceName: f.source_name,
  name: f.name,
  token: f.token,
  campaign: f.campaign,
  headline: f.headline,
  subtitle: f.subtitle,
  isActive: f.is_active,
  submissionsCount: f.submissions_count,
  lastSubmittedAt: f.last_submitted_at,
  createdAt: f.created_at,
})

/** Full public link using the running app origin (localhost in dev, domain in production). */
export const captureFormUrl = (token: string): string => {
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}/capture/${token}`
}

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
export const MAX_FILE_BYTES = 10 * 1024 * 1024

/** Why a file cannot be attached, or null. The server checks again, by content. */
export function fileProblem(file: File): string | null {
  if (!(FILE_TYPES as readonly string[]).includes(file.type))
    return 'Attach a PDF, PNG or JPEG file.'
  if (file.size > MAX_FILE_BYTES) return 'The file is larger than 10 MB.'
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

/** The project's assets, or only one channel's when `sourceId` is given. */
export async function loadAssets(
  projectId: string,
  offset = 0,
  limit = 50,
  sourceId?: string,
): Promise<MarketingAssetPage> {
  const query = new URLSearchParams({ offset: String(offset), limit: String(limit) })
  if (sourceId) query.set('source_id', sourceId)
  const page = await authedFetch<{ items: ApiMarketingAsset[]; total: number }>(
    `/projects/${projectId}/marketing/assets?${query}`,
  )
  return {
    items: page.items.map((asset) => ({
      id: asset.id,
      fileName: asset.file_name,
      contentType: asset.content_type,
      sizeBytes: asset.size_bytes,
      createdAt: asset.created_at,
    })),
    total: page.total,
  }
}

/** Upload a file, filed under a channel when `sourceId` is given. */
export async function uploadAsset(
  projectId: string,
  file: File,
  sourceId?: string,
): Promise<MarketingAsset> {
  const query = sourceId ? `?${new URLSearchParams({ source_id: sourceId })}` : ''
  const asset = await authedFetch<ApiMarketingAsset>(
    `/projects/${projectId}/marketing/assets${query}`,
    {
      method: 'POST',
      headers: { 'Content-Type': file.type, 'X-File-Name': encodeURIComponent(file.name) },
      body: file,
    },
  )
  return {
    id: asset.id,
    fileName: asset.file_name,
    contentType: asset.content_type,
    sizeBytes: asset.size_bytes,
    createdAt: asset.created_at,
  }
}

/** The asset to preview or save: a short-lived direct link, or its bytes if it has no link. */
export const openAsset = (projectId: string, assetId: string): Promise<FileSource> =>
  openFile(`/projects/${projectId}/marketing/assets/${assetId}/link`, () =>
    fetchAsset(projectId, assetId),
  )

/** An asset's bytes, to preview or save. */
export const fetchAsset = (projectId: string, assetId: string): Promise<Blob> =>
  authedFetch<Blob>(`/projects/${projectId}/marketing/assets/${assetId}/file`, {
    responseAs: 'blob',
  })

export type SpendFile = { id: string; fileName: string; contentType: string; sizeBytes: number }

/** The invoices and receipts attached to one spend entry. */
export async function loadSpendFiles(projectId: string, entryId: string): Promise<SpendFile[]> {
  const entry = await authedFetch<{
    attachments: { id: string; file_name: string; content_type: string; size_bytes: number }[]
  }>(`/projects/${projectId}/marketing/spend/${entryId}`)
  return entry.attachments.map((a) => ({
    id: a.id,
    fileName: a.file_name,
    contentType: a.content_type,
    sizeBytes: a.size_bytes,
  }))
}

/** One attached file's bytes, to preview or save. */
export const fetchAttachment = (
  projectId: string,
  entryId: string,
  fileId: string,
): Promise<Blob> =>
  authedFetch<Blob>(`/projects/${projectId}/marketing/spend/${entryId}/attachments/${fileId}`, {
    responseAs: 'blob',
  })

export async function downloadAsset(projectId: string, asset: MarketingAsset): Promise<void> {
  const source = await openAsset(projectId, asset.id)
  if (isRemote(source)) return saveFile(asset.fileName, source)
  const blob = source
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = asset.fileName
  link.click()
  URL.revokeObjectURL(url)
}

export async function removeAsset(projectId: string, assetId: string): Promise<void> {
  await authedFetch(`/projects/${projectId}/marketing/assets/${assetId}`, { method: 'DELETE' })
}

export async function createIntakeKey(
  projectId: string,
  sourceId: string,
  name: string,
): Promise<IntakeKeyCreated> {
  return authedFetch<IntakeKeyCreated>(
    `/projects/${projectId}/lead-sources/${sourceId}/intake-keys`,
    { method: 'POST', body: { name: name.trim() } },
  )
}

export async function revokeIntakeKey(
  projectId: string,
  sourceId: string,
  keyId: string,
): Promise<void> {
  await authedFetch(`/projects/${projectId}/lead-sources/${sourceId}/intake-keys/${keyId}`, {
    method: 'DELETE',
  })
}

type ApiIntakeKeyStatus = {
  id: string
  source_id: string
  name: string
  key_prefix: string
  last_used_at: string | null
  revoked_at: string | null
  created_at: string
  rejected_last_7_days: number
}

export async function loadIntakeKeys(projectId: string): Promise<IntakeKeyStatus[]> {
  const res = await authedFetch<{ intake_keys: ApiIntakeKeyStatus[] }>(
    `/projects/${projectId}/lead-sources/rules`,
  )
  return (res.intake_keys ?? []).map((k) => ({
    id: k.id,
    sourceId: k.source_id,
    name: k.name,
    keyPrefix: k.key_prefix,
    lastUsedAt: k.last_used_at,
    revokedAt: k.revoked_at,
    createdAt: k.created_at,
    rejectedLast7Days: k.rejected_last_7_days,
  }))
}

export async function loadCaptureForms(
  projectId: string,
  sourceId?: string,
): Promise<CaptureForm[]> {
  const query = sourceId ? `?${new URLSearchParams({ source_id: sourceId })}` : ''
  const rows = await authedFetch<ApiCaptureForm[]>(`/projects/${projectId}/lead-forms${query}`)
  return rows.map(toCaptureForm)
}

export async function createCaptureForm(
  projectId: string,
  sourceId: string,
  input: { name: string; campaign?: string; headline?: string; subtitle?: string },
): Promise<CaptureForm> {
  const body: Record<string, unknown> = {
    name: input.name.trim(),
    headline: input.headline?.trim() ?? '',
    subtitle: input.subtitle?.trim() ?? '',
  }
  if (input.campaign?.trim()) body.campaign = input.campaign.trim()
  const row = await authedFetch<ApiCaptureForm>(
    `/projects/${projectId}/lead-sources/${sourceId}/forms`,
    { method: 'POST', body },
  )
  return toCaptureForm(row)
}

export async function updateCaptureForm(
  projectId: string,
  formId: string,
  patch: {
    name?: string
    campaign?: string | null
    headline?: string
    subtitle?: string
    isActive?: boolean
  },
): Promise<CaptureForm> {
  const body: Record<string, unknown> = {}
  if (patch.name !== undefined) body.name = patch.name.trim()
  if (patch.campaign !== undefined) body.campaign = patch.campaign?.trim() || null
  if (patch.headline !== undefined) body.headline = patch.headline.trim()
  if (patch.subtitle !== undefined) body.subtitle = patch.subtitle.trim()
  if (patch.isActive !== undefined) body.is_active = patch.isActive
  const row = await authedFetch<ApiCaptureForm>(`/projects/${projectId}/lead-forms/${formId}`, {
    method: 'PATCH',
    body,
  })
  return toCaptureForm(row)
}

export async function deleteCaptureForm(projectId: string, formId: string): Promise<void> {
  await authedFetch(`/projects/${projectId}/lead-forms/${formId}`, { method: 'DELETE' })
}

export async function loadPublicForm(token: string): Promise<PublicCaptureForm> {
  const f = await apiFetch<{
    token: string
    organization_name: string
    project_name: string
    project_city: string | null
    source_name: string
    campaign: string | null
    name: string
    headline: string
    subtitle: string
    is_active: boolean
  }>(`/intake/forms/${token}`)
  return {
    token: f.token,
    organizationName: f.organization_name,
    projectName: f.project_name,
    projectCity: f.project_city,
    sourceName: f.source_name,
    campaign: f.campaign,
    name: f.name,
    headline: f.headline,
    subtitle: f.subtitle,
    isActive: f.is_active,
  }
}

export async function submitPublicForm(
  token: string,
  input: {
    name: string
    phone?: string
    email?: string
    message?: string
    consentWhatsapp: boolean
    consentCall: boolean
  },
): Promise<PublicFormSubmitResult> {
  return apiFetch<PublicFormSubmitResult>(`/intake/forms/${token}`, {
    method: 'POST',
    body: {
      name: input.name.trim(),
      phone: input.phone?.trim() || undefined,
      email: input.email?.trim() || undefined,
      message: input.message?.trim() ?? '',
      consent_whatsapp: input.consentWhatsapp,
      consent_call: input.consentCall,
    },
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

export type NewSource = { name: string; kind: 'offline' | 'digital'; subSources: string[] }

/**
 * Add a source (a card on Marketing). Its sub-sources are added one by one after it. Returns the
 * new source's id and the names of the sub-sources that could not be added, so the form can say so.
 */
export async function createSource(input: NewSource): Promise<{ id: string; failed: string[] }> {
  const { id } = await createLeadSource({ name: input.name, kind: input.kind })
  const failed: string[] = []
  for (const name of input.subSources) {
    try {
      await createSubSource(id, name)
    } catch {
      failed.push(name)
    }
  }
  return { id, failed }
}

/** The sub-sources typed as "a, b, c": trimmed, without blanks or repeats (case aside). */
export function parseSubSources(text: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const part of text.split(/[,\n]/)) {
    const name = part.trim()
    if (name && !seen.has(name.toLowerCase())) {
      seen.add(name.toLowerCase())
      out.push(name)
    }
  }
  return out
}
