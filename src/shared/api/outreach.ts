/**
 * Outreach: consent per lead and channel, message templates, sending a running engagement
 * campaign's message and what became of each message, and the public unsubscribe link.
 *
 * WhatsApp and calls need a recorded "opted in"; SMS and email go out unless the lead opted out.
 * Locally WhatsApp and SMS go to a test log on the server, and email only reaches a mail server when
 * one is configured: `delivery` on a send result says which.
 */
import { authedFetch } from '../auth/authedFetch'
import { allPages } from './pagination'
import { apiFetch } from './client'

// --- channels and consent -----------------------------------------------------------------------

export type OutreachChannel = 'whatsapp' | 'sms' | 'email' | 'call'
export type TemplateChannel = Exclude<OutreachChannel, 'call'>

export const OUTREACH_CHANNELS: readonly { id: OutreachChannel; label: string }[] = [
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'sms', label: 'SMS' },
  { id: 'email', label: 'Email' },
  { id: 'call', label: 'Calls' },
]
export const TEMPLATE_CHANNELS = OUTREACH_CHANNELS.filter(
  (c): c is { id: TemplateChannel; label: string } => c.id !== 'call',
)
export const outreachChannelLabel = (id: OutreachChannel): string =>
  OUTREACH_CHANNELS.find((c) => c.id === id)?.label ?? id

/** Who can be messaged on each channel, in one line. */
export const CONSENT_RULE: Record<OutreachChannel, string> = {
  whatsapp: 'Only after they opt in.',
  sms: 'Unless they opt out.',
  email: 'Unless they opt out.',
  call: 'AI calls only after they opt in.',
}

export type ConsentStatus = 'opted_in' | 'opted_out'
export type ConsentSource = 'manual' | 'form' | 'import' | 'reply' | 'unsubscribe_link'

export const CONSENT_SOURCES: readonly {
  id: Exclude<ConsentSource, 'unsubscribe_link'>
  label: string
}[] = [
  { id: 'manual', label: 'Told us' },
  { id: 'form', label: 'Form' },
  { id: 'import', label: 'Import' },
  { id: 'reply', label: 'Reply' },
]
export const consentSourceLabel = (source: ConsentSource): string =>
  source === 'unsubscribe_link'
    ? 'Unsubscribe link'
    : (CONSENT_SOURCES.find((s) => s.id === source)?.label ?? source)

export type Consent = {
  channel: OutreachChannel
  /** Null: nobody asked yet. */
  status: ConsentStatus | null
  source: ConsentSource | null
  note: string
  changedAt: string | null
  changedByName: string | null
}

type ApiConsent = {
  channel: OutreachChannel
  status: ConsentStatus | null
  source: ConsentSource | null
  note: string
  changed_at: string | null
  changed_by_name: string | null
}

const mapConsents = (r: { channels: ApiConsent[] }): Consent[] =>
  r.channels.map((c) => ({
    channel: c.channel,
    status: c.status,
    source: c.source,
    note: c.note,
    changedAt: c.changed_at,
    changedByName: c.changed_by_name,
  }))

const consentsPath = (projectId: string, leadId: string) =>
  `/projects/${projectId}/leads/${leadId}/consents`

/** Every channel, always in the same order. */
export async function getConsents(projectId: string, leadId: string): Promise<Consent[]> {
  return mapConsents(await authedFetch<{ channels: ApiConsent[] }>(consentsPath(projectId, leadId)))
}

export type ConsentChange = {
  channel: OutreachChannel
  /** Null clears it back to "not asked". */
  status: ConsentStatus | null
  source?: Exclude<ConsentSource, 'unsubscribe_link'>
  note?: string
}

/** One channel at a time. The change goes on the lead's activity log. */
export async function setConsent(
  projectId: string,
  leadId: string,
  change: ConsentChange,
): Promise<Consent[]> {
  return mapConsents(
    await authedFetch<{ channels: ApiConsent[] }>(consentsPath(projectId, leadId), {
      method: 'PUT',
      body: {
        channel: change.channel,
        status: change.status,
        source: change.source ?? 'manual',
        note: change.note ?? '',
      },
    }),
  )
}

// --- templates ----------------------------------------------------------------------------------

export const PLACEHOLDERS = [
  { id: 'first_name', label: 'First name' },
  { id: 'last_name', label: 'Last name' },
  { id: 'project_name', label: 'Project name' },
  { id: 'owner_name', label: 'Owner name' },
  { id: 'project_city', label: 'Project city' },
  { id: 'project_address', label: 'Project address' },
  { id: 'visit_date', label: 'Visit date' },
  { id: 'visit_time', label: 'Visit time' },
  { id: 'visit_host', label: 'Visit host' },
] as const

/** Filled only in automations started by a site visit; elsewhere they are left empty. */
export const VISIT_PLACEHOLDERS: readonly string[] = ['visit_date', 'visit_time', 'visit_host']

const KNOWN = new Set<string>(PLACEHOLDERS.map((p) => p.id))

/** The `{...}` groups the server would refuse, each once. */
export function unknownPlaceholders(...texts: string[]): string[] {
  const found = new Set<string>()
  for (const text of texts)
    for (const m of text.matchAll(/\{([^{}\n]{0,60})\}/g)) if (!KNOWN.has(m[1])) found.add(m[0])
  return [...found]
}

export type TemplateApproval = 'pending' | 'approved' | 'rejected'

export type MessageTemplate = {
  id: string
  name: string
  channel: TemplateChannel
  subject: string | null
  body: string
  /** WhatsApp only: the name of the template WhatsApp approved. */
  providerTemplateId: string | null
  archived: boolean
  createdByName: string | null
  createdAt: string
  updatedAt: string
  version: number
  /** Only an approved template can be sent. Approved by default when the project asks for none. */
  approval: TemplateApproval
  approvalNote: string
  approvedByName: string | null
  approvedAt: string | null
  /** Who last wrote the text: they cannot approve it themselves. */
  changedByName: string | null
  /** Uses {visit_date}, {visit_time} or {visit_host}. */
  usesVisit: boolean
  /** Content library items sent as tracked links under the text (at most 3). */
  assetIds: string[]
}

type ApiTemplate = {
  id: string
  name: string
  channel: TemplateChannel
  subject: string | null
  body: string
  provider_template_id: string | null
  archived: boolean
  created_by_name: string | null
  created_at: string
  updated_at: string
  version: number
  approval?: TemplateApproval
  approval_note?: string
  approved_by_name?: string | null
  approved_at?: string | null
  changed_by_name?: string | null
  uses_visit?: boolean
  asset_ids?: string[]
}

const mapTemplate = (t: ApiTemplate): MessageTemplate => ({
  id: t.id,
  name: t.name,
  channel: t.channel,
  subject: t.subject,
  body: t.body,
  providerTemplateId: t.provider_template_id,
  archived: t.archived,
  createdByName: t.created_by_name,
  createdAt: t.created_at,
  updatedAt: t.updated_at,
  version: t.version,
  approval: t.approval ?? 'approved',
  approvalNote: t.approval_note ?? '',
  approvedByName: t.approved_by_name ?? null,
  approvedAt: t.approved_at ?? null,
  changedByName: t.changed_by_name ?? null,
  usesVisit: t.uses_visit ?? false,
  assetIds: t.asset_ids ?? [],
})

const templatesPath = (projectId: string) => `/projects/${projectId}/message-templates`

/** The project's templates by name. Archived ones only when asked. */
export async function listTemplates(
  projectId: string,
  query: { channel?: TemplateChannel | null; archived?: boolean } = {},
): Promise<MessageTemplate[]> {
  const params = new URLSearchParams()
  if (query.channel) params.set('channel', query.channel)
  if (query.archived) params.set('archived', 'true')
  const items = await allPages<ApiTemplate>(
    `${templatesPath(projectId)}${params.size ? `?${params.toString()}` : ''}`,
  )
  return items.map(mapTemplate)
}

export async function getTemplate(projectId: string, templateId: string): Promise<MessageTemplate> {
  return mapTemplate(await authedFetch<ApiTemplate>(`${templatesPath(projectId)}/${templateId}`))
}

export type TemplateInput = {
  name: string
  channel: TemplateChannel
  subject: string | null
  body: string
  providerTemplateId: string | null
  /** Content library items (at most 3). */
  assetIds?: string[]
}

export async function createTemplate(
  projectId: string,
  input: TemplateInput,
): Promise<MessageTemplate> {
  const body: Record<string, unknown> = {
    name: input.name,
    channel: input.channel,
    subject: input.channel === 'email' ? input.subject : null,
    body: input.body,
    provider_template_id: input.channel === 'whatsapp' ? input.providerTemplateId : null,
  }
  if (input.assetIds?.length) body.asset_ids = input.assetIds
  return mapTemplate(
    await authedFetch<ApiTemplate>(templatesPath(projectId), { method: 'POST', body }),
  )
}

export type TemplateChanges = Partial<Omit<TemplateInput, 'channel'>> & { archived?: boolean }

/** Change some fields. The server refuses (409) a stale version and a name already in use. */
export async function updateTemplate(
  projectId: string,
  templateId: string,
  version: number,
  changes: TemplateChanges,
): Promise<MessageTemplate> {
  const body: Record<string, unknown> = { version }
  if (changes.name !== undefined) body.name = changes.name
  if (changes.subject !== undefined) body.subject = changes.subject
  if (changes.body !== undefined) body.body = changes.body
  if (changes.providerTemplateId !== undefined)
    body.provider_template_id = changes.providerTemplateId
  if (changes.archived !== undefined) body.archived = changes.archived
  if (changes.assetIds !== undefined) body.asset_ids = changes.assetIds
  return mapTemplate(
    await authedFetch<ApiTemplate>(`${templatesPath(projectId)}/${templateId}`, {
      method: 'PATCH',
      body,
    }),
  )
}

export type Preview = { subject: string | null; body: string; sample: boolean }

/** The text as a lead gets it: sample values, or one lead's. Unknown placeholders are refused. */
export async function previewTemplate(
  projectId: string,
  source:
    | { templateId: string }
    | { channel: TemplateChannel; subject: string | null; body: string; assetIds?: string[] },
  leadId?: string,
  signal?: AbortSignal,
): Promise<Preview> {
  const body: Record<string, unknown> =
    'templateId' in source
      ? { template_id: source.templateId }
      : {
          channel: source.channel,
          subject: source.channel === 'email' ? source.subject : null,
          body: source.body,
        }
  if ('channel' in source && source.assetIds?.length) body.asset_ids = source.assetIds
  if (leadId) body.lead_id = leadId
  return authedFetch<Preview>(`${templatesPath(projectId)}/preview`, {
    method: 'POST',
    body,
    signal,
  })
}

// --- sending ------------------------------------------------------------------------------------

/** `cancelled`: an automation stopped it before it went out. */
export type SkipReason =
  | 'opted_out'
  | 'no_consent'
  | 'no_phone'
  | 'no_email'
  | 'lead_unavailable'
  | 'cancelled'
  | 'customer'
  | 'recently_contacted'

export const SKIP_LABEL: Record<SkipReason, string> = {
  no_consent: 'no consent',
  opted_out: 'opted out',
  no_phone: 'no phone',
  no_email: 'no email',
  lead_unavailable: 'archived or merged',
  cancelled: 'stopped',
  customer: 'already customers',
  recently_contacted: 'contacted recently',
}

/** Where messages go on this server. Null: the channel is not set up. */
export type Delivery = 'log' | 'console' | 'smtp' | 'sarvam'

export type SendResult = {
  dryRun: boolean
  channel: OutreachChannel
  willSend: number
  skipped: Partial<Record<SkipReason, number>>
  alreadySent: number
  /** Real send: went out during the request. */
  sentNow: number
  /** Real send: waiting for the dispatcher (calls always do). */
  stillQueued: number
  delivery: Delivery | null
}

/** An honest line about where the messages of a channel go. */
export function deliveryNote(channel: OutreachChannel, delivery: Delivery | null): string {
  if (delivery === 'log')
    return 'Test mode: messages are written to a log on the server. Nobody receives them.'
  if (delivery === 'console')
    return 'No mail server is set up: emails are written to a log on the server, not sent.'
  if (delivery === 'smtp') return 'Emails go out through the mail server.'
  if (delivery === 'sarvam')
    return 'AI calls are placed a few at a time, only within calling hours.'
  return `${channel === 'call' ? 'AI calling' : outreachChannelLabel(channel)} is not set up on this server.`
}

export async function sendCampaign(
  projectId: string,
  campaignId: string,
  request: { channel: OutreachChannel; templateId: string | null; dryRun: boolean },
): Promise<SendResult> {
  const body: Record<string, unknown> = { channel: request.channel, dry_run: request.dryRun }
  if (request.channel !== 'call') body.template_id = request.templateId
  const r = await authedFetch<{
    dry_run: boolean
    channel: OutreachChannel
    will_send: number
    skipped: Partial<Record<SkipReason, number>>
    already_sent: number
    sent_now: number
    still_queued: number
    delivery: Delivery | null
  }>(`/projects/${projectId}/lead-campaigns/${campaignId}/send`, { method: 'POST', body })
  return {
    dryRun: r.dry_run,
    channel: r.channel,
    willSend: r.will_send,
    skipped: r.skipped,
    alreadySent: r.already_sent,
    sentNow: r.sent_now,
    stillQueued: r.still_queued,
    delivery: r.delivery,
  }
}

// --- messages -----------------------------------------------------------------------------------

export type MessageStatus = 'queued' | 'sent' | 'delivered' | 'failed' | 'skipped'

export const MESSAGE_STATUSES: readonly { id: MessageStatus; label: string }[] = [
  { id: 'queued', label: 'Queued' },
  { id: 'sent', label: 'Sent' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'failed', label: 'Failed' },
  { id: 'skipped', label: 'Skipped' },
]

export type OutreachMessage = {
  id: string
  leadId: string
  leadNumber: string
  /** Null when you may not open this lead. */
  leadName: string | null
  channel: OutreachChannel
  status: MessageStatus
  skipReason: SkipReason | null
  error: string | null
  templateName: string | null
  attempts: number
  queuedAt: string
  sentAt: string | null
  deliveredAt: string | null
}

export type ChannelSummary = Record<MessageStatus, number> & { channel: OutreachChannel }

export type MessagesPage = {
  summary: ChannelSummary[]
  /** Sent or delivered from the app, and confirmed delivered. */
  sentFromApp: { sent: number; delivered: number }
  /** Placed AI calls by outcome and disposition (null: not known yet). */
  calls: { outcome: string | null; disposition: string | null; calls: number }[]
  /** People who opened each content link of the campaign's messages. */
  clicks: { assetId: string; name: string; people: number }[]
  items: OutreachMessage[]
  nextCursor: string | null
}

type ApiMessage = {
  id: string
  lead_id: string
  lead_number: string
  lead_name: string | null
  channel: OutreachChannel
  status: MessageStatus
  skip_reason: SkipReason | null
  error: string | null
  template_name: string | null
  attempts: number
  queued_at: string
  sent_at: string | null
  delivered_at: string | null
}

export async function listMessages(
  projectId: string,
  campaignId: string,
  query: {
    status?: MessageStatus | null
    channel?: OutreachChannel | null
    cursor?: string | null
    limit?: number
  } = {},
): Promise<MessagesPage> {
  const params = new URLSearchParams()
  if (query.status) params.set('status', query.status)
  if (query.channel) params.set('channel', query.channel)
  params.set('limit', String(query.limit ?? 25))
  if (query.cursor) params.set('cursor', query.cursor)
  const r = await authedFetch<{
    summary: ChannelSummary[]
    sent_from_app: { sent: number; delivered: number }
    calls?: MessagesPage['calls']
    clicks?: { asset_id: string; name: string; people: number }[]
    items: ApiMessage[]
    next_cursor: string | null
  }>(`/projects/${projectId}/lead-campaigns/${campaignId}/messages?${params.toString()}`)
  return {
    summary: r.summary,
    sentFromApp: r.sent_from_app,
    calls: r.calls ?? [],
    clicks: (r.clicks ?? []).map((c) => ({ assetId: c.asset_id, name: c.name, people: c.people })),
    items: r.items.map((m) => ({
      id: m.id,
      leadId: m.lead_id,
      leadNumber: m.lead_number,
      leadName: m.lead_name,
      channel: m.channel,
      status: m.status,
      skipReason: m.skip_reason,
      error: m.error,
      templateName: m.template_name,
      attempts: m.attempts,
      queuedAt: m.queued_at,
      sentAt: m.sent_at,
      deliveredAt: m.delivered_at,
    })),
    nextCursor: r.next_cursor,
  }
}

// --- unsubscribe (public, no sign-in) -----------------------------------------------------------

export type Unsubscribe = { projectName: string; unsubscribed: boolean }

const unsubscribePath = (token: string) => `/unsubscribe/${encodeURIComponent(token)}`

type ApiUnsubscribe = { project_name: string; unsubscribed: boolean }

const mapUnsubscribe = (r: ApiUnsubscribe): Unsubscribe => ({
  projectName: r.project_name,
  unsubscribed: r.unsubscribed,
})

/** What the link does: whose emails stop, and whether they already have. */
export async function checkUnsubscribe(token: string): Promise<Unsubscribe> {
  return mapUnsubscribe(await apiFetch<ApiUnsubscribe>(unsubscribePath(token)))
}

export async function confirmUnsubscribe(token: string): Promise<Unsubscribe> {
  return mapUnsubscribe(await apiFetch<ApiUnsubscribe>(unsubscribePath(token), { method: 'POST' }))
}
