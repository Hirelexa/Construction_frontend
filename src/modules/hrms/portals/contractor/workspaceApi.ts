import { authedFetch } from '@shared/auth/authedFetch'
import { fetchEveryPage } from '@shared/api/pagination'

/** The contractor's own workspace. The server limits every call to the firms the login is linked to. */

const C = '/hrms/contractor'
const HR = '/hrms/workforce'

export type Page<T> = { items: T[]; total: number; limit: number; offset: number }

export type WorkspaceSummary = {
  contractors: number
  active_workers: number
  pending_workers: number
  deployed_workers: number
  active_work_orders: number
  documents_to_renew: number
  musters_in_review: number
  billable_musters: number
  billable_amount: string
  open_invoices: number
  outstanding_amount: string
  open_replacements: number
  open_disputes: number
}

export type WorkOrderView = {
  id: string
  work_order_no: string
  contractor_id: string
  project_id: string
  project_name: string
  package: string | null
  scope: string | null
  authorised_manpower: number
  allocated: number
  start_date: string
  end_date: string | null
  status: string
}

export type DeploymentView = {
  allocation_id: string
  worker_id: string
  worker_code: string
  worker_name: string
  trade_name: string | null
  contractor_id: string
  work_order_id: string
  work_order_no: string
  project_id: string
  project_name: string
  work_site_id: string | null
  work_site_name: string | null
  start_date: string
  end_date: string | null
  status: string
  replacement_open: boolean
}

export type SafetyTalkView = {
  id: string
  project_id: string
  project_name: string
  talk_date: string
  topic: string
  conductor_name: string
  attendee_count: number
  summary: string | null
}

export type ContactPerson = { name: string; email: string | null; role: string }
export type ContactsRead = {
  projects: { project_id: string; project_name: string; site_managers: ContactPerson[] }[]
  hr: ContactPerson[]
}

export type MusterLineView = {
  id: string
  attendance_id: string
  worker_id: string
  worker_code: string
  worker_name: string
  trade_name: string | null
  status: string
  payable_days: string
  regular_hours: string
  overtime_hours: string
  total_amount: string | null
}

export type ContractorMuster = {
  id: string
  work_order_id: string | null
  work_order_no: string | null
  project_name: string | null
  work_date: string
  status: 'submitted' | 'hr_verified' | 'locked' | 'returned'
  worker_count: number
  present_count: number
  absent_count: number
  half_day_count: number
  regular_hours: string
  total_overtime_hours: string
  total_wage: string | null
  return_reason: string | null
  invoice_id: string | null
  lines: MusterLineView[] | null
}

export type BillableMuster = {
  id: string
  work_order_id: string
  work_order_no: string
  project_name: string
  work_date: string
  worker_count: number
  total_wage: string
}

export type WageLineView = {
  id: string
  worker_code: string | null
  worker_name: string | null
  approved_days: string
  approved_hours: string
  overtime_hours: string
  gross_wages: string
  overtime_amount: string
  lawful_deductions: string
  net_wages: string
}

export type ContractorWageRegister = {
  id: string
  project_name: string | null
  period_start: string
  period_end: string
  status: string
  worker_count: number
  gross_wages: string
  overtime_amount: string
  lawful_deductions: string
  net_wages: string
  lines: WageLineView[] | null
}

export type ReplacementReason =
  'absconded' | 'unfit' | 'performance' | 'resigned' | 'medical' | 'other'
export type ReplacementStatus = 'requested' | 'approved' | 'rejected' | 'cancelled'

export type Replacement = {
  id: string
  contractor_name: string
  project_name: string
  work_order_no: string
  allocation_id: string
  worker_id: string
  worker_code: string
  worker_name: string
  substitute_worker_id: string | null
  substitute_worker_code: string | null
  substitute_worker_name: string | null
  reason_code: ReplacementReason
  reason: string
  needed_from: string
  status: ReplacementStatus
  created_at: string
  decided_at: string | null
  decision_note: string | null
}

export const REPLACEMENT_REASONS: { value: ReplacementReason; label: string }[] = [
  { value: 'absconded', label: 'Left without notice' },
  { value: 'unfit', label: 'Not fit for the work' },
  { value: 'performance', label: 'Poor performance' },
  { value: 'resigned', label: 'Resigned' },
  { value: 'medical', label: 'Medical reason' },
  { value: 'other', label: 'Other' },
]

export const reasonLabel = (code: string): string =>
  REPLACEMENT_REASONS.find((r) => r.value === code)?.label ?? code

export const loadWorkspaceSummary = () => authedFetch<WorkspaceSummary>(`${C}/summary`)
export const loadWorkOrders = () => authedFetch<WorkOrderView[]>(`${C}/work-orders`)
export const loadDeployments = (current = true) =>
  authedFetch<DeploymentView[]>(`${C}/deployments?current=${current}`)
export const loadSafetyTalks = () => authedFetch<Page<SafetyTalkView>>(`${C}/safety-talks?limit=50`)
export const loadContacts = () => authedFetch<ContactsRead>(`${C}/contacts`)
export const loadMusters = () => fetchEveryPage<Page<ContractorMuster>>(`${C}/musters`)
export const loadMuster = (id: string) => authedFetch<ContractorMuster>(`${C}/musters/${id}`)
export const loadBillableMusters = () => authedFetch<BillableMuster[]>(`${C}/billable-musters`)
export const loadWageRegisters = () =>
  fetchEveryPage<Page<ContractorWageRegister>>(`${C}/wage-registers`)
export const loadWageRegister = (id: string) =>
  authedFetch<ContractorWageRegister>(`${C}/wage-registers/${id}`)

export const loadMyReplacements = () => fetchEveryPage<Page<Replacement>>(`${C}/replacements`)
export const requestReplacement = (body: {
  allocation_id: string
  reason_code: ReplacementReason
  reason: string
  substitute_worker_id?: string | null
  needed_from?: string | null
}) => authedFetch<Replacement>(`${C}/replacements`, { method: 'POST', body })
export const cancelReplacement = (id: string) =>
  authedFetch<Replacement>(`${C}/replacements/${id}/cancel`, { method: 'POST', body: {} })

/** HR's queue: the same requests, with the decision. */
export const loadReplacementQueue = (status?: ReplacementStatus) =>
  fetchEveryPage<Page<Replacement>>(
    `${HR}/replacements${status ? `?replacement_status=${status}` : ''}`,
  )
export const decideReplacement = (id: string, body: { approve: boolean; note?: string | null }) =>
  authedFetch<Replacement>(`${HR}/replacements/${id}/decision`, { method: 'POST', body })
