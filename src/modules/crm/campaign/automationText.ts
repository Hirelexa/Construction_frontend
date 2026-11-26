import type { Named } from '@shared/api/audiences'
import {
  type ActionType,
  type AutomationAction,
  type CallDisposition,
  type CallOutcome,
  type RunCounts,
  type RunStatus,
  type TriggerConfig,
  type TriggerType,
} from '@shared/api/automations'
import { outreachChannelLabel, type MessageTemplate } from '@shared/api/outreach'
import type { BadgeTone } from '@shared/components'
import { leadsText } from './campaignText'
import { count } from './rules'

/** What the trigger picker offers, in the order it shows them. */
export const TRIGGER_CHOICES: readonly { id: TriggerType; label: string }[] = [
  { id: 'lead_created', label: 'A new lead arrives' },
  { id: 'no_response', label: 'A lead gets no response' },
  { id: 'call_attempts', label: 'Calls do not reach the lead' },
  { id: 'status_changed', label: 'The status changes' },
  { id: 'score_reached', label: 'The score reaches a level' },
  { id: 'joined_segment', label: 'A lead joins a segment' },
  { id: 'site_visit_scheduled', label: 'A site visit is scheduled' },
  { id: 'site_visit_upcoming', label: 'A site visit is coming up' },
  { id: 'site_visit_completed', label: 'A site visit is completed' },
  { id: 'site_visit_missed', label: 'A lead misses a site visit' },
  { id: 'booking_confirmed', label: 'A booking is confirmed' },
  { id: 'ai_call_completed', label: 'An AI call is completed' },
]
export const triggerChoiceLabel = (type: TriggerType): string =>
  TRIGGER_CHOICES.find((t) => t.id === type)?.label ?? type

/** How an AI call ended, in words. */
export const CALL_OUTCOME_LABEL: Record<CallOutcome, string> = {
  connected: 'Connected',
  no_answer: 'No answer',
  busy: 'Busy',
  failed: 'Failed',
}

/** What the AI call concluded, in words. */
export const CALL_DISPOSITION_LABEL: Record<CallDisposition, string> = {
  hot_lead: 'Hot lead',
  warm_lead: 'Warm lead',
  cold_lead: 'Cold lead',
  not_interested: 'Not interested',
  callback_requested: 'Callback requested',
  wrong_person: 'Wrong person',
  dnc: 'Do not call',
}

/** "When an AI call is completed (no answer or busy; hot lead)". */
function callCompletedText(config: TriggerConfig): string {
  const parts = [
    orList((config.outcomes ?? []).map((o) => CALL_OUTCOME_LABEL[o].toLowerCase())),
    orList((config.dispositions ?? []).map((d) => CALL_DISPOSITION_LABEL[d].toLowerCase())),
  ].filter(Boolean)
  return `When an AI call is completed${parts.length ? ` (${parts.join('; ')})` : ''}`
}

const plural = (n: number, one: string, many: string) => `${count(n)} ${n === 1 ? one : many}`

/** "A", "A or B", "A, B or C". */
export function orList(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? ''
  return `${items.slice(0, -1).join(', ')} or ${items.at(-1)}`
}

/** The trigger in plain words: "When a lead gets no response in 24 hours". */
export function triggerText(
  type: TriggerType,
  config: TriggerConfig,
  segments: readonly Named[] = [],
): string {
  switch (type) {
    case 'lead_created':
      return 'When a new lead arrives'
    case 'no_response':
      return `When a lead gets no response in ${plural(config.hours ?? 0, 'hour', 'hours')}`
    case 'call_attempts':
      return `After ${plural(config.count ?? 0, 'call', 'calls')} without reaching the lead`
    case 'status_changed':
      return `When the status changes to ${orList(config.statuses ?? [])}`
    case 'score_reached':
      return `When the score reaches ${config.min_score ?? 0}`
    case 'joined_segment': {
      const segment = segments.find((s) => s.id === config.segment_id)
      return `When a lead joins ${segment ? segment.name : 'a segment'}`
    }
    case 'site_visit_scheduled':
      return 'When a site visit is scheduled'
    case 'site_visit_upcoming':
      return `${plural(config.hours_before ?? 0, 'hour', 'hours')} before a site visit`
    case 'site_visit_completed':
      return 'When a site visit is completed'
    case 'site_visit_missed':
      return 'When a lead misses a site visit'
    case 'booking_confirmed':
      return 'When a booking is confirmed'
    case 'ai_call_completed':
      return callCompletedText(config)
  }
}

/** What the action picker offers. */
export const ACTION_CHOICES: readonly { id: ActionType; label: string }[] = [
  { id: 'send_message', label: 'Send a message' },
  { id: 'ai_call', label: 'Place an AI call' },
  { id: 'assign_owner', label: 'Assign an owner' },
  { id: 'add_to_list', label: 'Add to a list' },
  { id: 'remove_from_list', label: 'Remove from a list' },
  { id: 'set_status', label: 'Set the status' },
  { id: 'set_qualification', label: 'Set the qualification' },
  { id: 'set_rating', label: 'Set the rating' },
  { id: 'add_label', label: 'Add a label' },
  { id: 'remove_label', label: 'Remove a label' },
  { id: 'create_follow_up', label: 'Create a follow-up' },
  { id: 'apply_call_answers', label: 'Fill in answers from the AI call' },
  { id: 'stop_messages', label: 'Stop queued messages' },
]

const SHORT: Record<ActionType, string> = {
  send_message: 'Send message',
  ai_call: 'AI call',
  assign_owner: 'Assign owner',
  add_to_list: 'Add to list',
  set_status: 'Set status',
  set_rating: 'Set rating',
  add_label: 'Add label',
  create_follow_up: 'Create follow-up',
  stop_messages: 'Stop messages',
  remove_from_list: 'Remove from list',
  set_qualification: 'Set qualification',
  remove_label: 'Remove label',
  apply_call_answers: 'Fill call answers',
}

/** An action in two or three words: "Send WhatsApp", "Assign owner". */
export function actionLabel(action: Pick<AutomationAction, 'type'> | AutomationAction): string {
  if (action.type === 'send_message' && 'channel' in action)
    return `Send ${outreachChannelLabel(action.channel)}`
  return SHORT[action.type as ActionType] ?? action.type
}

/** "Send WhatsApp · Assign owner": the actions on a card. */
export const actionsSummary = (actions: readonly AutomationAction[]): string =>
  actions.map(actionLabel).join(' · ')

export type ActionNames = {
  owners: readonly Named[]
  lists: readonly Named[]
  templates: readonly Pick<MessageTemplate, 'id' | 'name'>[]
}

const nameOf = (id: string, known: readonly Named[]) => known.find((k) => k.id === id)?.name

/** An action as a sentence: "Send the WhatsApp template “Welcome”". */
export function actionSentence(action: AutomationAction, names: ActionNames): string {
  switch (action.type) {
    case 'send_message': {
      const channel = outreachChannelLabel(action.channel)
      const template = nameOf(action.template_id, names.templates)
      return template
        ? `Send the ${channel} template “${template}”`
        : `Send a ${channel} template (no longer available)`
    }
    case 'ai_call':
      return 'Place an AI call'
    case 'assign_owner': {
      if (action.round_robin) {
        const people = action.round_robin.map((id) => nameOf(id, names.owners))
        return people.every((p) => p !== undefined)
          ? `Assign in turn to ${people.join(', ')}`
          : `Assign in turn to ${plural(action.round_robin.length, 'person', 'people')}`
      }
      return `Assign to ${nameOf(action.user_id, names.owners) ?? 'a chosen person'}`
    }
    case 'add_to_list': {
      const list = nameOf(action.list_id, names.lists)
      return list ? `Add to the list “${list}”` : 'Add to a list (no longer available)'
    }
    case 'set_status':
      return action.status === 'Lost' && action.lost_reason
        ? `Set the status to Lost (${action.lost_reason})`
        : `Set the status to ${action.status}`
    case 'set_rating':
      return `Set the rating to ${action.rating}`
    case 'add_label':
      return `Add the label “${action.label}”`
    case 'create_follow_up':
      return `Create the follow-up “${action.title}”, due ${dueText(action.due_in_hours)}`
    case 'stop_messages':
      return 'Stop the messages still waiting to go out'
    case 'remove_from_list': {
      const list = nameOf(action.list_id, names.lists)
      return list ? `Remove from the list “${list}”` : 'Remove from a list (no longer available)'
    }
    case 'set_qualification':
      return `Set the qualification to ${action.qualification}`
    case 'remove_label':
      return `Remove the label “${action.label}”`
    case 'apply_call_answers':
      return action.overwrite
        ? 'Fill in budget, BHK and timeline from the latest AI call, replacing what is there'
        : 'Fill in budget, BHK and timeline from the latest AI call, where they are empty'
  }
}

export const dueText = (hours: number): string =>
  hours === 0 ? 'right away' : `in ${plural(hours, 'hour', 'hours')}`

/** Run outcomes and statuses. */
export const RUN_STATUS: Record<RunStatus, { label: string; tone: BadgeTone }> = {
  done: { label: 'Done', tone: 'success' },
  partial: { label: 'Partly done', tone: 'warning' },
  failed: { label: 'Failed', tone: 'danger' },
  skipped: { label: 'Skipped', tone: 'neutral' },
}

export const RESULT_LABEL = { ok: 'Done', skipped: 'Skipped', failed: 'Failed' } as const

const TRIGGER_SHORT: Record<TriggerType, string> = {
  lead_created: 'New lead',
  no_response: 'No response',
  call_attempts: 'Calls not answered',
  status_changed: 'Status changed',
  score_reached: 'Score reached',
  joined_segment: 'Joined segment',
  site_visit_scheduled: 'Visit scheduled',
  site_visit_upcoming: 'Visit coming up',
  site_visit_completed: 'Visit completed',
  site_visit_missed: 'Visit missed',
  booking_confirmed: 'Booking confirmed',
  ai_call_completed: 'AI call completed',
}

/** What set a run off ("No response"); the trigger key as it is when the type is not known. */
export function runTriggerText(run: {
  triggerType: TriggerType | null
  triggerKey: string
}): string {
  return run.triggerType ? TRIGGER_SHORT[run.triggerType] : run.triggerKey
}

/** "Handled 12 leads: 10 done, 1 partly done, 1 failed." */
export function runCountsText(r: RunCounts): string {
  if (r.handled === 0) return 'Nobody to act on right now.'
  const parts = [
    r.done && `${count(r.done)} done`,
    r.partial && `${count(r.partial)} partly done`,
    r.failed && `${count(r.failed)} failed`,
    r.skipped && `${count(r.skipped)} skipped`,
  ].filter(Boolean)
  return `Handled ${leadsText(r.handled)}${parts.length ? `: ${parts.join(', ')}` : ''}.`
}

export const runsText = (n: number): string => `${plural(n, 'run', 'runs')} in the last 7 days`
