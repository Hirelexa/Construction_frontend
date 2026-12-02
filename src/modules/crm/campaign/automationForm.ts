import { LEAD_STATUS_VALUES, cleanRules, hasRules, type SegmentRules } from '@shared/api/audiences'
import {
  AUTOMATION_RATINGS,
  CALL_DISPOSITIONS,
  CALL_OUTCOMES,
  LIMITS,
  QUALIFICATIONS,
  isStateTrigger,
  type ActionType,
  type Automation,
  type AutomationAction,
  type AutomationDraft,
  type AutomationInput,
  type AutomationRating,
  type Qualification,
  type TriggerConfig,
  type TriggerType,
} from '@shared/api/automations'
import type { MessageTemplate, TemplateChannel } from '@shared/api/outreach'
import { budgetsCrossed, scoresCrossed } from './rules'

/** The trigger as the builder edits it: numbers stay text until saving. */
export type TriggerForm = {
  type: TriggerType
  hours: string
  count: string
  statuses: string[]
  minScore: string
  segmentId: string
  hoursBefore: string
  /** ai_call_completed: none picked means any. */
  outcomes: string[]
  dispositions: string[]
}

/** One action as the builder edits it. Only the fields of its type are sent. */
export type ActionForm = {
  /** Stays with the action when an earlier one is removed. */
  key: number
  type: ActionType
  channel: TemplateChannel
  templateId: string
  assign: 'one' | 'round_robin'
  userId: string
  roundRobin: string[]
  listId: string
  status: string
  lostReason: string
  rating: string
  label: string
  title: string
  dueInHours: string
  qualification: string
  /** apply_call_answers: replace what is already filled in too. */
  overwrite: boolean
}

export type AutomationForm = {
  name: string
  description: string
  trigger: TriggerForm
  /** Off: no conditions, every lead the trigger catches. */
  useConditions: boolean
  conditions: SegmentRules
  actions: ActionForm[]
  includeExisting: boolean
}

const BLANK_TRIGGER: TriggerForm = {
  type: 'lead_created',
  hours: '24',
  count: '3',
  statuses: [],
  minScore: '70',
  segmentId: '',
  hoursBefore: '24',
  outcomes: [],
  dispositions: [],
}

export function blankAction(key: number, type: ActionType = 'send_message'): ActionForm {
  return {
    key,
    type,
    channel: 'whatsapp',
    templateId: '',
    assign: 'one',
    userId: '',
    roundRobin: [],
    listId: '',
    status: '',
    lostReason: '',
    rating: '',
    label: '',
    title: '',
    dueInHours: '24',
    qualification: '',
    overwrite: false,
  }
}

export function triggerFormOf(type: TriggerType, config: TriggerConfig): TriggerForm {
  const text = (n: number | undefined, fallback: string) => (n === undefined ? fallback : String(n))
  return {
    type,
    hours: text(config.hours, BLANK_TRIGGER.hours),
    count: text(config.count, BLANK_TRIGGER.count),
    statuses: config.statuses ?? [],
    minScore: text(config.min_score, BLANK_TRIGGER.minScore),
    segmentId: config.segment_id ?? '',
    hoursBefore: text(config.hours_before, BLANK_TRIGGER.hoursBefore),
    outcomes: config.outcomes ?? [],
    dispositions: config.dispositions ?? [],
  }
}

export function actionFormOf(action: AutomationAction, key: number): ActionForm {
  const form = blankAction(key, action.type)
  switch (action.type) {
    case 'send_message':
      return { ...form, channel: action.channel, templateId: action.template_id }
    case 'assign_owner':
      return action.round_robin
        ? { ...form, assign: 'round_robin', roundRobin: action.round_robin }
        : { ...form, userId: action.user_id }
    case 'add_to_list':
    case 'remove_from_list':
      return { ...form, listId: action.list_id }
    case 'set_qualification':
      return { ...form, qualification: action.qualification }
    case 'remove_label':
      return { ...form, label: action.label }
    case 'apply_call_answers':
      return { ...form, overwrite: action.overwrite }
    case 'set_status':
      return { ...form, status: action.status, lostReason: action.lost_reason ?? '' }
    case 'set_rating':
      return { ...form, rating: action.rating }
    case 'add_label':
      return { ...form, label: action.label }
    case 'create_follow_up':
      return { ...form, title: action.title, dueInHours: String(action.due_in_hours) }
    default:
      return form
  }
}

/** The builder's starting values: the automation's, or a blank one with one action. */
export function formOf(a?: Automation): AutomationForm {
  if (!a)
    return {
      name: '',
      description: '',
      trigger: BLANK_TRIGGER,
      useConditions: false,
      conditions: {},
      actions: [blankAction(1)],
      includeExisting: false,
    }
  return {
    name: a.name,
    description: a.description,
    trigger: triggerFormOf(a.triggerType, a.triggerConfig),
    useConditions: a.conditions !== null,
    conditions: a.conditions ?? {},
    actions: a.actions.map((action, i) => actionFormOf(action, i + 1)),
    includeExisting: a.includeExisting,
  }
}

// --- from the form to what is sent -------------------------------------------------------------

export type Built<T> = { ok: true; value: T } | { ok: false; problem: string }
const ok = <T>(value: T): Built<T> => ({ ok: true, value })
const problem = <T>(text: string): Built<T> => ({ ok: false, problem: text })

/** A whole number typed in a box, when it is within [lo, hi]. */
function whole(text: string, [lo, hi]: readonly [number, number]): number | null {
  if (!/^\s*\d+\s*$/.test(text)) return null
  const n = Number(text)
  return n >= lo && n <= hi ? n : null
}

const range = ([lo, hi]: readonly [number, number]) => `${lo} to ${hi}`

export function triggerConfigOf(t: TriggerForm): Built<TriggerConfig> {
  switch (t.type) {
    case 'no_response': {
      const hours = whole(t.hours, LIMITS.hours)
      return hours === null
        ? problem(`Set the hours without a response (${range(LIMITS.hours)}).`)
        : ok({ hours })
    }
    case 'call_attempts': {
      const n = whole(t.count, LIMITS.count)
      return n === null
        ? problem(`Set the number of calls (${range(LIMITS.count)}).`)
        : ok({ count: n })
    }
    case 'status_changed': {
      const statuses = LEAD_STATUS_VALUES.filter((s) => t.statuses.includes(s))
      return statuses.length === 0 ? problem('Pick at least one status.') : ok({ statuses })
    }
    case 'score_reached': {
      const score = whole(t.minScore, LIMITS.minScore)
      return score === null
        ? problem(`Set the score (${range(LIMITS.minScore)}).`)
        : ok({ min_score: score })
    }
    case 'joined_segment':
      return t.segmentId ? ok({ segment_id: t.segmentId }) : problem('Pick a segment.')
    case 'site_visit_upcoming': {
      const hours = whole(t.hoursBefore, LIMITS.hoursBefore)
      return hours === null
        ? problem(`Set the hours before the visit (${range(LIMITS.hoursBefore)}).`)
        : ok({ hours_before: hours })
    }
    case 'ai_call_completed':
      return ok({
        outcomes: CALL_OUTCOMES.filter((o) => t.outcomes.includes(o)),
        dispositions: CALL_DISPOSITIONS.filter((d) => t.dispositions.includes(d)),
      })
    default:
      return ok({})
  }
}

export function actionOf(a: ActionForm): Built<AutomationAction> {
  switch (a.type) {
    case 'send_message':
      return a.templateId
        ? ok({ type: 'send_message', channel: a.channel, template_id: a.templateId })
        : problem('Pick a template.')
    case 'ai_call':
      return ok({ type: 'ai_call' })
    case 'stop_messages':
      return ok({ type: 'stop_messages' })
    case 'assign_owner': {
      if (a.assign === 'one')
        return a.userId
          ? ok({ type: 'assign_owner', user_id: a.userId })
          : problem('Pick a person.')
      const people = [...new Set(a.roundRobin)]
      const [lo, hi] = LIMITS.roundRobin
      return people.length < lo || people.length > hi
        ? problem(`Pick ${lo} to ${hi} people to take turns.`)
        : ok({ type: 'assign_owner', round_robin: people })
    }
    case 'add_to_list':
      return a.listId ? ok({ type: 'add_to_list', list_id: a.listId }) : problem('Pick a list.')
    case 'remove_from_list':
      return a.listId
        ? ok({ type: 'remove_from_list', list_id: a.listId })
        : problem('Pick a list.')
    case 'set_qualification':
      return (QUALIFICATIONS as readonly string[]).includes(a.qualification)
        ? ok({ type: 'set_qualification', qualification: a.qualification as Qualification })
        : problem('Pick a qualification.')
    case 'remove_label': {
      const label = a.label.trim()
      return label ? ok({ type: 'remove_label', label }) : problem('Write the label.')
    }
    case 'apply_call_answers':
      return ok({ type: 'apply_call_answers', overwrite: a.overwrite })
    case 'set_status': {
      if (!a.status) return problem('Pick a status.')
      if (a.status !== 'Lost') return ok({ type: 'set_status', status: a.status })
      const reason = a.lostReason.trim()
      return reason
        ? ok({ type: 'set_status', status: a.status, lost_reason: reason })
        : problem('Say why the lead is lost.')
    }
    case 'set_rating':
      return (AUTOMATION_RATINGS as readonly string[]).includes(a.rating)
        ? ok({ type: 'set_rating', rating: a.rating as AutomationRating })
        : problem('Pick a rating.')
    case 'add_label': {
      const label = a.label.trim()
      return label ? ok({ type: 'add_label', label }) : problem('Write the label.')
    }
    case 'create_follow_up': {
      const title = a.title.trim()
      if (!title) return problem('Write what the follow-up is.')
      const due = whole(a.dueInHours, LIMITS.dueInHours)
      return due === null
        ? problem(`Set when it is due (${range(LIMITS.dueInHours)} hours).`)
        : ok({ type: 'create_follow_up', title, due_in_hours: due })
    }
  }
}

/** The conditions as they are sent: none when switched off or empty. */
export const conditionsOf = (f: AutomationForm): SegmentRules | null =>
  f.useConditions && hasRules(f.conditions) ? cleanRules(f.conditions) : null

function conditionsProblem(f: AutomationForm): string | null {
  if (!f.useConditions) return null
  const c = f.conditions
  const blocks = [c, ...(c.groups ?? []), ...(c.exclude ? [c.exclude] : [])]
  if (blocks.some(budgetsCrossed)) return 'Only if: the lowest budget is above the highest.'
  if (blocks.some(scoresCrossed)) return 'Only if: the lowest score is above the highest.'
  return null
}

const includeOf = (f: AutomationForm) => isStateTrigger(f.trigger.type) && f.includeExisting

/** Everything to save, or the first thing still missing. */
export function inputOf(f: AutomationForm): Built<AutomationInput> {
  const name = f.name.trim()
  if (!name) return problem('Give the automation a name.')
  const trigger = triggerConfigOf(f.trigger)
  if (!trigger.ok) return problem(`When: ${trigger.problem}`)
  const crossed = conditionsProblem(f)
  if (crossed) return problem(crossed)
  if (f.actions.length === 0) return problem('Add at least one action.')
  const actions: AutomationAction[] = []
  for (const [i, form] of f.actions.entries()) {
    const built = actionOf(form)
    if (!built.ok) return problem(`Action ${i + 1}: ${built.problem}`)
    actions.push(built.value)
  }
  return ok({
    name,
    description: f.description.trim(),
    triggerType: f.trigger.type,
    triggerConfig: trigger.value,
    conditions: conditionsOf(f),
    actions,
    includeExisting: includeOf(f),
  })
}

/**
 * What the live preview asks about: the trigger, the conditions and the actions already filled in
 * (`sent` holds their places in the form). Null with a hint while there is nothing to ask yet.
 */
export function draftOf(
  f: AutomationForm,
): { draft: AutomationDraft; sent: number[] } | { draft: null; hint: string } {
  const trigger = triggerConfigOf(f.trigger)
  if (!trigger.ok) return { draft: null, hint: trigger.problem }
  const crossed = conditionsProblem(f)
  if (crossed) return { draft: null, hint: crossed }
  const sent: number[] = []
  const actions: AutomationAction[] = []
  for (const [i, form] of f.actions.entries()) {
    const built = actionOf(form)
    if (built.ok) {
      sent.push(i)
      actions.push(built.value)
    }
  }
  if (actions.length === 0)
    return { draft: null, hint: 'Finish an action to see who it would catch.' }
  return {
    draft: {
      triggerType: f.trigger.type,
      triggerConfig: trigger.value,
      conditions: conditionsOf(f),
      actions,
      includeExisting: includeOf(f),
    },
    sent,
  }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** The fields that changed: all a PATCH needs. A changed trigger goes with its settings. */
export function changesOf(
  next: AutomationInput,
  before: AutomationInput,
): Partial<AutomationInput> {
  const out: Partial<AutomationInput> = {}
  if (next.name !== before.name) out.name = next.name
  if (next.description !== before.description) out.description = next.description
  if (next.triggerType !== before.triggerType || !same(next.triggerConfig, before.triggerConfig)) {
    out.triggerType = next.triggerType
    out.triggerConfig = next.triggerConfig
  }
  if (!same(next.conditions, before.conditions)) out.conditions = next.conditions
  if (!same(next.actions, before.actions)) out.actions = next.actions
  if (next.includeExisting !== before.includeExisting) out.includeExisting = next.includeExisting
  return out
}

// --- starting points ----------------------------------------------------------------------------

export const STARTERS = [
  {
    id: 'multi_channel',
    title: 'Multi-channel lead outreach',
    hint: 'Target selected lists or physical leads via AI calling, WhatsApp, and Email together.',
  },
  {
    id: 'welcome',
    title: 'Welcome new leads on WhatsApp',
    hint: 'Send a WhatsApp template as soon as a lead arrives.',
  },
  {
    id: 'no_response',
    title: 'Call when no response in 24 hours',
    hint: 'An AI call for leads nobody has reached in a day.',
  },
  {
    id: 'missed_calls',
    title: 'Re-engage after 3 missed calls',
    hint: 'Add them to a list and mark them Cold.',
  },
  {
    id: 'high_score',
    title: 'Hand high scorers to sales',
    hint: 'Assign leads who score 70 or more, with a follow-up.',
  },
] as const
export type StarterId = (typeof STARTERS)[number]['id']

/**
 * A starting point filled in: name, trigger and actions. What only the user can pick (the list,
 * the person) is left empty; the welcome message uses the first WhatsApp template, if there is one.
 */
export function starterForm(
  id: StarterId,
  templates: readonly Pick<MessageTemplate, 'id' | 'channel'>[],
  nextKey: () => number,
): AutomationForm {
  const title = STARTERS.find((s) => s.id === id)?.title ?? ''
  const base = { ...formOf(), name: title }
  const action = (type: ActionType, patch: Partial<ActionForm> = {}): ActionForm => ({
    ...blankAction(nextKey(), type),
    ...patch,
  })
  switch (id) {
    case 'multi_channel':
      return {
        ...base,
        name: 'Multi-channel lead outreach',
        trigger: { ...BLANK_TRIGGER, type: 'lead_created' },
        useConditions: true,
        actions: [
          action('send_message', {
            channel: 'whatsapp',
            templateId: templates.find((t) => t.channel === 'whatsapp')?.id ?? '',
          }),
          action('ai_call'),
          action('send_message', {
            channel: 'email',
            templateId: templates.find((t) => t.channel === 'email')?.id ?? '',
          }),
        ],
      }
    case 'welcome':
      return {
        ...base,
        trigger: { ...BLANK_TRIGGER, type: 'lead_created' },
        actions: [
          action('send_message', {
            channel: 'whatsapp',
            templateId: templates.find((t) => t.channel === 'whatsapp')?.id ?? '',
          }),
        ],
      }
    case 'no_response':
      return {
        ...base,
        trigger: { ...BLANK_TRIGGER, type: 'no_response', hours: '24' },
        actions: [action('ai_call')],
      }
    case 'missed_calls':
      return {
        ...base,
        trigger: { ...BLANK_TRIGGER, type: 'call_attempts', count: '3' },
        actions: [action('add_to_list'), action('set_rating', { rating: 'Cold' })],
      }
    case 'high_score':
      return {
        ...base,
        trigger: { ...BLANK_TRIGGER, type: 'score_reached', minScore: '70' },
        actions: [
          action('assign_owner'),
          action('create_follow_up', { title: 'Call this high-scoring lead', dueInHours: '4' }),
        ],
      }
  }
}
