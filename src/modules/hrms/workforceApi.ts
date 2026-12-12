import { authedFetch } from '@shared/auth/authedFetch'
import type { PageResponse } from './hrmsApi'

/** Contract workforce, daily attendance and muster rolls. The server decides what each role may do. */

export type WorkerStatus =
  'pending_verification' | 'active' | 'inactive' | 'blocked' | 'demobilised'
export type Trade = {
  id: string
  code: string
  name: string
  skill_category?: string | null
  standard_unit?: string | null
  status: string
}
export type ContractorOption = {
  id: string
  name: string
  trade: string
  status: string
}
export type Worker = {
  id: string
  worker_code: string
  contractor_id: string
  full_name: string
  trade_id: string | null
  custom_trade_name?: string | null
  mobile: string | null
  skill_level: string | null
  id_type?: string | null
  id_last4?: string | null
  status: WorkerStatus
  verified_at: string | null
  created_at: string
  compliance_status?: 'missing' | 'pending' | 'expired' | 'compliant'
}
export type WorkerCreateInput = {
  contractor_id: string
  full_name: string
  trade_id: string | null
  custom_trade_name: string | null
  mobile?: string | null
  skill_level?: string | null
  id_type?: string | null
  id_number?: string | null
}

export type WorkerDocument = {
  id: string
  worker_id: string
  document_type: string
  document_number: string | null
  issue_date: string | null
  expiry_date: string | null
  file_key: string | null
  verification_status: 'pending' | 'verified' | 'rejected'
  verified_at: string | null
  expired: boolean
}
export type InboxCounts = {
  workers_to_verify: number
  muster_rolls_to_verify: number
  overtime_to_verify: number
  documents_expiring: number
  invoices_to_verify: number
}

export type WorkOrderStatus = 'draft' | 'active' | 'closed'
export type WorkOrder = {
  id: string
  work_order_no: string
  contractor_id: string
  project_id: string
  package: string | null
  authorised_manpower: number
  start_date: string
  end_date: string | null
  max_overtime_hours_per_day: string
  status: WorkOrderStatus
  allocated: number
  balance?: number
}
export type WorkOrderCreateInput = {
  work_order_no: string
  contractor_id: string
  project_id: string
  package?: string | null
  authorised_manpower: number
  start_date: string
  end_date?: string | null
  max_overtime_hours_per_day: string
}
export type Rate = {
  id: string
  trade_id: string
  skill_level: string
  daily_rate: string
  overtime_rate: string
  effective_from: string
  effective_to: string | null
}
export type RateInput = {
  trade_id: string
  skill_level?: string
  daily_rate: string
  overtime_rate: string
  effective_from: string
  effective_to?: string | null
}
export type Allocation = {
  id: string
  worker_id: string
  work_order_id: string
  work_site_id: string | null
  default_activity_id: string | null
  default_location_id: string | null
  start_date: string
  end_date: string | null
  status: 'active' | 'ended'
}
export type AllocationInput = {
  worker_id: string
  work_order_id: string
  work_site_id?: string | null
  default_activity_id?: string | null
  default_location_id?: string | null
  start_date: string
  override_reason?: string
}

export type AttendanceStatus = 'present' | 'absent' | 'half_day'
export type AttendanceState = 'recorded' | 'submitted' | 'hr_verified' | 'locked'
export type SiteAttendance = {
  id: string
  attendance_code: string
  work_date: string
  worker_id: string
  work_order_id: string
  shift_id: string
  status: AttendanceStatus
  regular_hours: string
  overtime_hours: string
  payable_days: string
  total_wage: string | null
  state: AttendanceState
  muster_roll_id: string | null
}
export type AttendanceInput = {
  worker_id: string
  work_date: string
  shift_id: string
  status: AttendanceStatus
  overtime_hours?: string
  remarks?: string | null
}

export type MusterStatus = 'draft' | 'submitted' | 'hr_verified' | 'locked' | 'returned'
export type MusterLine = {
  id: string
  worker_code: string
  worker_name: string
  trade_name: string | null
  status: AttendanceStatus
  payable_days: string
  regular_hours: string
  overtime_hours: string
  total_amount: string | null
}
export type Muster = {
  id: string
  work_order_id: string | null
  shift_id: string | null
  work_date: string
  status: MusterStatus
  worker_count: number
  present_count: number
  absent_count: number
  half_day_count: number
  total_overtime_hours: string
  total_wage: string | null
  return_reason: string | null
  version: number
  lines: MusterLine[] | null
}

function qs(params: Record<string, string | number | undefined>): string {
  const q = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') q.set(key, String(value))
  }
  const text = q.toString()
  return text ? `?${text}` : ''
}

const WF = '/hrms/workforce'
const SITE = '/hrms/site'

export const listTrades = () =>
  authedFetch<PageResponse<Trade>>(`${WF}/trades${qs({ limit: 100 })}`)
export const listContractorOptions = () =>
  authedFetch<PageResponse<ContractorOption>>(`${WF}/contractors${qs({ limit: 100 })}`)
export const createTrade = (body: { code: string; name: string }) =>
  authedFetch<Trade>(`${WF}/trades`, { method: 'POST', body })
export const updateTrade = (
  id: string,
  body: { name?: string; skill_category?: string | null; status?: 'active' | 'archived' },
) => authedFetch<Trade>(`${WF}/trades/${id}`, { method: 'PATCH', body })

export const listWorkers = (params: { status?: WorkerStatus; q?: string } = {}) =>
  authedFetch<PageResponse<Worker>>(
    `${WF}/workers${qs({ limit: 100, worker_status: params.status, q: params.q })}`,
  )
export const createWorker = (body: WorkerCreateInput) =>
  authedFetch<Worker>(`${WF}/workers`, { method: 'POST', body })
export const verifyWorker = (id: string) =>
  authedFetch<Worker>(`${WF}/workers/${id}/verify`, { method: 'POST', body: {} })
export const rejectWorker = (id: string) =>
  authedFetch<Worker>(`${WF}/workers/${id}/reject`, { method: 'POST', body: {} })
export type WorkerAction = 'block' | 'deactivate' | 'reactivate' | 'demobilise'
export const workerAction = (id: string, action: WorkerAction, reason: string) =>
  authedFetch<Worker>(`${WF}/workers/${id}/${action}`, { method: 'POST', body: { reason } })
export const updateWorker = (
  id: string,
  body: Partial<
    Pick<Worker, 'full_name' | 'trade_id' | 'custom_trade_name' | 'mobile' | 'skill_level'>
  >,
) => authedFetch<Worker>(`${WF}/workers/${id}`, { method: 'PATCH', body })
export const listWorkerDocuments = (id: string) =>
  authedFetch<WorkerDocument[]>(`${WF}/workers/${id}/documents`)
export const addWorkerDocument = (
  id: string,
  body: {
    document_type: string
    document_number?: string | null
    issue_date?: string | null
    expiry_date?: string | null
  },
) => authedFetch<WorkerDocument>(`${WF}/workers/${id}/documents`, { method: 'POST', body })
export const decideWorkerDocument = (workerId: string, documentId: string, approve: boolean) =>
  authedFetch<WorkerDocument>(`${WF}/workers/${workerId}/documents/${documentId}/decision`, {
    method: 'POST',
    body: { approve },
  })
/** HR deletes a document it rejected (and its file). Verified and pending documents stay. */
export const deleteRejectedWorkerDocument = (workerId: string, documentId: string) =>
  authedFetch<void>(`${WF}/workers/${workerId}/documents/${documentId}`, { method: 'DELETE' })
export const uploadWorkerDocumentFile = (workerId: string, documentId: string, file: File) => {
  const form = new FormData()
  form.append('file', file)
  return authedFetch<WorkerDocument>(`${WF}/workers/${workerId}/documents/${documentId}/file`, {
    method: 'POST',
    body: form,
  })
}
/** Fetch the document's file with the user's login and hand it to the browser to save. */
export async function downloadWorkerDocumentFile(workerId: string, document: WorkerDocument) {
  const blob = await authedFetch<Blob>(`${WF}/workers/${workerId}/documents/${document.id}/file`, {
    responseAs: 'blob',
  })
  const url = URL.createObjectURL(blob)
  const link = window.document.createElement('a')
  link.href = url
  link.download = `${document.document_type}${blob.type === 'application/pdf' ? '.pdf' : blob.type === 'image/png' ? '.png' : '.jpg'}`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export const getInboxCounts = () => authedFetch<InboxCounts>(`${WF}/inbox-counts`)

export const listWorkOrders = (status?: WorkOrderStatus) =>
  authedFetch<PageResponse<WorkOrder>>(
    `${WF}/work-orders${qs({ limit: 100, order_status: status })}`,
  )
export const createWorkOrder = (body: WorkOrderCreateInput) =>
  authedFetch<WorkOrder>(`${WF}/work-orders`, { method: 'POST', body })
export const updateWorkOrder = (
  id: string,
  body: { authorised_manpower?: number; end_date?: string | null; package?: string | null },
) => authedFetch<WorkOrder>(`${WF}/work-orders/${id}`, { method: 'PATCH', body })
export const activateWorkOrder = (id: string) =>
  authedFetch<WorkOrder>(`${WF}/work-orders/${id}/activate`, { method: 'POST', body: {} })
export const closeWorkOrder = (id: string) =>
  authedFetch<WorkOrder>(`${WF}/work-orders/${id}/close`, { method: 'POST', body: {} })
export const listRates = (workOrderId: string) =>
  authedFetch<PageResponse<Rate>>(`${WF}/work-orders/${workOrderId}/rates${qs({ limit: 100 })}`)
export const updateRate = (
  workOrderId: string,
  rateId: string,
  body: { daily_rate?: string; overtime_rate?: string; effective_to?: string | null },
) =>
  authedFetch<Rate>(`${WF}/work-orders/${workOrderId}/rates/${rateId}`, {
    method: 'PATCH',
    body,
  })
export const addRate = (workOrderId: string, body: RateInput) =>
  authedFetch<Rate>(`${WF}/work-orders/${workOrderId}/rates`, { method: 'POST', body })

export const listAllocations = (workOrderId?: string) =>
  authedFetch<PageResponse<Allocation>>(
    `${WF}/allocations${qs({ limit: 100, work_order_id: workOrderId })}`,
  )
export const allocateWorker = (body: AllocationInput) =>
  authedFetch<Allocation>(`${WF}/allocations`, { method: 'POST', body })
export const updateAllocationDefaults = (
  id: string,
  body: { default_activity_id?: string | null; default_location_id?: string | null },
) => authedFetch<Allocation>(`${WF}/allocations/${id}`, { method: 'PATCH', body })
export const endAllocation = (id: string, endDate: string) =>
  authedFetch<Allocation>(`${WF}/allocations/${id}/end`, {
    method: 'POST',
    body: { end_date: endDate },
  })

export const listSiteAttendance = (params: { work_date?: string; work_order_id?: string } = {}) =>
  authedFetch<PageResponse<SiteAttendance>>(`${SITE}/attendance${qs({ limit: 100, ...params })}`)
export const recordSiteAttendance = (body: AttendanceInput) =>
  authedFetch<SiteAttendance>(`${SITE}/attendance`, { method: 'POST', body })

export const listMusters = (params: { muster_status?: MusterStatus; work_date?: string } = {}) =>
  authedFetch<PageResponse<Muster>>(`${SITE}/muster-rolls${qs({ limit: 100, ...params })}`)
export const getMuster = (id: string) => authedFetch<Muster>(`${SITE}/muster-rolls/${id}`)
export const generateMuster = (body: {
  work_order_id: string
  work_date: string
  shift_id: string
}) => authedFetch<Muster>(`${SITE}/muster-rolls/generate`, { method: 'POST', body })
export const musterAction = (id: string, action: 'submit' | 'verify' | 'lock') =>
  authedFetch<Muster>(`${SITE}/muster-rolls/${id}/${action}`, { method: 'POST', body: {} })
export const returnMuster = (id: string, reason: string) =>
  authedFetch<Muster>(`${SITE}/muster-rolls/${id}/return`, { method: 'POST', body: { reason } })
