/**
 * Automations of a project's leads (`/projects/{id}/automations`): when something happens to a
 * lead (the trigger), and the lead matches the conditions, the server does the actions.
 *
 * An automation is always created switched off; activate and deactivate carry the version. The
 * trigger settings, the conditions (the same rules as a segment) and the actions keep the server's
 * shape, like a segment's rules do; everything else is camelCase here.
 */
import { authedFetch } from '../auth/authedFetch'
import {
  LEAD_STATUS_VALUES,
  cleanRules,
  hasRules,
  type SegmentConditions,
  type SegmentRules,
} from './audiences'
import type { TemplateChannel } from './outreach'

// --- triggers -----------------------------------------------------------------------------------

export const TRIGGER_TYPES = [
  'lead_created',
  'no_response',
  'call_attempts',
  'status_changed',
  'score_reached',
  'joined_segment',
  'site_visit_scheduled',
  'site_visit_upcoming',
  'site_visit_completed',
  'site_visit_missed',
  'booking_confirmed',
  'ai_call_completed',
] as const
export type TriggerType = (typeof TRIGGER_TYPES)[number]

/**
 * Triggers on a state the lead is in rather than on something that just happened. Only for these
 * can an automation also act on the leads who already match when it is switched on.
 */
export const STATE_TRIGGERS: readonly TriggerType[] = [
  'no_response',
  'call_attempts',
  'score_reached',
  'joined_segment',
]
export const isStateTrigger = (type: TriggerType): boolean => STATE_TRIGGERS.includes(type)

/** The settings of a trigger; each type uses at most one of them. */
export type TriggerConfig = {
  /** no_response: 1 to 720. */
  hours?: number
  /** call_attempts: 1 to 20. */
  count?: number
  /** status_changed: 1 to 7 lead statuses. */
  statuses?: string[]
  /** score_reached: 1 to 100. */
  min_score?: number
  /** joined_segment. */
  segment_id?: string
  /** site_visit_upcoming: 1 to 168. */
  hours_before?: number
  /** ai_call_completed: any of these outcomes; empty or missing for any. */
  outcomes?: CallOutcome[]
  /** ai_call_completed: any of these dispositions; empty or missing for any. */
  dispositions?: CallDisposition[]
}

/** How an AI call ended. */
export const CALL_OUTCOMES = ['connected', 'no_answer', 'busy', 'failed'] as const
export type CallOutcome = (typeof CALL_OUTCOMES)[number]

/** What the AI call concluded about the lead. */
export const CALL_DISPOSITIONS = [
  'hot_lead',
  'warm_lead',
  'cold_lead',
  'not_interested',
  'callback_requested',
  'wrong_person',
  'dnc',
] as const
export type CallDisposition = (typeof CALL_DISPOSITIONS)[number]

/** The ranges the server accepts, [lowest, highest]. */
export const LIMITS = {
  hours: [1, 720],
  count: [1, 20],
  minScore: [1, 100],
  hoursBefore: [1, 168],
  dueInHours: [0, 720],
  roundRobin: [2, 20],
  name: 80,
  description: 500,
  label: 40,
  title: 200,
  lostReason: 200,
} as const

// --- actions ------------------------------------------------------------------------------------

export const MAX_ACTIONS = 5

/** Every lead status but "Converted to Opportunity", which only converting a lead sets. */
export const SETTABLE_STATUSES = LEAD_STATUS_VALUES.filter((s) => s !== 'Converted to Opportunity')
export const AUTOMATION_RATINGS = ['Cold', 'Warm', 'Hot', 'Hold'] as const
export type AutomationRating = (typeof AUTOMATION_RATINGS)[number]
export const QUALIFICATIONS = ['Qualification Pending', 'Qualified', 'Unqualified'] as const
export type Qualification = (typeof QUALIFICATIONS)[number]

export type AutomationAction =
  | { type: 'send_message'; channel: TemplateChannel; template_id: string }
  | { type: 'ai_call' }
  /** One person, or `round_robin`: 2 to 20 people in turn. Exactly one of the two. */
  | { type: 'assign_owner'; user_id: string; round_robin?: never }
  | { type: 'assign_owner'; round_robin: string[]; user_id?: never }
  | { type: 'add_to_list'; list_id: string }
  /** `lost_reason` only (and always) for Lost. */
  | { type: 'set_status'; status: string; lost_reason?: string }
  | { type: 'set_rating'; rating: AutomationRating }
  | { type: 'add_label'; label: string }
  | { type: 'create_follow_up'; title: string; due_in_hours: number }
  /** Cancels the lead's messages that are queued and not sent yet. */
  | { type: 'stop_messages' }
  | { type: 'remove_from_list'; list_id: string }
  | { type: 'set_qualification'; qualification: Qualification }
  | { type: 'remove_label'; label: string }
  /**
   * Fill budget, BHK and timeline from the lead's latest AI call with answers. Without `overwrite`
   * only the empty ones are filled.
   */
  | { type: 'apply_call_answers'; overwrite: boolean }

export type ActionType = AutomationAction['type']

export const ACTION_TYPES: readonly ActionType[] = [
  'send_message',
  'ai_call',
  'assign_owner',
  'add_to_list',
  'remove_from_list',
  'set_status',
  'set_qualification',
  'set_rating',
  'add_label',
  'remove_label',
  'create_follow_up',
  'apply_call_answers',
  'stop_messages',
]

// --- automations --------------------------------------------------------------------------------

export type Automation = {
  id: string
  name: string
  description: string
  active: boolean
  activatedAt: string | null
  triggerType: TriggerType
  triggerConfig: TriggerConfig
  /** Null: every lead the trigger catches. */
  conditions: SegmentRules | null
  actions: AutomationAction[]
  /** State triggers only: also act on the leads who already match when it is switched on. */
  includeExisting: boolean
  lastRunAt: string | null
  runsLast7Days: number
  createdByName: string | null
  createdAt: string
  updatedAt: string
  version: number
}

type ApiAutomation = {
  id: string
  name: string
  description: string
  active: boolean
  activated_at: string | null
  trigger_type: TriggerType
  trigger_config: TriggerConfig | null
  conditions: SegmentRules | null
  actions: AutomationAction[]
  include_existing: boolean
  last_run_at: string | null
  runs_last_7_days: number
  created_by_name: string | null
  created_at: string
  updated_at: string
  version: number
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

const mapAutomation = (a: ApiAutomation): Automation => ({
  id: a.id,
  name: a.name,
  description: a.description,
  active: a.active,
  activatedAt: a.activated_at,
  triggerType: a.trigger_type,
  triggerConfig: a.trigger_config ?? {},
  conditions: a.conditions ? withNumbers(a.conditions) : null,
  actions: a.actions,
  includeExisting: a.include_existing,
  lastRunAt: a.last_run_at,
  runsLast7Days: a.runs_last_7_days,
  createdByName: a.created_by_name,
  createdAt: a.created_at,
  updatedAt: a.updated_at,
  version: a.version,
})

/** What the builder sends: everything the server needs to work out who it would catch. */
export type AutomationDraft = {
  triggerType: TriggerType
  triggerConfig: TriggerConfig
  conditions: SegmentRules | null
  actions: AutomationAction[]
  includeExisting: boolean
}

export type AutomationInput = AutomationDraft & { name: string; description: string }

/** Conditions as they are sent: cleaned, and null when none is left. */
const conditionsOut = (rules: SegmentRules | null): SegmentRules | null =>
  rules && hasRules(rules) ? cleanRules(rules) : null

function toApi(input: Partial<AutomationInput>): Record<string, unknown> {
  const body: Record<string, unknown> = {}
  if (input.name !== undefined) body.name = input.name
  if (input.description !== undefined) body.description = input.description
  if (input.triggerType !== undefined) body.trigger_type = input.triggerType
  if (input.triggerConfig !== undefined) body.trigger_config = input.triggerConfig
  if (input.conditions !== undefined) body.conditions = conditionsOut(input.conditions)
  if (input.actions !== undefined) body.actions = input.actions
  if (input.includeExisting !== undefined) body.include_existing = input.includeExisting
  return body
}

const automations = (projectId: string) => `/projects/${projectId}/automations`

export type AutomationPage = { items: Automation[]; total: number }

/** A page of the project's automations, by name. */
export async function listAutomations(
  projectId: string,
  query: { q?: string; limit?: number; offset?: number } = {},
): Promise<AutomationPage> {
  const params = new URLSearchParams()
  const q = query.q?.trim()
  if (q) params.set('q', q)
  params.set('limit', String(query.limit ?? 50))
  params.set('offset', String(query.offset ?? 0))
  const page = await authedFetch<{ items: ApiAutomation[]; total: number }>(
    `${automations(projectId)}?${params.toString()}`,
  )
  return { items: page.items.map(mapAutomation), total: page.total }
}

export async function getAutomation(projectId: string, automationId: string): Promise<Automation> {
  return mapAutomation(
    await authedFetch<ApiAutomation>(`${automations(projectId)}/${automationId}`),
  )
}

/** Always created switched off. */
export async function createAutomation(
  projectId: string,
  input: AutomationInput,
): Promise<Automation> {
  return mapAutomation(
    await authedFetch<ApiAutomation>(automations(projectId), {
      method: 'POST',
      body: toApi(input),
    }),
  )
}

/**
 * Change some fields. A new trigger type goes with its settings. The server refuses (409) a stale
 * version and a name already in use.
 */
export async function updateAutomation(
  projectId: string,
  automationId: string,
  version: number,
  changes: Partial<AutomationInput>,
): Promise<Automation> {
  return mapAutomation(
    await authedFetch<ApiAutomation>(`${automations(projectId)}/${automationId}`, {
      method: 'PATCH',
      body: { version, ...toApi(changes) },
    }),
  )
}

export const deleteAutomation = (projectId: string, automationId: string): Promise<void> =>
  authedFetch<void>(`${automations(projectId)}/${automationId}`, { method: 'DELETE' })

/**
 * Switch it on or off. The server refuses (409) a stale version, and (422) switching on when
 * something it uses is no longer valid; its message says what.
 */
export async function setAutomationActive(
  projectId: string,
  automationId: string,
  version: number,
  active: boolean,
): Promise<Automation> {
  return mapAutomation(
    await authedFetch<ApiAutomation>(
      `${automations(projectId)}/${automationId}/${active ? 'activate' : 'deactivate'}`,
      { method: 'POST', body: { version } },
    ),
  )
}

// --- preview ------------------------------------------------------------------------------------

export type PreviewLead = { leadId: string; leadNumber: string; leadName: string | null }
export type ActionPreview = {
  type: ActionType
  willDo: number
  skipped: { reason: string; count: number }[]
}

export type AutomationPreview = {
  /** Leads the next run would act on now (a run handles at most 500). */
  count: number
  /** More than one run's worth. */
  more: boolean
  /** A state trigger that is off (or a draft) without include_existing: leads it will leave alone. */
  alreadyMatching: number
  /** Event triggers: how many it would have caught in the last 7 days. Null otherwise. */
  last7Days: number | null
  /** Up to 20 of `count`. The name is null when you may not open that lead. */
  leads: PreviewLead[]
  /** One per action, in the same order. */
  actions: ActionPreview[]
}

type ApiPreview = {
  count: number
  more: boolean
  already_matching: number
  last_7_days: number | null
  leads: { lead_id: string; lead_number: string; lead_name: string | null }[]
  actions: { type: ActionType; will_do: number; skipped: { reason: string; count: number }[] }[]
}

const mapPreview = (p: ApiPreview): AutomationPreview => ({
  count: p.count,
  more: p.more,
  alreadyMatching: p.already_matching,
  last7Days: p.last_7_days,
  leads: p.leads.map((l) => ({
    leadId: l.lead_id,
    leadNumber: l.lead_number,
    leadName: l.lead_name,
  })),
  actions: p.actions.map((a) => ({ type: a.type, willDo: a.will_do, skipped: a.skipped })),
})

/** Who a draft would catch right now. Nothing is saved. */
export async function previewDraft(
  projectId: string,
  draft: AutomationDraft,
  signal?: AbortSignal,
): Promise<AutomationPreview> {
  return mapPreview(
    await authedFetch<ApiPreview>(`${automations(projectId)}/preview`, {
      method: 'POST',
      body: toApi(draft),
      signal,
    }),
  )
}

/** Who a saved automation would catch right now. */
export async function previewAutomation(
  projectId: string,
  automationId: string,
): Promise<AutomationPreview> {
  return mapPreview(
    await authedFetch<ApiPreview>(`${automations(projectId)}/${automationId}/preview`, {
      method: 'POST',
    }),
  )
}

// --- runs ---------------------------------------------------------------------------------------

export type RunCounts = {
  handled: number
  done: number
  partial: number
  failed: number
  skipped: number
}

/** Run it once, now, on the leads it would catch. The server refuses (409) when it is off. */
export const runAutomationNow = (projectId: string, automationId: string): Promise<RunCounts> =>
  authedFetch<RunCounts>(`${automations(projectId)}/${automationId}/run-now`, { method: 'POST' })

export const RUN_STATUSES = ['done', 'partial', 'failed', 'skipped'] as const
export type RunStatus = (typeof RUN_STATUSES)[number]

export type RunOutcome = {
  /** The action's type. */
  action: string
  result: 'ok' | 'skipped' | 'failed'
  /** Why it was skipped or failed, as a sentence from the server. */
  reason: string | null
}

export type AutomationRun = {
  id: string
  leadId: string
  leadNumber: string
  /** Null when you may not open this lead. */
  leadName: string | null
  /** What set it off; null for a key the server could not read. */
  triggerType: TriggerType | null
  triggerKey: string
  status: RunStatus
  /** One per action, in order. */
  outcome: RunOutcome[]
  /** Why the whole run was skipped, as a sentence from the server. */
  error: string | null
  ranAt: string
}

type ApiRun = {
  id: string
  lead_id: string
  lead_number: string
  lead_name: string | null
  trigger_type: TriggerType | null
  trigger_key: string
  status: RunStatus
  outcome: RunOutcome[] | null
  error: string | null
  ran_at: string
}

export type RunPage = { items: AutomationRun[]; total: number }

/** What it did, newest first. */
export async function listRuns(
  projectId: string,
  automationId: string,
  query: { status?: RunStatus | null; limit?: number; offset?: number } = {},
): Promise<RunPage> {
  const params = new URLSearchParams()
  if (query.status) params.set('status', query.status)
  params.set('limit', String(query.limit ?? 25))
  params.set('offset', String(query.offset ?? 0))
  const page = await authedFetch<{ items: ApiRun[]; total: number }>(
    `${automations(projectId)}/${automationId}/runs?${params.toString()}`,
  )
  return {
    items: page.items.map((r) => ({
      id: r.id,
      leadId: r.lead_id,
      leadNumber: r.lead_number,
      leadName: r.lead_name,
      triggerType: r.trigger_type,
      triggerKey: r.trigger_key,
      status: r.status,
      outcome: r.outcome ?? [],
      error: r.error,
      ranAt: r.ran_at,
    })),
    total: page.total,
  }
}
