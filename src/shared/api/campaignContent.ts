/**
 * Campaign content and sending rules: the content library (brochures, floor plans, price lists and
 * video links sent as tracked links), template approval (maker-checker), the project's sending
 * settings (approval on or off, the cost of one message per channel) and consent for many leads
 * at once.
 */
import { authedFetch } from '../auth/authedFetch'
import { openFile, type FileSource } from '../utils/fileSource'
import type { ConsentStatus, OutreachChannel, TemplateApproval } from './outreach'

// --- content library ----------------------------------------------------------------------------

export type AssetKind = 'brochure' | 'floor_plan' | 'image' | 'price_list' | 'video' | 'other'
export type ScanStatus = 'pending' | 'clean' | 'infected'

export const ASSET_KINDS: readonly { id: AssetKind; label: string }[] = [
  { id: 'brochure', label: 'Brochure' },
  { id: 'floor_plan', label: 'Floor plan' },
  { id: 'image', label: 'Image' },
  { id: 'price_list', label: 'Price list' },
  { id: 'video', label: 'Video' },
  { id: 'other', label: 'Other' },
]
/** A video can only be a link; every other kind can be a file. */
export const FILE_KINDS = ASSET_KINDS.filter((k) => k.id !== 'video')

export const assetKindLabel = (id: AssetKind): string =>
  ASSET_KINDS.find((k) => k.id === id)?.label ?? id
export const assetKindId = (label: string): AssetKind =>
  ASSET_KINDS.find((k) => k.label === label)?.id ?? 'other'

export const MAX_ASSET_BYTES = 10 * 1024 * 1024
export const ASSET_FILE_TYPES = ['application/pdf', 'image/png', 'image/jpeg']
export const MAX_TEMPLATE_ASSETS = 3

export type CampaignAsset = {
  id: string
  name: string
  kind: AssetKind
  /** A link item's address; null for a file. */
  url: string | null
  fileName: string | null
  contentType: string | null
  sizeBytes: number | null
  /** A file can be sent once the virus scan marks it clean. Links are always clean. */
  scanStatus: ScanStatus
  archived: boolean
  createdByName: string | null
  createdAt: string
  version: number
}

type ApiAsset = {
  id: string
  name: string
  kind: AssetKind
  url: string | null
  file_name: string | null
  content_type: string | null
  size_bytes: number | null
  scan_status: ScanStatus
  archived: boolean
  created_by_name: string | null
  created_at: string
  version: number
}

const mapAsset = (a: ApiAsset): CampaignAsset => ({
  id: a.id,
  name: a.name,
  kind: a.kind,
  url: a.url,
  fileName: a.file_name,
  contentType: a.content_type,
  sizeBytes: a.size_bytes,
  scanStatus: a.scan_status,
  archived: a.archived,
  createdByName: a.created_by_name,
  createdAt: a.created_at,
  version: a.version,
})

const assetsPath = (projectId: string) => `/projects/${projectId}/campaign-assets`

/** The library (up to 100 items): the current ones, or the archived ones. */
export async function listAssets(projectId: string, archived = false): Promise<CampaignAsset[]> {
  const page = await authedFetch<{ items: ApiAsset[] }>(
    `${assetsPath(projectId)}?archived=${archived ? 'true' : 'false'}&limit=100`,
  )
  return page.items.map(mapAsset)
}

/** A video or a web page, kept as a link. */
export async function addAssetLink(
  projectId: string,
  input: { name: string; kind: AssetKind; url: string },
): Promise<CampaignAsset> {
  return mapAsset(
    await authedFetch<ApiAsset>(`${assetsPath(projectId)}/links`, { method: 'POST', body: input }),
  )
}

/** A PDF, PNG or JPEG of at most 10 MB. It waits for the virus scan before it can be sent. */
export async function uploadAsset(
  projectId: string,
  input: { file: File; name: string; kind: AssetKind },
): Promise<CampaignAsset> {
  const form = new FormData()
  form.append('file', input.file)
  form.append('name', input.name)
  form.append('kind', input.kind)
  return mapAsset(
    await authedFetch<ApiAsset>(`${assetsPath(projectId)}/files`, {
      method: 'POST',
      body: form,
      timeoutMs: 120_000,
    }),
  )
}

/** Rename, change the kind, archive or restore. Nothing is deleted. */
export async function updateAsset(
  projectId: string,
  assetId: string,
  version: number,
  changes: { name?: string; kind?: AssetKind; archived?: boolean },
): Promise<CampaignAsset> {
  return mapAsset(
    await authedFetch<ApiAsset>(`${assetsPath(projectId)}/${assetId}`, {
      method: 'PATCH',
      body: { version, ...changes },
    }),
  )
}

/** The file to preview or save: a short-lived direct link, or its bytes if it has no link. */
export const openCampaignAsset = (projectId: string, assetId: string): Promise<FileSource> =>
  openFile(`${assetsPath(projectId)}/${assetId}/link`, () => downloadAsset(projectId, assetId))

export async function downloadAsset(projectId: string, assetId: string): Promise<Blob> {
  return authedFetch<Blob>(`${assetsPath(projectId)}/${assetId}/file`, {
    responseAs: 'blob',
    timeoutMs: 120_000,
  })
}

/** "2.4 MB", "820 KB". */
export function fileSize(bytes: number | null): string {
  if (bytes === null) return ''
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

/** Why a file cannot be uploaded, checked before it is sent; empty when it can. */
export function fileProblem(file: File): string {
  if (!ASSET_FILE_TYPES.includes(file.type)) return 'Only PDF, PNG or JPEG files can be added.'
  if (file.size > MAX_ASSET_BYTES) return 'The file is larger than 10 MB.'
  return ''
}

// --- template approval --------------------------------------------------------------------------

export const APPROVAL_LABEL: Record<TemplateApproval, string> = {
  pending: 'Waiting for approval',
  approved: 'Approved',
  rejected: 'Rejected',
}

/** Approve or reject. The person who last wrote the template cannot approve it (409). */
export async function decideTemplate(
  projectId: string,
  templateId: string,
  version: number,
  decision: 'approve' | 'reject',
  note = '',
): Promise<void> {
  await authedFetch<unknown>(`/projects/${projectId}/message-templates/${templateId}/approval`, {
    method: 'POST',
    body: { version, decision, note },
  })
}

// --- sending settings ---------------------------------------------------------------------------

export type CostChannel = 'whatsapp' | 'sms' | 'email' | 'call'

export type OutreachSettings = {
  /** 0: never saved, the defaults apply (no approval, no costs). */
  version: number
  approvalRequired: boolean
  /** Rupees per message (or call) as a decimal string; null when not recorded. */
  costs: Record<CostChannel, string | null>
  updatedAt: string | null
  updatedByName: string | null
}

type ApiSettings = {
  version: number
  approval_required: boolean
  cost_whatsapp: string | number | null
  cost_sms: string | number | null
  cost_email: string | number | null
  cost_call: string | number | null
  updated_at: string | null
  updated_by_name: string | null
}

const cost = (v: string | number | null): string | null => (v === null ? null : String(v))

const mapSettings = (s: ApiSettings): OutreachSettings => ({
  version: s.version,
  approvalRequired: s.approval_required,
  costs: {
    whatsapp: cost(s.cost_whatsapp),
    sms: cost(s.cost_sms),
    email: cost(s.cost_email),
    call: cost(s.cost_call),
  },
  updatedAt: s.updated_at,
  updatedByName: s.updated_by_name,
})

const settingsPath = (projectId: string) => `/projects/${projectId}/outreach-settings`

export async function getOutreachSettings(projectId: string): Promise<OutreachSettings> {
  return mapSettings(await authedFetch<ApiSettings>(settingsPath(projectId)))
}

/** The whole settings at once, with the version read. A stale version is refused (409). */
export async function saveOutreachSettings(
  projectId: string,
  input: { version: number; approvalRequired: boolean; costs: Record<CostChannel, string | null> },
): Promise<OutreachSettings> {
  return mapSettings(
    await authedFetch<ApiSettings>(settingsPath(projectId), {
      method: 'PUT',
      body: {
        version: input.version,
        approval_required: input.approvalRequired,
        cost_whatsapp: input.costs.whatsapp,
        cost_sms: input.costs.sms,
        cost_email: input.costs.email,
        cost_call: input.costs.call,
      },
    }),
  )
}

/** A cost as typed: blank is "not recorded", otherwise up to 2 decimals and 1,00,000. */
export function parseCost(text: string): { value: string | null } | { error: string } {
  const t = text.trim()
  if (!t) return { value: null }
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(t) || Number(t) > 100_000)
    return { error: 'Enter an amount up to 100000 with at most 2 decimals.' }
  return { value: t }
}

// --- consent for many leads ---------------------------------------------------------------------

export type BulkConsentSource = 'manual' | 'form' | 'import'

export const BULK_CONSENT_SOURCES: readonly { id: BulkConsentSource; label: string }[] = [
  { id: 'manual', label: 'Told us' },
  { id: 'form', label: 'Form' },
  { id: 'import', label: 'Import' },
]

export const MAX_BULK_LEADS = 500

export type BulkConsentResult = { changed: number; unchanged: number; skipped: number }

/** One consent for the leads named (up to 500) or every member of a list. */
export async function recordBulkConsent(
  projectId: string,
  input: {
    target: { leadIds: string[] } | { listId: string }
    channel: OutreachChannel
    status: ConsentStatus
    source: BulkConsentSource
    note: string
    replaceOptOuts: boolean
  },
): Promise<BulkConsentResult> {
  return authedFetch<BulkConsentResult>(`/projects/${projectId}/lead-consents/bulk`, {
    method: 'POST',
    body: {
      ...('leadIds' in input.target
        ? { lead_ids: input.target.leadIds }
        : { list_id: input.target.listId }),
      channel: input.channel,
      status: input.status,
      source: input.source,
      note: input.note,
      replace_opt_outs: input.replaceOptOuts,
    },
  })
}

/** "Consent: 12 recorded, 3 unchanged, 1 skipped". */
export function bulkConsentMessage(r: BulkConsentResult): string {
  const parts = [`${r.changed} recorded`]
  if (r.unchanged) parts.push(`${r.unchanged} unchanged`)
  if (r.skipped) parts.push(`${r.skipped} skipped`)
  return `Consent: ${parts.join(', ')}`
}
