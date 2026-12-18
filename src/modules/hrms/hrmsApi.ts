import { authedFetch } from '@shared/auth/authedFetch'
import { downloadBlob } from '@shared/utils/download'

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
  employee_id?: string | null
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
  allow_half_day?: boolean
  allow_carry_forward?: boolean
  max_carry_forward_days?: string | null
  status: SimpleStatus
  created_at: string
}

export type LeavePolicyCreateInput = {
  name: string
  code: string
  annual_quota_days: string
  is_paid?: boolean
  allow_half_day?: boolean
  allow_carry_forward?: boolean
  max_carry_forward_days?: string | null
}

export type LeaveRequest = {
  id: string
  policy_id: string
  employee_code: string
  employee_name: string
  start_date: string
  end_date: string
  days_count: string
  is_half_day?: boolean
  half_day_session?: 'first_half' | 'second_half' | null
  handover_to?: string | null
  contact_during_leave?: string | null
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
  is_half_day?: boolean
  half_day_session?: 'first_half' | 'second_half' | null
  handover_to?: string | null
  contact_during_leave?: string | null
  reason?: string | null
}

export type LeaveRequestCreateInput = LeaveRequestDatesInput & {
  employee_id?: string
  employee_code: string
  employee_name: string
}

export type MyLeaveRequestCreateInput = LeaveRequestDatesInput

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
  activity_id?: string | null
  rejection_note?: string | null
  attendance_hours?: string | null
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
  activity_id?: string | null
  notes?: string | null
  submit?: boolean
}

export type SalaryStructure = {
  id: string
  employee_code: string
  employee_name: string
  basic_pay: string
  allowances: string
  epf_contribution: string
  professional_tax: string
  deductions: string
  overtime_hourly_rate: string
  effective_from: string
  status: SimpleStatus
  created_at: string
}

export type SalaryStructureCreateInput = {
  employee_id?: string | null
  employee_code: string
  employee_name: string
  basic_pay: string
  allowances?: string
  epf_contribution?: string
  professional_tax?: string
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
  employee_id?: string | null
  employee_code: string
  employee_name: string
  pay_month?: string | null
  pay_run_status?: string | null
  paid_at?: string | null
  designation?: string | null
  department_name?: string | null
  employment_type?: string | null
  joined_on?: string | null
  statutory_uan?: string | null
  pf_no?: string | null
  esic_no?: string | null
  pan_last4?: string | null
  bank_name?: string | null
  bank_ifsc?: string | null
  bank_account_last4?: string | null
  basic_pay: string
  allowances: string
  overtime_hours: string
  overtime_pay: string
  gross_pay: string
  unpaid_leave_days: string
  lop_deduction: string
  epf_contribution?: string
  professional_tax?: string
  other_deductions: string
  total_deductions?: string | null
  net_pay: string
}

export function payslipPdfFilename(
  slip: Pick<Payslip, 'employee_code' | 'pay_month'>,
  fallbackMonth?: string,
): string {
  const code =
    slip.employee_code.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'employee'
  const rawMonth = slip.pay_month ?? fallbackMonth ?? ''
  const period = rawMonth ? rawMonth.slice(0, 7) : 'payslip'
  return `Payslip-${code}-${period}.pdf`
}

const FULL_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

export function formatPayMonth(iso?: string | null): string {
  if (!iso || iso.length < 7) return 'Salary period'
  const year = iso.slice(0, 4)
  const monthIdx = Number(iso.slice(5, 7)) - 1
  const name = FULL_MONTHS[monthIdx]
  return name ? `${name} ${year}` : iso.slice(0, 7)
}

export function payslipTotalDeductions(slip: Payslip): number {
  if (slip.total_deductions !== undefined && slip.total_deductions !== null) {
    return Number(slip.total_deductions)
  }
  return (
    Number(slip.lop_deduction) +
    Number(slip.epf_contribution ?? 0) +
    Number(slip.professional_tax ?? 0) +
    Number(slip.other_deductions)
  )
}

export function payslipStatusTone(status?: string | null): 'success' | 'info' | 'neutral' {
  if (status === 'paid') return 'success'
  if (status === 'approved') return 'info'
  return 'neutral'
}

export function formatEmploymentType(value?: string | null): string | null {
  if (!value) return null
  return value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

export function capitalizeStatus(value?: string | null): string {
  if (!value) return ''
  const spaced = value.replace(/_/g, ' ')
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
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

export const updateShift = (
  id: string,
  body: Partial<ShiftCreateInput> & { status?: SimpleStatus },
) => authedFetch<Shift>(`/hrms/shifts/${id}`, { method: 'PATCH', body })

export const listRosters = (projectId?: string, status?: RosterStatus) =>
  authedFetch<PageResponse<Roster>>(
    `/hrms/rosters${queryString({ limit: 100, project_id: projectId, status })}`,
  )

export const createRoster = (body: RosterCreateInput) =>
  authedFetch<Roster>('/hrms/rosters', { method: 'POST', body })

export const updateRoster = (
  id: string,
  body: {
    status?: RosterStatus
    project_id?: string
    shift_id?: string
    role_title?: string | null
    supervisor_name?: string | null
    allocation_pct?: number
    start_date?: string
    end_date?: string
    notes?: string | null
  },
) => authedFetch<Roster>(`/hrms/rosters/${id}`, { method: 'PATCH', body })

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

export const createMyLeaveRequest = (body: MyLeaveRequestCreateInput) =>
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
  body: { status: 'submitted' | 'approved' | 'rejected'; rejection_note?: string | null },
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

/** Who signs the payslips, or null when the organization has no signature yet. */
export const loadPayslipSignatory = () =>
  authedFetch<{ name: string; title: string | null } | null>('/hrms/payroll/signatory')

/** Payslips are signed unless told otherwise; the server never signs a draft. */
const unsigned = (signed: boolean) => (signed ? '' : '?signed=false')

export async function downloadPayrollPayslipPdf(
  payRunId: string,
  slip: Pick<Payslip, 'id' | 'employee_code' | 'pay_month'>,
  fallbackMonth?: string,
  signed = true,
): Promise<void> {
  const pdf = await authedFetch<Blob>(
    `/hrms/payroll/runs/${payRunId}/payslips/${slip.id}/pdf${unsigned(signed)}`,
    { responseAs: 'blob' },
  )
  downloadBlob(payslipPdfFilename(slip, fallbackMonth), pdf)
}

export async function downloadPayRunPayslipsZip(
  payRunId: string,
  payMonth: string,
  signed = true,
): Promise<void> {
  const archive = await authedFetch<Blob>(
    `/hrms/payroll/runs/${payRunId}/payslips/zip${unsigned(signed)}`,
    { responseAs: 'blob' },
  )
  downloadBlob(`Payslips-${payMonth.slice(0, 7)}.zip`, archive)
}

export const updatePayRunStatus = (id: string, status: 'approved' | 'paid') =>
  authedFetch<PayRun>(`/hrms/payroll/runs/${id}`, { method: 'PATCH', body: { status } })

export const recalculatePayRun = (id: string) =>
  authedFetch<PayRun>(`/hrms/payroll/runs/${id}/recalculate`, { method: 'POST' })

export const deletePayRun = (id: string) =>
  authedFetch<void>(`/hrms/payroll/runs/${id}`, { method: 'DELETE' })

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

export type HolidayRow = {
  id: string
  project_id: string | null
  holiday_date: string
  name: string
  is_optional: boolean
  status: string
  created_at: string
}

export type LeaveBalanceRow = {
  employee_id: string
  employee_code: string
  employee_name: string
  policy_id: string
  policy_code: string
  policy_name: string
  year: number
  opening_balance: string
  adjusted_days: string
  used_days: string
  pending_days: string
  available_days: string
}

export const listHolidays = (year?: number, projectId?: string) =>
  authedFetch<HolidayRow[]>(`/hrms/holidays${queryString({ year, project_id: projectId })}`)

export const createHoliday = (body: {
  project_id?: string | null
  holiday_date: string
  name: string
  is_optional?: boolean
}) => authedFetch<HolidayRow>('/hrms/holidays', { method: 'POST', body })

export const deleteHoliday = (id: string) =>
  authedFetch<void>(`/hrms/holidays/${id}`, { method: 'DELETE' })

export const listLeaveBalances = (year?: number, employeeId?: string) =>
  authedFetch<LeaveBalanceRow[]>(
    `/hrms/leave/balances${queryString({ year, employee_id: employeeId })}`,
  )

export const createLeaveAdjustment = (body: {
  employee_id: string
  policy_id: string
  year: number
  opening_balance?: string
  adjustment_days?: string
  reason?: string | null
}) => authedFetch('/hrms/leave/adjustments', { method: 'POST', body })
