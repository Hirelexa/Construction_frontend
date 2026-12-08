import { authedFetch } from '@shared/auth/authedFetch'

export type PageResponse<T> = {
  items: T[]
  total: number
  limit: number
  offset: number
}

export type HrmsSummary = {
  contractors: number
  active_deployments: number
  muster_headcount_today: number
  active_permits: number
  toolbox_talks: number
  open_incidents: number
  scheduled_rosters: number
  pending_leave_requests: number
  pending_timesheets: number
  pay_runs: number
  open_appraisals: number
}

export type ContractorStatus = 'active' | 'inactive'
export type Contractor = {
  id: string
  name: string
  trade: string
  contact_person: string | null
  phone: string | null
  registration_no: string | null
  status: ContractorStatus
  created_at: string
}

export type ContractorCreateInput = {
  name: string
  trade: string
  contact_person?: string | null
  phone?: string | null
  registration_no?: string | null
  status?: ContractorStatus
}

export type DeploymentStatus = 'active' | 'completed'
export type Deployment = {
  id: string
  project_id: string
  contractor_id: string
  trade: string
  daily_wage_rate: string
  overtime_hourly_rate: string
  start_date: string
  end_date: string | null
  status: DeploymentStatus
  created_at: string
}

export type DeploymentCreateInput = {
  project_id: string
  contractor_id: string
  trade: string
  daily_wage_rate: string
  overtime_hourly_rate?: string
  start_date: string
  end_date?: string | null
}

export type MusterRoll = {
  id: string
  project_id: string
  deployment_id: string
  work_date: string
  headcount: number
  overtime_hours: string
  total_wage: string
  notes: string | null
  created_at: string
}

export type MusterRollCreateInput = {
  deployment_id: string
  work_date: string
  headcount: number
  overtime_hours?: string
  notes?: string | null
}

export type PermitType =
  'hot_work' | 'height' | 'excavation' | 'electrical' | 'confined_space' | 'general'
export type PermitStatus = 'draft' | 'active' | 'closed' | 'revoked'

export type SafetyPermit = {
  id: string
  project_id: string
  title: string
  permit_type: PermitType
  location: string
  valid_from: string
  valid_to: string
  status: PermitStatus
  issuer_name: string | null
  remarks: string | null
  created_at: string
}

export type PermitCreateInput = {
  project_id: string
  title: string
  permit_type: PermitType
  location: string
  valid_from: string
  valid_to: string
  status: 'draft' | 'active'
  issuer_name?: string | null
  remarks?: string | null
}

export type ToolboxTalk = {
  id: string
  project_id: string
  talk_date: string
  topic: string
  conductor_name: string
  attendee_count: number
  summary: string | null
  created_at: string
}

export type ToolboxTalkCreateInput = {
  project_id: string
  talk_date: string
  topic: string
  conductor_name: string
  attendee_count: number
  summary?: string | null
}

export type IncidentType = 'inspection' | 'incident' | 'near_miss'
export type IncidentSeverity = 'low' | 'medium' | 'high' | 'critical'
export type IncidentStatus = 'open' | 'investigating' | 'resolved'

export type SafetyIncident = {
  id: string
  project_id: string
  record_type: IncidentType
  title: string
  severity: IncidentSeverity
  location: string
  reported_date: string
  status: IncidentStatus
  corrective_action: string | null
  resolved_at: string | null
  created_at: string
}

export type SafetyIncidentCreateInput = {
  project_id: string
  record_type: IncidentType
  title: string
  severity: IncidentSeverity
  location: string
  reported_date: string
  corrective_action?: string | null
}

function queryString(params: Record<string, string | number | undefined>): string {
  const qs = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') qs.set(key, String(value))
  }
  const text = qs.toString()
  return text ? `?${text}` : ''
}

export const getHrmsSummary = (projectId?: string) =>
  authedFetch<HrmsSummary>(`/hrms/summary${queryString({ project_id: projectId })}`)

export const listContractors = (status?: ContractorStatus) =>
  authedFetch<PageResponse<Contractor>>(
    `/hrms/labour/contractors${queryString({ limit: 100, status })}`,
  )

export const createContractor = (body: ContractorCreateInput) =>
  authedFetch<Contractor>('/hrms/labour/contractors', { method: 'POST', body })

export const updateContractor = (id: string, body: { status?: ContractorStatus }) =>
  authedFetch<Contractor>(`/hrms/labour/contractors/${id}`, { method: 'PATCH', body })

export const listDeployments = (projectId?: string, status?: DeploymentStatus) =>
  authedFetch<PageResponse<Deployment>>(
    `/hrms/labour/deployments${queryString({ limit: 100, project_id: projectId, status })}`,
  )

export const createDeployment = (body: DeploymentCreateInput) =>
  authedFetch<Deployment>('/hrms/labour/deployments', { method: 'POST', body })

export const updateDeployment = (
  id: string,
  body: { status?: DeploymentStatus; end_date?: string | null },
) => authedFetch<Deployment>(`/hrms/labour/deployments/${id}`, { method: 'PATCH', body })

export const listMusterRolls = (projectId?: string, workDate?: string) =>
  authedFetch<PageResponse<MusterRoll>>(
    `/hrms/labour/muster-rolls${queryString({
      limit: 100,
      project_id: projectId,
      work_date: workDate,
    })}`,
  )

export const createMusterRoll = (body: MusterRollCreateInput) =>
  authedFetch<MusterRoll>('/hrms/labour/muster-rolls', { method: 'POST', body })

export const listPermits = (projectId?: string, status?: PermitStatus) =>
  authedFetch<PageResponse<SafetyPermit>>(
    `/hrms/safety/permits${queryString({ limit: 100, project_id: projectId, status })}`,
  )

export const createPermit = (body: PermitCreateInput) =>
  authedFetch<SafetyPermit>('/hrms/safety/permits', { method: 'POST', body })

export const updatePermit = (
  id: string,
  body: { status?: PermitStatus; remarks?: string | null },
) => authedFetch<SafetyPermit>(`/hrms/safety/permits/${id}`, { method: 'PATCH', body })

export const listToolboxTalks = (projectId?: string) =>
  authedFetch<PageResponse<ToolboxTalk>>(
    `/hrms/safety/toolbox-talks${queryString({ limit: 100, project_id: projectId })}`,
  )

export const createToolboxTalk = (body: ToolboxTalkCreateInput) =>
  authedFetch<ToolboxTalk>('/hrms/safety/toolbox-talks', { method: 'POST', body })

export const listIncidents = (projectId?: string, status?: IncidentStatus) =>
  authedFetch<PageResponse<SafetyIncident>>(
    `/hrms/safety/incidents${queryString({ limit: 100, project_id: projectId, status })}`,
  )

export const createIncident = (body: SafetyIncidentCreateInput) =>
  authedFetch<SafetyIncident>('/hrms/safety/incidents', { method: 'POST', body })

export const updateIncident = (
  id: string,
  body: { status?: IncidentStatus; corrective_action?: string | null },
) => authedFetch<SafetyIncident>(`/hrms/safety/incidents/${id}`, { method: 'PATCH', body })

export type SimpleStatus = 'active' | 'inactive'
export type RosterStatus = 'scheduled' | 'active' | 'completed' | 'cancelled'
export type LeaveStatus = 'pending' | 'approved' | 'rejected' | 'cancelled'
export type TimesheetStatus = 'draft' | 'submitted' | 'approved' | 'rejected'
export type PayRunStatus = 'draft' | 'approved' | 'paid'
export type AppraisalStatus = 'self_review' | 'manager_review' | 'completed'

export type Shift = {
  id: string
  name: string
  start_time: string
  end_time: string
  break_minutes: number
  overtime_threshold_hours: string
  is_night_shift: boolean
  status: SimpleStatus
  created_at: string
}

export type ShiftCreateInput = {
  name: string
  start_time: string
  end_time: string
  break_minutes?: number
  overtime_threshold_hours?: string
  is_night_shift?: boolean
}

export type Roster = {
  id: string
  project_id: string
  shift_id: string
  employee_code: string
  employee_name: string
  employee_id: string | null
  user_id: string | null
  role_title: string | null
  supervisor_name: string | null
  allocation_pct: number
  start_date: string
  end_date: string
  notes: string | null
  status: RosterStatus
  created_at: string
}

export type RosterCreateInput = {
  project_id: string
  shift_id: string
  employee_code: string
  employee_name: string
  role_title?: string | null
  supervisor_name?: string | null
  allocation_pct?: number
  start_date: string
  end_date: string
  notes?: string | null
}

export type LeavePolicy = {
  id: string
  name: string
  code: string
  annual_quota_days: string
  is_paid: boolean
  status: SimpleStatus
  created_at: string
}

export type LeavePolicyCreateInput = {
  name: string
  code: string
  annual_quota_days: string
  is_paid?: boolean
}

export type LeaveRequest = {
  id: string
  policy_id: string
  employee_code: string
  employee_name: string
  start_date: string
  end_date: string
  days_count: string
  reason: string | null
  status: LeaveStatus
  review_note: string | null
  reviewed_at: string | null
  created_at: string
}

type LeaveRequestDatesInput = {
  policy_id: string
  start_date: string
  end_date: string
  days_count?: string
  reason?: string | null
}

export type LeaveRequestCreateInput = LeaveRequestDatesInput & {
  employee_code: string
  employee_name: string
}

export type MyLeaveRequestCreateInput = LeaveRequestDatesInput

export type MyLeaveRequestInput = Omit<LeaveRequestCreateInput, 'employee_code' | 'employee_name'>

export type Timesheet = {
  id: string
  project_id: string
  employee_code: string
  employee_name: string
  work_date: string
  task_category: string
  regular_hours: string
  overtime_hours: string
  notes: string | null
  status: TimesheetStatus
  approved_at: string | null
  created_at: string
}

export type TimesheetCreateInput = {
  project_id: string
  employee_code: string
  employee_name: string
  work_date: string
  task_category: string
  regular_hours: string
  overtime_hours?: string
  notes?: string | null
  submit?: boolean
}

export type SalaryStructure = {
  id: string
  employee_code: string
  employee_name: string
  basic_pay: string
  allowances: string
  deductions: string
  overtime_hourly_rate: string
  effective_from: string
  status: SimpleStatus
  created_at: string
}

export type SalaryStructureCreateInput = {
  employee_code: string
  employee_name: string
  basic_pay: string
  allowances?: string
  deductions?: string
  overtime_hourly_rate?: string
  effective_from: string
}

export type PayRun = {
  id: string
  pay_month: string
  status: PayRunStatus
  employee_count: number
  total_gross: string
  total_deductions: string
  total_net: string
  approved_at: string | null
  paid_at: string | null
  created_at: string
}

export type Payslip = {
  id: string
  pay_run_id: string
  employee_code: string
  employee_name: string
  basic_pay: string
  allowances: string
  overtime_hours: string
  overtime_pay: string
  gross_pay: string
  unpaid_leave_days: string
  lop_deduction: string
  other_deductions: string
  net_pay: string
}

export type Appraisal = {
  id: string
  project_id: string | null
  cycle_name: string
  employee_code: string
  employee_name: string
  reviewer_name: string
  goals_summary: string | null
  self_rating: number | null
  manager_rating: number | null
  remarks: string | null
  status: AppraisalStatus
  created_at: string
}

export type AppraisalCreateInput = {
  project_id?: string | null
  cycle_name: string
  employee_code: string
  employee_name: string
  reviewer_name: string
  goals_summary?: string | null
  self_rating?: number | null
}

export const listShifts = (status?: SimpleStatus) =>
  authedFetch<PageResponse<Shift>>(`/hrms/shifts${queryString({ limit: 100, status })}`)

export const createShift = (body: ShiftCreateInput) =>
  authedFetch<Shift>('/hrms/shifts', { method: 'POST', body })

export const updateShift = (id: string, body: { status?: SimpleStatus; break_minutes?: number }) =>
  authedFetch<Shift>(`/hrms/shifts/${id}`, { method: 'PATCH', body })

export const listRosters = (projectId?: string, status?: RosterStatus) =>
  authedFetch<PageResponse<Roster>>(
    `/hrms/rosters${queryString({ limit: 100, project_id: projectId, status })}`,
  )

export const createRoster = (body: RosterCreateInput) =>
  authedFetch<Roster>('/hrms/rosters', { method: 'POST', body })

export const updateRoster = (id: string, body: { status: RosterStatus }) =>
  authedFetch<Roster>(`/hrms/rosters/${id}`, { method: 'PATCH', body })

export const listLeavePolicies = () =>
  authedFetch<PageResponse<LeavePolicy>>('/hrms/leave/policies?limit=100')

export const createLeavePolicy = (body: LeavePolicyCreateInput) =>
  authedFetch<LeavePolicy>('/hrms/leave/policies', { method: 'POST', body })

export const listLeaveRequests = (status?: LeaveStatus) =>
  authedFetch<PageResponse<LeaveRequest>>(
    `/hrms/leave/requests${queryString({ limit: 100, status })}`,
  )

export const createLeaveRequest = (body: LeaveRequestCreateInput) =>
  authedFetch<LeaveRequest>('/hrms/leave/requests', { method: 'POST', body })

/** The signed-in person's own leave requests (none when they are not linked to an employee). */
export const listMyLeaveRequests = (status?: LeaveStatus) =>
  authedFetch<PageResponse<LeaveRequest>>(
    `/hrms/leave/my-requests${queryString({ limit: 100, status })}`,
  )

/** Ask for leave for oneself: the server knows who the employee is. */
export const createMyLeaveRequest = (body: MyLeaveRequestInput) =>
  authedFetch<LeaveRequest>('/hrms/leave/my-requests', { method: 'POST', body })

export const reviewLeaveRequest = (
  id: string,
  body: { status: 'approved' | 'rejected' | 'cancelled'; review_note?: string | null },
) => authedFetch<LeaveRequest>(`/hrms/leave/requests/${id}`, { method: 'PATCH', body })

export const listTimesheets = (projectId?: string, status?: TimesheetStatus) =>
  authedFetch<PageResponse<Timesheet>>(
    `/hrms/timesheets${queryString({ limit: 100, project_id: projectId, status })}`,
  )

export const createTimesheet = (body: TimesheetCreateInput) =>
  authedFetch<Timesheet>('/hrms/timesheets', { method: 'POST', body })

export const updateTimesheetStatus = (
  id: string,
  body: { status: 'submitted' | 'approved' | 'rejected' },
) => authedFetch<Timesheet>(`/hrms/timesheets/${id}`, { method: 'PATCH', body })

export const listSalaryStructures = (status?: SimpleStatus) =>
  authedFetch<PageResponse<SalaryStructure>>(
    `/hrms/payroll/structures${queryString({ limit: 100, status })}`,
  )

export const upsertSalaryStructure = (body: SalaryStructureCreateInput) =>
  authedFetch<SalaryStructure>('/hrms/payroll/structures', { method: 'POST', body })

export const listPayRuns = () => authedFetch<PageResponse<PayRun>>('/hrms/payroll/runs?limit=100')

export const createPayRun = (payMonth: string) =>
  authedFetch<PayRun>('/hrms/payroll/runs', { method: 'POST', body: { pay_month: payMonth } })

export const listPayslips = (payRunId: string) =>
  authedFetch<PageResponse<Payslip>>(`/hrms/payroll/runs/${payRunId}/payslips?limit=100`)

export const updatePayRunStatus = (id: string, status: 'approved' | 'paid') =>
  authedFetch<PayRun>(`/hrms/payroll/runs/${id}`, { method: 'PATCH', body: { status } })

export const listAppraisals = (status?: AppraisalStatus) =>
  authedFetch<PageResponse<Appraisal>>(
    `/hrms/performance/appraisals${queryString({ limit: 100, status })}`,
  )

export const createAppraisal = (body: AppraisalCreateInput) =>
  authedFetch<Appraisal>('/hrms/performance/appraisals', { method: 'POST', body })

export const updateAppraisal = (
  id: string,
  body: {
    self_rating?: number | null
    manager_rating?: number | null
    remarks?: string | null
    status?: AppraisalStatus
  },
) => authedFetch<Appraisal>(`/hrms/performance/appraisals/${id}`, { method: 'PATCH', body })

export type BatchStatus = 'success' | 'partial' | 'failed'

export type BiometricSyncBatch = {
  id: string
  device_id: string
  batch_code: string
  received_count: number
  processed_count: number
  failed_count: number
  status: BatchStatus
  error_summary: string | null
  reconciled: boolean
  reconciled_at: string | null
  synced_at: string
}

export type BiometricSyncBatchCreateInput = {
  device_id: string
  batch_code: string
  received_count: number
  processed_count: number
  failed_count: number
  error_summary?: string | null
}

export type GhostSignal = {
  employee_code: string
  employee_name: string
  project_id: string | null
  signal_type: string
  severity: string
  detail: string
  advisory: boolean
}

export type GhostSignalsResponse = {
  items: GhostSignal[]
  advisory_note: string
}

export const listSyncBatches = (deviceId?: string) =>
  authedFetch<PageResponse<BiometricSyncBatch>>(
    `/hrms/biometric/batches${queryString({ limit: 50, device_id: deviceId })}`,
  )

export const createSyncBatch = (body: BiometricSyncBatchCreateInput) =>
  authedFetch<BiometricSyncBatch>('/hrms/biometric/batches', { method: 'POST', body })

export const reconcileSyncBatch = (batchId: string) =>
  authedFetch<BiometricSyncBatch>(`/hrms/biometric/batches/${batchId}/reconcile`, {
    method: 'PATCH',
  })

export const listGhostSignals = (projectId?: string) =>
  authedFetch<GhostSignalsResponse>(
    `/hrms/workforce/ghost-signals${queryString({ project_id: projectId })}`,
  )
