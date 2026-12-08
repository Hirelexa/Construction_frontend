import { authedFetch } from '@shared/auth/authedFetch'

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
}

export type LeaveRequest = {
  id: string
  policy_id: string
  start_date: string
  end_date: string
  days_count: string
  reason: string | null
  status: string
  review_note: string | null
  created_at: string
}

export type EmployeeLeave = {
  policies: LeavePolicy[]
  requests: LeaveRequest[]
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
export const loadMyAttendance = () => authedFetch<EmployeeAttendance>('/hrms/me/attendance')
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
  reason: string
}) => authedFetch<LeaveRequest>('/hrms/me/leave', { method: 'POST', body })
export const loadMyPayslips = () => authedFetch<Page<Payslip>>('/hrms/me/payslips')
export const loadMyRegularisations = () =>
  authedFetch<Page<Regularisation>>('/hrms/me/regularisation')
export const requestRegularisation = (body: {
  target_record_id: string
  proposed_changes: Partial<Record<'check_in_at' | 'check_out_at', string>>
  reason: string
}) => authedFetch<Regularisation>('/hrms/me/regularisation', { method: 'POST', body })
