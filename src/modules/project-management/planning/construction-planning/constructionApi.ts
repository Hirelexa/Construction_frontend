/**
 * Construction Planning & WBS: the work packages, the baseline activities, the milestones, and the
 * schedule baselines that freeze them (`/projects/{id}/schedule-baselines`). Reading and saving are
 * for `roles:manage` only; the server enforces it and checks every rule again.
 */
import { authedFetch } from '@shared/auth/authedFetch'
import type { Option } from '@modules/admin/foundation/registers'
import type { Row } from '@modules/admin/foundation/foundationApi'

export const WBS_PATH = 'wbs-packages'
export const ACTIVITY_PATH = 'schedule-activities'
export const MILESTONE_PATH = 'schedule-milestones'
export const COST_CODE_PATH = 'cost-codes'

// --- The fixed choices (the values are the server's) ------------------------------------------

export const WBS_STATUS: readonly Option[] = [
  ['draft', 'Draft'],
  ['under_review', 'Under review'],
  ['approved', 'Approved'],
]
export const ACTIVITY_STATUS: readonly Option[] = [
  ['planned', 'Planned'],
  ['in_progress', 'In progress'],
  ['complete', 'Complete'],
  ['on_hold', 'On hold'],
]
export const MILESTONE_STATUS: readonly Option[] = [
  ['planned', 'Planned'],
  ['achieved', 'Achieved'],
  ['delayed', 'Delayed'],
  ['cancelled', 'Cancelled'],
]
export const DEPENDENCY_TYPES: readonly Option[] = [
  ['FS', 'Finish-to-start'],
  ['SS', 'Start-to-start'],
  ['FF', 'Finish-to-finish'],
  ['SF', 'Start-to-finish'],
]
export const BASELINE_STATUS: readonly Option[] = [
  ['draft', 'Draft'],
  ['awaiting_approval', 'Awaiting approval'],
  ['approved', 'Approved'],
  ['superseded', 'Superseded'],
]

// --- The records ------------------------------------------------------------------------------

export type Predecessor = {
  activity_id: string
  dependency_type: 'FS' | 'SS' | 'FF' | 'SF'
  lag_days: number
  /** Sent back by the server only. */
  code?: string
  name?: string
}

export type ScheduleBaseline = {
  id: string
  version: string
  status: 'draft' | 'awaiting_approval' | 'approved' | 'superseded'
  submitted_at: string | null
  approved_at: string | null
  approved_by: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

/** Newest first, as the server sends them. */
export const loadBaselines = (projectId: string): Promise<ScheduleBaseline[]> =>
  authedFetch<ScheduleBaseline[]>(`/projects/${projectId}/schedule-baselines`)

export const createBaseline = (
  projectId: string,
  version: string,
  notes: string | null = null,
): Promise<ScheduleBaseline> =>
  authedFetch<ScheduleBaseline>(`/projects/${projectId}/schedule-baselines`, {
    method: 'POST',
    body: { version, status: 'draft', notes },
  })

/** The server checks the dependencies (no cycle, all in this project) and freezes the schedule. */
export const submitBaseline = (projectId: string, id: string): Promise<ScheduleBaseline> =>
  authedFetch<ScheduleBaseline>(`/projects/${projectId}/schedule-baselines/${id}/submit`, {
    method: 'POST',
  })

export const approveBaseline = (projectId: string, id: string): Promise<ScheduleBaseline> =>
  authedFetch<ScheduleBaseline>(`/projects/${projectId}/schedule-baselines/${id}/approve`, {
    method: 'POST',
  })

/** The version a new baseline is offered: V1.0, then V2.0 and so on. */
export function nextVersion(baselines: readonly ScheduleBaseline[]): string {
  const majors = baselines
    .map((b) => /^V?(\d+)/i.exec(b.version)?.[1])
    .filter((n): n is string => n !== undefined)
    .map(Number)
  return `V${majors.length ? Math.max(...majors) + 1 : 1}.0`
}

// --- Labels -----------------------------------------------------------------------------------

export const text = (row: Row | undefined, key: string): string => {
  const value = row?.[key]
  return value === null || value === undefined ? '' : String(value)
}

/** `2.1` as `WBS-02.1`: the first level is read with two digits. */
export function wbsRef(code: string): string {
  if (!code) return '—'
  const [first, ...rest] = code.split('.')
  return `WBS-${[first.padStart(2, '0'), ...rest].join('.')}`
}

/** `2.1 • Excavation` */
export const wbsLabel = (row: Row): string => `${text(row, 'wbs_code')} • ${text(row, 'name')}`

export const costCodeLabel = (row: Row): string => `${text(row, 'code')} • ${text(row, 'name')}`

/** `ACT-001 • Excavation` */
export const activityLabel = (row: Row): string => `${text(row, 'code')} • ${text(row, 'name')}`

/** `MS-01`, from the milestone's number. */
export const milestoneRef = (row: Row): string => {
  const number = Number(row.number)
  return Number.isFinite(number) && row.number !== undefined && row.number !== null
    ? `MS-${String(number).padStart(2, '0')}`
    : text(row, 'code')
}

/**
 * The steps of the baseline activity sequence: the milestones in their order (`sort_order`, then
 * target date); the first one not yet achieved (and not cancelled) is the current step.
 */
export function sequenceOf(milestones: readonly Row[]): {
  steps: { row: Row; state: 'done' | 'current' | 'next' }[]
} {
  const ordered = [...milestones].sort(
    (a, b) =>
      Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0) ||
      text(a, 'target_date').localeCompare(text(b, 'target_date')) ||
      Number(a.number ?? 0) - Number(b.number ?? 0),
  )
  const current = ordered.findIndex((m) => !['achieved', 'cancelled'].includes(text(m, 'status')))
  return {
    steps: ordered.map((row, i) => ({
      row,
      state: i === current ? 'current' : text(row, 'status') === 'achieved' ? 'done' : 'next',
    })),
  }
}

/** Inclusive calendar days from start to finish, as the server counts the duration. */
export function daysBetween(start: string, finish: string): number | null {
  if (!start || !finish) return null
  const a = Date.parse(`${start}T00:00:00Z`)
  const b = Date.parse(`${finish}T00:00:00Z`)
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return null
  return Math.round((b - a) / 86_400_000) + 1
}
