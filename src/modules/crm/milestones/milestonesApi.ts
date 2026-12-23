/**
 * API client for Configurable Milestone Templates (S19), Tower & Unit 3-date tracking,
 * and Verification / Approval Queue (S20) wired to the CRM Domain Event Outbox (T4).
 */
import { authedFetch } from '@shared/auth/authedFetch'

const base = (projectId: string) => `/projects/${projectId}`

export type MilestoneTriggerType =
  'booking' | 'date' | 'tower_construction' | 'unit_construction' | 'registration_handover'

export type MilestoneApprovalStatus = 'pending' | 'submitted' | 'approved' | 'rejected'
export type MilestoneProgressStatus = 'yet_to_start' | 'in_progress' | 'completed'
export type UnitMilestoneStatus =
  'yet_to_start' | 'in_progress' | 'submitted' | 'approved' | 'rejected'

export const TRIGGER_OPTIONS: readonly { id: MilestoneTriggerType; label: string }[] = [
  { id: 'booking', label: 'Booking' },
  { id: 'date', label: 'Calendar Date' },
  { id: 'tower_construction', label: 'Tower Construction' },
  { id: 'unit_construction', label: 'Unit Construction' },
  { id: 'registration_handover', label: 'Registration & Handover' },
]

export const triggerLabel = (t: string): string =>
  TRIGGER_OPTIONS.find((o) => o.id === t)?.label ?? t

export type TemplateItemIn = {
  code: string
  name: string
  trigger_type: MilestoneTriggerType
  default_percent: string
  due_in_days: number
  requires_evidence: boolean
  slab_number: number | null
}

export type TemplateItemOut = TemplateItemIn & {
  id: string
  seq: number
}

export type MilestoneTemplate = {
  id: string
  project_id: string
  name: string
  description: string
  total_slabs: number
  is_default: boolean
  items: TemplateItemOut[]
  created_at: string
  updated_at: string
}

export type TowerMilestone = {
  id: string
  tower_id: string
  seq: number
  code: string | null
  name: string
  trigger_type: MilestoneTriggerType
  status: MilestoneProgressStatus
  completed_at: string | null
  baseline_date: string | null
  revised_forecast_date: string | null
  actual_approved_date: string | null
  approval_status: MilestoneApprovalStatus
  submitted_at: string | null
  verified_at: string | null
  rejection_reason: string | null
  evidence_doc_ids: string[]
  locked: boolean
  opens_after: string | null
}

export type TowerMilestoneReport = {
  progress: {
    total: number
    completed: number
    in_progress: number
    yet_to_start: number
    percent: number
    last_completed: string | null
    in_progress_name: string | null
    up_next: string | null
  }
  items: TowerMilestone[]
}

export type UnitMilestone = {
  id: string
  tower_id: string
  unit_id: string
  unit_number: string | null
  seq: number
  code: string
  name: string
  trigger_type: MilestoneTriggerType
  status: UnitMilestoneStatus
  baseline_date: string | null
  revised_forecast_date: string | null
  actual_approved_date: string | null
  submitted_at: string | null
  verified_at: string | null
  rejection_reason: string | null
  evidence_doc_ids: string[]
}

export type ApprovalQueueItem = {
  id: string
  scope: 'tower' | 'unit'
  tower_id: string
  tower_name: string
  unit_id: string | null
  unit_number: string | null
  code: string | null
  name: string
  trigger_type: string
  approval_status: MilestoneApprovalStatus
  baseline_date: string | null
  revised_forecast_date: string | null
  actual_approved_date: string | null
  submitted_at: string | null
  rejection_reason: string | null
  evidence_doc_ids: string[]
}

export type ApplyTemplateOut = {
  tower_id: string
  tower_milestones_created: number
  unit_milestones_created: number
  report: TowerMilestoneReport
}

export type TowerRef = { id: string; name: string; floors: number; sort_order: number }

export const loadTowers = (projectId: string) =>
  authedFetch<{ towers: TowerRef[] }>(`${base(projectId)}/structure`).then((r) => r.towers)

/** A tower's name as it is read in a sentence. */
export const towerTitle = (name: string): string =>
  /^(tower|block|wing)/i.test(name) ? name : `Tower ${name}`

export const listTemplates = (projectId: string) =>
  authedFetch<MilestoneTemplate[]>(`${base(projectId)}/milestone-templates`)

export const createTemplate = (
  projectId: string,
  body: {
    name: string
    description: string
    total_slabs: number
    is_default: boolean
    items: TemplateItemIn[]
  },
) =>
  authedFetch<MilestoneTemplate>(`${base(projectId)}/milestone-templates`, {
    method: 'POST',
    body,
  })

export const seedDefaultTemplate = (
  projectId: string,
  body: {
    name: string
    total_slabs: number
    slab_checkpoints?: number[]
    is_default: boolean
  },
) =>
  authedFetch<MilestoneTemplate>(`${base(projectId)}/milestone-templates/seed-default`, {
    method: 'POST',
    body,
  })

export const deleteTemplate = (projectId: string, templateId: string) =>
  authedFetch<void>(`${base(projectId)}/milestone-templates/${templateId}`, { method: 'DELETE' })

export const applyTemplate = (
  projectId: string,
  templateId: string,
  body: { tower_id: string; start_date?: string | null; replace_existing?: boolean },
) =>
  authedFetch<ApplyTemplateOut>(`${base(projectId)}/milestone-templates/${templateId}/apply`, {
    method: 'POST',
    body,
  })

/** Adds only the steps the tower lacks; repeating it adds nothing (its own call, not a flag of apply). */
export const addMissingMilestones = (
  projectId: string,
  templateId: string,
  body: { tower_id: string; start_date?: string | null },
) =>
  authedFetch<ApplyTemplateOut>(
    `${base(projectId)}/milestone-templates/${templateId}/add-missing`,
    {
      method: 'POST',
      body,
    },
  )

export const listTowerSchedule = (projectId: string, towerId: string) =>
  authedFetch<TowerMilestoneReport>(
    `${base(projectId)}/milestones?tower_id=${encodeURIComponent(towerId)}`,
  )

export const updateTowerDates = (
  projectId: string,
  milestoneId: string,
  body: { baseline_date?: string | null; revised_forecast_date?: string | null },
) =>
  authedFetch<TowerMilestoneReport>(`${base(projectId)}/milestones/${milestoneId}/dates`, {
    method: 'PATCH',
    body,
  })

export const submitTowerMilestone = (
  projectId: string,
  milestoneId: string,
  body: { evidence_doc_ids: string[]; notes?: string },
) =>
  authedFetch<TowerMilestoneReport>(`${base(projectId)}/milestones/${milestoneId}/submit`, {
    method: 'POST',
    body,
  })

export const approveTowerMilestone = (
  projectId: string,
  milestoneId: string,
  body: { actual_approved_date?: string | null; notes?: string },
) =>
  authedFetch<TowerMilestoneReport>(`${base(projectId)}/milestones/${milestoneId}/approve`, {
    method: 'POST',
    body,
  })

export const rejectTowerMilestone = (
  projectId: string,
  milestoneId: string,
  body: { reason: string },
) =>
  authedFetch<TowerMilestoneReport>(`${base(projectId)}/milestones/${milestoneId}/reject`, {
    method: 'POST',
    body,
  })

export const listUnitMilestones = (projectId: string, towerId?: string) =>
  authedFetch<UnitMilestone[]>(
    `${base(projectId)}/unit-milestones${towerId ? `?tower_id=${encodeURIComponent(towerId)}` : ''}`,
  )

export const updateUnitDates = (
  projectId: string,
  unitMilestoneId: string,
  body: { baseline_date?: string | null; revised_forecast_date?: string | null },
) =>
  authedFetch<UnitMilestone>(`${base(projectId)}/unit-milestones/${unitMilestoneId}/dates`, {
    method: 'PATCH',
    body,
  })

export const submitUnitMilestone = (
  projectId: string,
  unitMilestoneId: string,
  body: { evidence_doc_ids: string[]; notes?: string },
) =>
  authedFetch<UnitMilestone>(`${base(projectId)}/unit-milestones/${unitMilestoneId}/submit`, {
    method: 'POST',
    body,
  })

export const approveUnitMilestone = (
  projectId: string,
  unitMilestoneId: string,
  body: { actual_approved_date?: string | null; notes?: string },
) =>
  authedFetch<UnitMilestone>(`${base(projectId)}/unit-milestones/${unitMilestoneId}/approve`, {
    method: 'POST',
    body,
  })

export const rejectUnitMilestone = (
  projectId: string,
  unitMilestoneId: string,
  body: { reason: string },
) =>
  authedFetch<UnitMilestone>(`${base(projectId)}/unit-milestones/${unitMilestoneId}/reject`, {
    method: 'POST',
    body,
  })

export const listApprovalsQueue = (projectId: string, statusFilter = 'submitted') =>
  authedFetch<ApprovalQueueItem[]>(
    `${base(projectId)}/milestones/approvals?approval_status=${encodeURIComponent(statusFilter)}`,
  )
