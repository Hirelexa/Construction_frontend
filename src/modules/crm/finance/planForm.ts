import type { Plan } from './api'

/**
 * The payment plan editor's state and rules. A plan is the list of instalments a booking follows,
 * each a share of the price before GST that falls due on booking, at the agreement, at
 * registration, on a date or when a construction stage is reached. The server checks the same
 * rules; nothing here talks to it.
 */

export type Trigger = 'on_booking' | 'on_agreement' | 'on_registration' | 'on_date' | 'on_stage'

export const TRIGGERS: readonly { id: Trigger; label: string }[] = [
  { id: 'on_booking', label: 'On booking' },
  { id: 'on_agreement', label: 'At agreement (AOS)' },
  { id: 'on_registration', label: 'At registration' },
  { id: 'on_date', label: 'On a date' },
  { id: 'on_stage', label: 'Construction stage' },
]

export type Row = {
  name: string
  percent: string
  trigger: Trigger
  dueInDays: string
  /** A construction stage's estimated end date (yyyy-mm-dd), or empty. */
  expectedOn: string
}

export type PlanDraft = {
  name: string
  isDefault: boolean
  isActive: boolean
  /** The tower that follows the plan, or empty for a plan of the whole project. */
  towerId: string
  rows: Row[]
}

export const emptyRow = (): Row => ({
  name: '',
  percent: '',
  trigger: 'on_stage',
  dueInDays: '7',
  expectedOn: '',
})

export const newPlan = (): PlanDraft => ({
  name: '',
  isDefault: false,
  isActive: true,
  towerId: '',
  rows: [emptyRow()],
})

export const fromPlan = (p: Plan): PlanDraft => ({
  name: p.name,
  isDefault: p.isDefault,
  isActive: p.isActive,
  towerId: p.towerId ?? '',
  rows: p.milestones.map((m) => ({
    name: m.name,
    percent: String(m.percent),
    trigger: (TRIGGERS.some((t) => t.id === m.trigger) ? m.trigger : 'on_stage') as Trigger,
    dueInDays: String(m.dueInDays),
    expectedOn: m.expectedOn ?? '',
  })),
})

const PERCENT = /^\d{1,3}(\.\d{1,2})?$/

/** The total of the rows' percentages, in hundredths so 33.33 + 33.33 + 33.34 is exactly 100. */
export const totalPercent = (rows: Row[]): number =>
  rows.reduce(
    (sum, r) => sum + (PERCENT.test(r.percent.trim()) ? Math.round(Number(r.percent) * 100) : 0),
    0,
  ) / 100

/** The problems with a draft, or an empty list when it can be saved. */
export function planProblems(d: PlanDraft): string[] {
  const problems: string[] = []
  if (!d.name.trim()) problems.push('Name the plan.')
  if (d.rows.length === 0) problems.push('Add at least one instalment.')
  if (d.rows.length > 30) problems.push('A plan has at most 30 instalments.')
  d.rows.forEach((r, i) => {
    const n = i + 1
    if (!r.name.trim()) problems.push(`Name instalment ${n}.`)
    const p = Number(r.percent)
    if (!PERCENT.test(r.percent.trim()) || p <= 0 || p > 100) {
      problems.push(`Instalment ${n}: enter a percentage above 0 and up to 100.`)
    }
    const days = Number(r.dueInDays)
    if (!/^\d{1,3}$/.test(r.dueInDays.trim()) || days > 365) {
      problems.push(`Instalment ${n}: due within 0 to 365 days.`)
    }
  })
  const names = d.rows.map((r) => r.name.trim().toLowerCase()).filter(Boolean)
  if (new Set(names).size !== names.length) problems.push('Each instalment needs its own name.')
  const total = totalPercent(d.rows)
  if (total !== 100) problems.push(`The instalments add up to ${total}%, not 100%.`)
  return problems
}

/** The request body: the same for creating a plan and for replacing an existing plan's rows. */
export function planBody(d: PlanDraft): Record<string, unknown> {
  return {
    name: d.name.trim(),
    is_default: d.isDefault,
    tower_id: d.towerId || null,
    milestones: d.rows.map((r) => ({
      name: r.name.trim(),
      percent: Number(r.percent).toFixed(2),
      trigger: r.trigger,
      due_in_days: Number(r.dueInDays),
      expected_on: r.trigger === 'on_stage' && r.expectedOn ? r.expectedOn : null,
    })),
  }
}
