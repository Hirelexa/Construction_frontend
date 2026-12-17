import { authedFetch } from '@shared/auth/authedFetch'
import { downloadBlob } from '@shared/utils/download'
import {
  payslipPdfFilename,
  type Appraisal,
  type HolidayRow,
  type LeaveBalanceRow,
  type Payslip,
  type Timesheet,
} from '../../hrmsApi'

export type EmployeeProfile = {
  id: string
  employee_code: string
  full_name: string
  email: string | null
  phone: string | null
  designation: string | null
  department_id: string | null
  employment_type: string
  worker_kind: string
  status: string
  joined_on: string
  exited_on: string | null
  address: string | null
  emergency_contact_name: string | null
  emergency_contact_phone: string | null
  date_of_birth?: string | null
  gender?: string | null
  blood_group?: string | null
  personal_email?: string | null
  alternate_phone?: string | null
  permanent_address?: string | null
  probation_end_date?: string | null
  grade?: string | null
  statutory_uan?: string | null
  pf_no?: string | null
  esic_no?: string | null
  bank_name?: string | null
  bank_ifsc?: string | null
  pan_last4?: string | null
  bank_account_last4?: string | null
}

export type EmployeeAttendanceRecord = {
  id: string
  work_date: string
  check_in_at: string
  check_out_at: string | null
  hours: string | null
  work_site_name: string | null
  source: string
  corrected: boolean
}

export type EmployeeAttendance = {
  employee_id: string | null
  employee_name: string | null
  open_record: EmployeeAttendanceRecord | null
  recent: EmployeeAttendanceRecord[]
  total?: number
  limit?: number
  offset?: number
}

export type AttendancePunchResult = {
  action: 'check_in' | 'check_out'
  distance_m: number
  site_name: string
  record: EmployeeAttendanceRecord
}

export type LeavePolicy = {
  id: string
  name: string
  code: string
  annual_quota_days: string
  is_paid: boolean
  allow_half_day?: boolean
}

export type LeaveRequest = {
  id: string
  policy_id: string
  start_date: string
  end_date: string
  days_count: string
  is_half_day?: boolean
  half_day_session?: string | null
  handover_to?: string | null
  contact_during_leave?: string | null
  reason: string | null
  status: string
  review_note: string | null
  created_at: string
}

export type EmployeeLeave = {
  policies: LeavePolicy[]
  requests: LeaveRequest[]
  balances?: LeaveBalanceRow[]
  holidays?: HolidayRow[]
}

export type { Payslip }

export type Page<T> = { items: T[]; total: number; limit: number; offset: number }

export type Regularisation = {
  id: string
  target_record_id: string
  proposed_changes: Record<string, string>
  reason: string
  evidence_key: string | null
  status: string
  decision_note: string | null
  created_at: string
}

export const loadMyProfile = () => authedFetch<EmployeeProfile>('/hrms/me/profile')
export const loadMyAttendance = (params: { limit?: number; offset?: number } = {}) => {
  const query = new URLSearchParams()
  const isDefaultFirstPage =
    (params.limit === undefined || params.limit === 20) &&
    (params.offset === undefined || params.offset === 0)
  if (!isDefaultFirstPage) {
    if (params.limit !== undefined) query.set('limit', String(params.limit))
    if (params.offset !== undefined) query.set('offset', String(params.offset))
  }
  const qs = query.toString()
  return authedFetch<EmployeeAttendance>(qs ? `/hrms/me/attendance?${qs}` : '/hrms/me/attendance')
}
export const punchMyAttendance = (body: {
  qr_token: string
  latitude: number
  longitude: number
  accuracy_m?: number
}) => authedFetch<AttendancePunchResult>('/hrms/attendance/punch', { method: 'POST', body })
export const loadMyLeave = () => authedFetch<EmployeeLeave>('/hrms/me/leave')
export const requestMyLeave = (body: {
  policy_id: string
  start_date: string
  end_date: string
  is_half_day?: boolean
  half_day_session?: 'first_half' | 'second_half' | null
  handover_to?: string | null
  contact_during_leave?: string | null
  reason: string
}) => authedFetch<LeaveRequest>('/hrms/me/leave', { method: 'POST', body })
export const loadMyPayslips = () => authedFetch<Page<Payslip>>('/hrms/me/payslips')
export const loadMyPayslipDetail = (id: string) => authedFetch<Payslip>(`/hrms/me/payslips/${id}`)
export async function downloadMyPayslipPdf(
  slip: Pick<Payslip, 'id' | 'employee_code' | 'pay_month'>,
): Promise<void> {
  const pdf = await authedFetch<Blob>(`/hrms/me/payslips/${slip.id}/pdf`, {
    responseAs: 'blob',
  })
  downloadBlob(payslipPdfFilename(slip), pdf)
}
export type EmployeeProject = { id: string; name: string; status: string }
export const loadMyProjects = () => authedFetch<EmployeeProject[]>('/hrms/me/projects')
export const loadMyTimesheets = () => authedFetch<Page<Timesheet>>('/hrms/me/timesheets')
export const createMyTimesheet = (body: {
  project_id: string
  work_date: string
  task_category: string
  regular_hours: string
  overtime_hours?: string
  notes?: string | null
  submit?: boolean
}) => authedFetch<Timesheet>('/hrms/me/timesheets', { method: 'POST', body })
export const loadMyAppraisals = () => authedFetch<Page<Appraisal>>('/hrms/me/appraisals')
export const submitMyAppraisalSelfReview = (
  id: string,
  body: { self_rating: number; self_assessment_notes: string },
) => authedFetch<Appraisal>(`/hrms/me/appraisals/${id}/self-review`, { method: 'PATCH', body })
export const loadMyRegularisations = () =>
  authedFetch<Page<Regularisation>>('/hrms/me/regularisation')
export const requestRegularisation = (body: {
  target_record_id: string
  proposed_changes: Partial<Record<'check_in_at' | 'check_out_at', string>>
  reason: string
}) => authedFetch<Regularisation>('/hrms/me/regularisation', { method: 'POST', body })
