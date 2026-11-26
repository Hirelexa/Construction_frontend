/**
 * What the Campaign page knows about one lead: the messages campaigns and automations sent it
 * (`/leads/{id}/messages`, never the text or the address) and the lists, segments and campaigns it
 * belongs to (`/leads/{id}/audiences`).
 */
import { authedFetch } from '@shared/auth/authedFetch'
import type { MessageStatus, OutreachChannel, SkipReason } from '@shared/api/outreach'

export type LeadMessage = {
  id: string
  channel: OutreachChannel
  status: MessageStatus
  skipReason: SkipReason | null
  error: string | null
  campaignId: string | null
  campaignName: string | null
  automationId: string | null
  automationName: string | null
  templateName: string | null
  queuedAt: string
  sentAt: string | null
  deliveredAt: string | null
}

type ApiLeadMessage = {
  id: string
  channel: OutreachChannel
  status: MessageStatus
  skip_reason: SkipReason | null
  error: string | null
  campaign_id: string | null
  campaign_name: string | null
  automation_id: string | null
  automation_name: string | null
  template_name: string | null
  queued_at: string
  sent_at: string | null
  delivered_at: string | null
}

const leadPath = (projectId: string, leadId: string) => `/projects/${projectId}/leads/${leadId}`

/** The lead's messages from campaigns and automations, as the server orders them. */
export async function getLeadMessages(projectId: string, leadId: string): Promise<LeadMessage[]> {
  const page = await authedFetch<{ items: ApiLeadMessage[] }>(
    `${leadPath(projectId, leadId)}/messages`,
  )
  return page.items.map((m) => ({
    id: m.id,
    channel: m.channel,
    status: m.status,
    skipReason: m.skip_reason,
    error: m.error,
    campaignId: m.campaign_id,
    campaignName: m.campaign_name,
    automationId: m.automation_id,
    automationName: m.automation_name,
    templateName: m.template_name,
    queuedAt: m.queued_at,
    sentAt: m.sent_at,
    deliveredAt: m.delivered_at,
  }))
}

export type NamedRef = { id: string; name: string }

export type LeadAudiences = {
  lists: NamedRef[]
  /** The segments it matches now, of the first `segmentsChecked` by name. */
  segments: NamedRef[]
  campaigns: (NamedRef & { status: string })[]
  segmentsChecked: number
}

export async function getLeadAudiences(projectId: string, leadId: string): Promise<LeadAudiences> {
  const a = await authedFetch<{
    lists: NamedRef[]
    segments: NamedRef[]
    campaigns: (NamedRef & { status: string })[]
    segments_checked: number
  }>(`${leadPath(projectId, leadId)}/audiences`)
  return {
    lists: a.lists,
    segments: a.segments,
    campaigns: a.campaigns,
    segmentsChecked: a.segments_checked,
  }
}
