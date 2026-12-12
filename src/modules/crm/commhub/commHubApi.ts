/**
 * Unified Communication Hub (S27) & Domain Event Outbox (T4) API client.
 */
import { authedFetch } from '@shared/auth/authedFetch'

const base = (projectId: string) => `/projects/${projectId}`

export type EntityType = 'lead' | 'customer' | 'partner'
export type CallDirection = 'outbound' | 'inbound'
export type ManualCallStatus =
  'initiated' | 'connected' | 'no_answer' | 'busy' | 'failed' | 'completed'
export type CommChannel = 'whatsapp' | 'sms' | 'email'

export type CallLog = {
  id: string
  project_id: string
  entity_type: EntityType
  entity_id: string
  lead_id: string | null
  direction: CallDirection
  phone_e164: string
  status: ManualCallStatus
  outcome: string | null
  duration_seconds: number
  notes: string
  provider_ref: string | null
  logged_by: string | null
  called_at: string
  created_at: string
}

export type CommHubSendOut = {
  id: string
  entity_type: EntityType
  entity_id: string
  channel: CommChannel
  status: string
  to_address: string
  sent_at: string | null
  queued_at: string
}

export type CommHubHistoryItem = {
  id: string
  kind: 'manual_call' | 'ai_call' | 'message'
  channel: string
  entity_type: EntityType
  entity_id: string | null
  status: string
  summary: string
  occurred_at: string
}

export type TriggerCatalogItem = {
  event_type: string
  label: string
  category: string
  channels: string[]
  description: string
  outbox_count: number
}

export type OutboxEvent = {
  id: string
  project_id: string
  event_type: string
  entity_type: string
  entity_id: string
  payload: Record<string, unknown>
  status: 'pending' | 'processing' | 'processed' | 'failed' | 'dead_letter'
  attempts: number
  last_error: string | null
  next_attempt_at: string
  processed_at: string | null
  created_at: string
}

export type OutboxProcessReport = {
  picked: number
  processed: number
  failed: number
  dead_lettered: number
}

export type Page<T> = { items: T[]; total: number; limit: number; offset: number }

export const listCallLogs = (
  projectId: string,
  params?: { entity_id?: string; limit?: number },
) => {
  const sp = new URLSearchParams()
  if (params?.entity_id) sp.set('entity_id', params.entity_id)
  if (params?.limit) sp.set('limit', String(params.limit))
  const q = sp.toString()
  return authedFetch<Page<CallLog>>(`${base(projectId)}/commhub/calls${q ? `?${q}` : ''}`)
}

export const createCallLog = (
  projectId: string,
  body: {
    entity_type: EntityType
    entity_id: string
    direction: CallDirection
    phone_e164: string
    status: ManualCallStatus
    outcome?: string | null
    duration_seconds: number
    notes?: string
  },
) =>
  authedFetch<CallLog>(`${base(projectId)}/commhub/calls`, {
    method: 'POST',
    body,
  })

export const sendCommHubMessage = (
  projectId: string,
  body: {
    entity_type: EntityType
    entity_id: string
    channel: CommChannel
    to_address: string
    subject?: string | null
    body: string
  },
) =>
  authedFetch<CommHubSendOut>(`${base(projectId)}/commhub/send`, {
    method: 'POST',
    body,
  })

export const listCommHubHistory = (
  projectId: string,
  params?: { channel?: string; entity_id?: string; limit?: number },
) => {
  const sp = new URLSearchParams()
  if (params?.channel) sp.set('channel', params.channel)
  if (params?.entity_id) sp.set('entity_id', params.entity_id)
  if (params?.limit) sp.set('limit', String(params.limit))
  const q = sp.toString()
  return authedFetch<Page<CommHubHistoryItem>>(
    `${base(projectId)}/commhub/history${q ? `?${q}` : ''}`,
  )
}

export const listCommHubTriggers = (projectId: string) =>
  authedFetch<TriggerCatalogItem[]>(`${base(projectId)}/commhub/triggers`)

export const listOutboxEvents = (
  projectId: string,
  params?: { status?: string; event_type?: string; limit?: number },
) => {
  const sp = new URLSearchParams()
  if (params?.status) sp.set('status', params.status)
  if (params?.event_type) sp.set('event_type', params.event_type)
  if (params?.limit) sp.set('limit', String(params.limit))
  const q = sp.toString()
  return authedFetch<Page<OutboxEvent>>(`${base(projectId)}/outbox-events${q ? `?${q}` : ''}`)
}

export const processOutboxBatch = (projectId: string) =>
  authedFetch<OutboxProcessReport>(`${base(projectId)}/outbox-events/process`, {
    method: 'POST',
  })

export const startAiCall = (projectId: string, leadId: string) => {
  const key = `commhub-ai-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  return authedFetch<{ id: string; status: string }>(
    `${base(projectId)}/leads/${leadId}/ai-calls`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': key },
      body: { consent_confirmed: true },
    },
  )
}
