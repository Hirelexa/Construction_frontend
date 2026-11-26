/**
 * Before and after a campaign's sends from the app (`/projects/{id}/lead-campaigns/{id}/...`):
 * who a send would reach and what it costs, and sends planned for a later moment.
 */
import { authedFetch } from '../auth/authedFetch'
import type { Delivery, OutreachChannel, SkipReason } from './outreach'

const campaign = (projectId: string, campaignId: string) =>
  `/projects/${projectId}/lead-campaigns/${campaignId}`

/** The server sends money as decimal strings ("1.20"); the screens work in numbers. */
const money = (value: string | null): number | null => (value == null ? null : Number(value))

// --- reach preview ------------------------------------------------------------------------------

export type ChannelReach = {
  channel: OutreachChannel
  willReach: number
  alreadySent: number
  skipped: Partial<Record<SkipReason, number>>
  /** Rupees per message or call; null when no cost is recorded for the channel. */
  costEach: number | null
  estimatedCost: number | null
  /** Null: the channel is not set up on this server. */
  delivery: Delivery | null
}

export type ReachPreview = {
  people: number
  /** `audience`: the live audience before the start; `members`: the people fixed at the start. */
  basis: 'audience' | 'members'
  channels: ChannelReach[]
  /** Rupees across the channels; null when no channel has a cost. */
  estimatedCost: number | null
}

type ApiReach = {
  people: number
  basis: 'audience' | 'members'
  channels: {
    channel: OutreachChannel
    will_reach: number
    already_sent: number
    skipped: Partial<Record<SkipReason, number>>
    cost_each: string | null
    estimated_cost: string | null
    delivery: Delivery | null
  }[]
  estimated_cost: string | null
}

/** Per sending channel of the campaign: who a send would reach now, who not and why, the cost. */
export async function previewReach(projectId: string, campaignId: string): Promise<ReachPreview> {
  const r = await authedFetch<ApiReach>(`${campaign(projectId, campaignId)}/reach-preview`, {
    method: 'POST',
  })
  return {
    people: r.people,
    basis: r.basis,
    channels: r.channels.map((c) => ({
      channel: c.channel,
      willReach: c.will_reach,
      alreadySent: c.already_sent,
      skipped: c.skipped,
      costEach: money(c.cost_each),
      estimatedCost: money(c.estimated_cost),
      delivery: c.delivery,
    })),
    estimatedCost: money(r.estimated_cost),
  }
}

// --- planned sends ------------------------------------------------------------------------------

export type PlannedSendStatus = 'planned' | 'done' | 'failed' | 'cancelled'

export const PLANNED_STATUS_LABEL: Record<PlannedSendStatus, string> = {
  planned: 'Planned',
  done: 'Sent',
  failed: 'Failed',
  cancelled: 'Cancelled',
}

export type PlannedSend = {
  id: string
  channel: OutreachChannel
  templateId: string | null
  templateName: string | null
  sendAt: string
  status: PlannedSendStatus
  /** What happened when it ran, or why it failed. */
  result: string
  createdAt: string
  doneAt: string | null
}

type ApiSend = {
  id: string
  channel: OutreachChannel
  template_id: string | null
  template_name: string | null
  send_at: string
  status: PlannedSendStatus
  result: string
  created_at: string
  done_at: string | null
}

const mapSends = (r: { items: ApiSend[] }): PlannedSend[] =>
  r.items.map((s) => ({
    id: s.id,
    channel: s.channel,
    templateId: s.template_id,
    templateName: s.template_name,
    sendAt: s.send_at,
    status: s.status,
    result: s.result,
    createdAt: s.created_at,
    doneAt: s.done_at,
  }))

export async function listPlannedSends(
  projectId: string,
  campaignId: string,
): Promise<PlannedSend[]> {
  return mapSends(
    await authedFetch<{ items: ApiSend[] }>(`${campaign(projectId, campaignId)}/sends`),
  )
}

/**
 * Plan a send for `sendAt` (ISO with a timezone). It waits for the campaign to start; the server
 * queues it when it is due. Answers with every planned send of the campaign.
 */
export async function planSend(
  projectId: string,
  campaignId: string,
  request: { channel: OutreachChannel; templateId: string | null; sendAt: string },
): Promise<PlannedSend[]> {
  const body: Record<string, unknown> = { channel: request.channel, send_at: request.sendAt }
  if (request.channel !== 'call') body.template_id = request.templateId
  return mapSends(
    await authedFetch<{ items: ApiSend[] }>(`${campaign(projectId, campaignId)}/sends`, {
      method: 'POST',
      body,
    }),
  )
}

/** Cancel a planned send. Answers with every planned send of the campaign. */
export async function cancelPlannedSend(
  projectId: string,
  campaignId: string,
  sendId: string,
): Promise<PlannedSend[]> {
  return mapSends(
    await authedFetch<{ items: ApiSend[] }>(`${campaign(projectId, campaignId)}/sends/${sendId}`, {
      method: 'DELETE',
    }),
  )
}
