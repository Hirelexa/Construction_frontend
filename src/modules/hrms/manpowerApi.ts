import { authedFetch } from '@shared/auth/authedFetch'
import { fetchEveryPage } from '@shared/api/pagination'
import type { PageResponse } from './hrmsApi'

/**
 * Manpower plans and coverage (HR-WFM-001), manpower requisitions (SITE-006) and worker transfers
 * (SITE-007). The server scopes every list to the caller's sites and decides who may act.
 */

export type ManpowerPlan = {
  id: string
  project_id: string
  project_name: string
  work_site_id: string | null
  work_site_name: string | null
  activity_id: string | null
  activity_name: string | null
  trade_id: string
  trade_name: string
  skill_level: string | null
  required_count: number
  start_date: string
  end_date: string | null
  shift_id: string | null
  shift_name: string | null
  estimated_daily_cost: string | null
  status: 'active' | 'closed'
  created_at: string
}
export type CoverageLine = ManpowerPlan & { deployed: number; present: number; shortage: number }
/** Per-trade totals over every plan line in view; the server counts each worker once. */
export type TradeCoverage = {
  trade_id: string
  trade_name: string
  planned: number
  deployed: number
  present: number
  shortage: number
}
export type Coverage = {
  on: string
  required: number
  deployed: number
  present: number
  shortage: number
  trades: TradeCoverage[]
  items: CoverageLine[]
  total: number
}
export type PlanInput = {
  project_id: string
  work_site_id?: string | null
  activity_id?: string | null
  trade_id: string
  skill_level?: string | null
  required_count: number
  start_date: string
  end_date?: string | null
  shift_id?: string | null
  estimated_daily_cost?: string | null
}

export type RequisitionStatus = 'pending' | 'approved' | 'rejected' | 'fulfilled' | 'cancelled'
export type Priority = 'low' | 'medium' | 'high' | 'urgent'
export type FulfillmentMode = 'employee' | 'contractor' | 'undecided'
export type Requisition = {
  id: string
  project_id: string
  project_name: string
  work_site_id: string
  work_site_name: string
  activity_id: string | null
  activity_name: string | null
  trade_id: string
  trade_name: string
  skill_level: string | null
  required_count: number
  needed_from: string
  duration_days: number
  priority: Priority
  fulfillment_mode: FulfillmentMode
  justification: string
  status: RequisitionStatus
  requested_by_account: string
  decided_at: string | null
  decision_note: string | null
  fulfilled_at: string | null
  created_at: string
  /** HR, or the requester while the request is still open. */
  can_cancel: boolean
}
export type RequisitionInput = {
  project_id: string
  work_site_id: string
  activity_id?: string | null
  trade_id: string
  skill_level?: string | null
  required_count: number
  needed_from: string
  duration_days: number
  priority: Priority
  fulfillment_mode: FulfillmentMode
  justification: string
}

export type TransferStatus = 'requested' | 'approved' | 'rejected' | 'cancelled'
export type Transfer = {
  id: string
  worker_id: string
  worker_code: string
  worker_name: string
  from_allocation_id: string
  to_allocation_id: string | null
  from_project_name: string
  to_project_name: string
  from_site_name: string
  to_site_name: string
  from_work_order_no: string
  to_work_order_id: string
  to_work_order_no: string
  effective_date: string
  reason: string
  status: TransferStatus
  requested_by_account: string
  decided_at: string | null
  decision_note: string | null
  created_at: string
  /** HR, or the requester while the transfer is still requested. */
  can_cancel: boolean
}
export type DeployedWorker = {
  allocation_id: string
  worker_id: string
  worker_code: string
  worker_name: string
  trade_name: string
  project_id: string
  project_name: string
  work_site_id: string
  work_site_name: string
  work_order_id: string
  work_order_no: string
  start_date: string
  end_date: string | null
  transfer_open: boolean
}
export type TransferTarget = {
  work_order_id: string
  work_order_no: string
  project_id: string
  project_name: string
  start_date: string
  end_date: string | null
  sites: { id: string; name: string }[]
}
export type TransferInput = {
  from_allocation_id: string
  to_work_order_id: string
  to_site_id: string
  effective_date: string
  reason: string
}

function qs(params: Record<string, string | number | undefined>): string {
  const q = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') q.set(key, String(value))
  }
  const text = q.toString()
  return text ? `?${text}` : ''
}

const PLANS = '/hrms/manpower-plans'
const REQS = '/hrms/manpower-requisitions'
const TRANSFERS = '/hrms/workforce/transfers'

export type PlanOptions = {
  sites: { id: string; name: string }[]
  activities: { id: string; code: string; name: string }[]
  shifts: { id: string; name: string }[]
}
export const listPlanProjects = () =>
  authedFetch<{ id: string; name: string }[]>(`${PLANS}/projects`)
export const loadPlanOptions = (projectId: string) =>
  authedFetch<PlanOptions>(`${PLANS}/options${qs({ project_id: projectId })}`)
export const loadCoverage = (params: { projectId?: string; on?: string } = {}) =>
  fetchEveryPage<Coverage>(
    `${PLANS}/coverage${qs({ project_id: params.projectId, on: params.on })}`,
  )
export const listPlans = (status?: 'active' | 'closed', projectId?: string) =>
  fetchEveryPage<PageResponse<ManpowerPlan>>(
    `${PLANS}${qs({ plan_status: status, project_id: projectId })}`,
  )
export const createPlan = (body: PlanInput) =>
  authedFetch<ManpowerPlan>(PLANS, { method: 'POST', body })
export const updatePlan = (
  id: string,
  body: Partial<Omit<PlanInput, 'project_id' | 'trade_id'>> & { status?: 'active' | 'closed' },
) => authedFetch<ManpowerPlan>(`${PLANS}/${id}`, { method: 'PATCH', body })

export const listRequisitions = (status?: RequisitionStatus) =>
  fetchEveryPage<PageResponse<Requisition>>(`${REQS}${qs({ requisition_status: status })}`)
export const createRequisition = (body: RequisitionInput) =>
  authedFetch<Requisition>(REQS, { method: 'POST', body })
export const decideRequisition = (
  id: string,
  decision: 'approve' | 'reject' | 'fulfil' | 'cancel',
  note?: string | null,
) =>
  authedFetch<Requisition>(`${REQS}/${id}/decision`, {
    method: 'POST',
    body: { decision, note: note || null },
  })

export const listTransfers = (status?: TransferStatus) =>
  fetchEveryPage<PageResponse<Transfer>>(`${TRANSFERS}${qs({ transfer_status: status })}`)
export const listDeployedWorkers = () =>
  fetchEveryPage<PageResponse<DeployedWorker>>(`${TRANSFERS}/deployed${qs({})}`)
export const loadTransferTargets = (allocationId: string) =>
  authedFetch<TransferTarget[]>(`${TRANSFERS}/targets${qs({ allocation_id: allocationId })}`)
export const requestTransfer = (body: TransferInput) =>
  authedFetch<Transfer>(TRANSFERS, { method: 'POST', body })
export const decideTransfer = (
  id: string,
  decision: 'approve' | 'reject' | 'cancel',
  note?: string | null,
) =>
  authedFetch<Transfer>(`${TRANSFERS}/${id}/decision`, {
    method: 'POST',
    body: { decision, note: note || null },
  })

export const PRIORITY_LABEL: Record<Priority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
}
export const MODE_LABEL: Record<FulfillmentMode, string> = {
  employee: 'Employees',
  contractor: 'Contractor labour',
  undecided: 'Undecided',
}
