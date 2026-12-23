/** The payment reminder rules of a project: add the suggested ones, switch one on or off. */
import { authedFetch } from '@shared/auth/authedFetch'

export type ReminderRule = {
  id: string
  name: string
  stage: string
  offset_days: number
  channel: string
  template_body: string
  is_active: boolean
}

/** The stages the server has a suggested rule for (`SUGGESTED_RULES` in finance/automation_ops.py). */
const SUGGESTED_STAGES = ['due_today', 'overdue_7', 'overdue_15', 'overdue_30']

/** True while a suggested stage has no rule yet, so there is something to add. */
export const canSuggestRules = (rules: readonly ReminderRule[]): boolean =>
  SUGGESTED_STAGES.some((stage) => !rules.some((r) => r.stage === stage))

/** Adds them by email and paused, for the stages with no rule. Answers what was added, maybe none. */
export const addSuggestedRules = (projectId: string): Promise<ReminderRule[]> =>
  authedFetch<ReminderRule[]>(`/projects/${projectId}/payment-reminders/rules/suggested`, {
    method: 'POST',
  })

export const setRuleActive = (
  projectId: string,
  ruleId: string,
  active: boolean,
): Promise<ReminderRule> =>
  authedFetch<ReminderRule>(`/projects/${projectId}/payment-reminders/rules/${ruleId}`, {
    method: 'PATCH',
    body: { is_active: active },
  })
