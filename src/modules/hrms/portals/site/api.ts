import { authedFetch } from '@shared/auth/authedFetch'

export type SiteScopeAssignment = {
  project_id: string
  project_code: string
  project_name: string
  site_id: string | null
  site_name: string | null
  role: 'site_manager' | 'site_supervisor'
  valid_from: string
  valid_to: string | null
}

export type SiteScope = {
  as_of: string
  assignments: SiteScopeAssignment[]
}

export type SiteHomeSummary = {
  work_date: string
  deployed_workers: number
  attendance_recorded: number
  present: number
  absent: number
  half_day: number
  not_yet_marked: number
  overtime_pending_hr: number
  attendance_exceptions: number
  musters_to_submit: number
  musters_returned: number
  replacements_open: number
  invoices_to_verify: number
  planned_manpower?: number
  deployed_manpower?: number
  manpower_shortage?: number
  active_contractors?: number
  open_safety_issues?: number
}

export type SiteException = {
  kind: 'not_marked' | 'missing_check_out' | 'missing_check_in'
  work_date: string
  project_id: string
  project_name: string
  worker_id: string
  worker_code: string
  worker_name: string
  contractor_name: string
  work_order_no: string
  attendance_id: string | null
}

export const loadSiteExceptions = (workDate: string) =>
  authedFetch<SiteException[]>(
    `/hrms/site/exceptions?${new URLSearchParams({ work_date: workDate })}`,
  )

export type SiteAttendanceOptions = {
  sites: { id: string; name: string }[]
  workers: {
    worker_id: string
    worker_code: string
    full_name: string
    trade_id: string
    trade_name: string
    skill_level: string
    contractor_id: string
    contractor_name: string
    work_order_id: string
    work_order_no: string
    shift_id: string | null
    shift_name: string | null
  }[]
  shifts: {
    id: string
    name: string
    start_time: string
    end_time: string
    break_minutes: number
  }[]
  locations: { id: string; label: string }[]
  activities: { id: string; code: string; name: string; uom: string }[]
}

export type SiteLocationCreate = {
  work_site_id: string
  tower: string | null
  floor: string | null
  zone: string | null
}

export type SiteActivityCreate = {
  project_id: string
  code: string
  name: string
  wbs_ref: string | null
  uom: string
  parent_id: string | null
}

export type SiteAttendance = {
  id: string
  attendance_code: string
  work_date: string
  project_id: string
  work_site_id: string
  location_id: string | null
  contractor_id: string
  work_order_id: string | null
  worker_id: string
  trade_id: string
  activity_id: string | null
  shift_id: string
  status: 'present' | 'absent' | 'half_day'
  check_in_at: string | null
  check_out_at: string | null
  break_minutes: number | null
  regular_hours: string
  overtime_hours: string
  payable_days: string
  daily_rate?: string
  overtime_rate?: string
  total_wage?: string
  overtime_status: string
  source: string
  remarks: string | null
  state: string
  recorded_at: string
}

export type SiteAttendancePage = {
  items: SiteAttendance[]
  total: number
  limit: number
  offset: number
}

export type SiteAttendanceCreate = {
  client_ref: string
  work_date: string
  project_id: string
  work_site_id: string
  location_id: string | null
  activity_id: string | null
  contractor_id: string
  work_order_id: string
  worker_id: string
  shift_id: string
  status: 'present' | 'absent' | 'half_day'
  check_in_at: string | null
  check_out_at: string | null
  break_minutes: number
  overtime_hours: string
  remarks: string | null
}

export type SiteAttendanceUpdate = {
  status?: SiteAttendance['status']
  check_in_at?: string | null
  check_out_at?: string | null
  break_minutes?: number
  overtime_hours?: string
  remarks?: string | null
  reason: string
}

export type SiteAttendanceChange = {
  id: string
  field: string
  previous_value: string | null
  new_value: string | null
  reason: string
  changed_by: string
  changed_at: string
  correction_request_id: string | null
}

export type SiteAttendanceCorrectionChanges = Partial<
  Pick<SiteAttendanceUpdate, 'status' | 'check_in_at' | 'check_out_at' | 'remarks'>
>

export type SiteMusterPreview = {
  work_date: string
  project_id: string
  work_site_id: string
  total_attendance: number
  present: number
  absent: number
  half_day: number
  total_payable_days: string
  total_regular_hours: string
  total_overtime_hours: string
  total_wage?: string
  lines: {
    attendance_id: string
    attendance_code: string
    worker_id: string
    worker_code: string
    worker_name: string
    contractor_id: string
    contractor_name: string
    work_order_id: string
    work_order_no: string
    shift_id: string
    shift_name: string
    status: string
    payable_days: string
    regular_hours: string
    overtime_hours: string
    overtime_status: string
    daily_rate?: string
    total_wage?: string
  }[]
}

export type SiteMusterRoll = {
  id: string
  project_id: string
  work_site_id: string
  contractor_id: string
  contractor_name: string
  work_order_id: string
  work_order_no: string
  shift_id: string
  shift_name: string
  work_date: string
  attendance_count: number
  present_count: number
  absent_count: number
  half_day_count: number
  total_payable_days: string
  total_regular_hours: string
  total_overtime_hours: string
  total_wage?: string
  status: 'draft' | 'submitted' | 'hr_verified' | 'returned' | 'locked'
  return_reason?: string
  created_at: string
  lines: {
    id: string
    attendance_id: string
    attendance_code: string
    worker_id: string
    worker_code: string
    worker_name: string
    trade_name: string
    status: string
    payable_days: string
    regular_hours: string
    overtime_hours: string
    overtime_status: string
    daily_rate?: string
    total_wage?: string
  }[]
}

export type SiteAttendanceException = {
  id: string
  attendance_code: string
  work_date: string
  worker_id: string
  worker_code: string
  worker_name: string
  contractor_id: string
  contractor_name: string
  status: string
  state: string
  overtime_status: string
  issues: string[]
}

export type SiteAttendanceBulkResult = {
  index: number
  client_ref: string
  result: 'created' | 'duplicate' | 'rejected'
  attendance_code: string | null
  message: string | null
}

export const loadSiteScope = () => authedFetch<SiteScope>('/hrms/site/me/scope')

export const loadSiteHomeSummary = (workDate: string) =>
  authedFetch<SiteHomeSummary>(
    `/hrms/site/home/summary?${new URLSearchParams({ work_date: workDate })}`,
  )

export const loadSiteAttendanceOptions = (
  projectId: string,
  workDate: string,
  workSiteId?: string,
) => {
  const query = new URLSearchParams({ project_id: projectId, work_date: workDate })
  if (workSiteId) query.set('work_site_id', workSiteId)
  return authedFetch<SiteAttendanceOptions>(`/hrms/site/attendance-options?${query}`)
}

export const createSiteLocation = (body: SiteLocationCreate) =>
  authedFetch<{ id: string }>('/hrms/site/locations', { method: 'POST', body })

export const createSiteActivity = (body: SiteActivityCreate) =>
  authedFetch<{ id: string }>('/hrms/site/activities', { method: 'POST', body })

export const loadSiteAttendance = (workDate: string, projectId?: string, workSiteId?: string) => {
  const query = new URLSearchParams({ from: workDate, to: workDate, limit: '100' })
  if (projectId) query.set('project_id', projectId)
  if (workSiteId) query.set('work_site_id', workSiteId)
  return authedFetch<SiteAttendancePage>(`/hrms/site-attendance?${query}`)
}

export const createSiteAttendance = (body: SiteAttendanceCreate) =>
  authedFetch<SiteAttendance>('/hrms/site-attendance', { method: 'POST', body })

export const updateSiteAttendance = (id: string, body: SiteAttendanceUpdate) =>
  authedFetch<SiteAttendance>(`/hrms/site-attendance/${id}`, { method: 'PATCH', body })

export const loadSiteAttendanceChanges = (id: string) =>
  authedFetch<SiteAttendanceChange[]>(`/hrms/site-attendance/${id}/changes`)

export const requestSiteAttendanceCorrection = (
  id: string,
  body: { proposed_changes: SiteAttendanceCorrectionChanges; reason: string },
) =>
  authedFetch<{ id: string; status: string }>(`/hrms/site-attendance/${id}/correction-requests`, {
    method: 'POST',
    body,
  })

export const loadSiteMusterPreview = (projectId: string, workSiteId: string, workDate: string) =>
  authedFetch<SiteMusterPreview>(
    `/hrms/site/muster-rolls/preview?${new URLSearchParams({
      project_id: projectId,
      work_site_id: workSiteId,
      work_date: workDate,
    })}`,
  )

export const loadSiteMusterRolls = (workDate: string) =>
  authedFetch<SiteMusterRoll[]>(
    `/hrms/site/muster-rolls?${new URLSearchParams({ work_date: workDate })}`,
  )

export const generateSiteMusterRolls = (body: {
  project_id: string
  work_site_id: string
  work_date: string
}) =>
  authedFetch<SiteMusterRoll[]>('/hrms/site/muster-rolls/generate', {
    method: 'POST',
    body,
  })

export const submitSiteMusterRoll = (id: string) =>
  authedFetch<SiteMusterRoll>(`/hrms/site/muster-rolls/${id}/submit`, { method: 'POST' })

export const loadSiteAttendanceExceptions = (start: string, end: string) =>
  authedFetch<{ items: SiteAttendanceException[]; total: number; limit: number; offset: number }>(
    `/hrms/site-attendance/exceptions?${new URLSearchParams({ from: start, to: end, limit: '100' })}`,
  )

export const createSiteAttendanceBulk = (records: SiteAttendanceCreate[]) =>
  authedFetch<{ results: SiteAttendanceBulkResult[] }>('/hrms/site-attendance/bulk', {
    method: 'POST',
    body: { records },
  })

export type OvertimeRow = {
  id: string
  attendance_code: string
  work_date: string
  worker_id: string
  worker_code: string
  worker_name: string
  contractor_name: string
  work_order_no: string
  status: 'present' | 'absent' | 'half_day'
  regular_hours: string
  overtime_hours: string
  overtime_state: 'none' | 'approved' | 'pending_hr' | 'verified'
  state: 'recorded' | 'submitted' | 'hr_verified' | 'locked'
  max_overtime_hours_per_day: string
  max_per_day: string
}

export type OvertimeRegister = {
  items: OvertimeRow[]
  total_overtime_hours: string
  pending_count: number
  hr_threshold_hours: string
  total_hours: string
  pending_hr: number
}

export const loadOvertime = (from: string, to: string, overtimeState?: string) => {
  const query = new URLSearchParams({ from, to, limit: '100' })
  if (overtimeState) query.set('overtime_state', overtimeState)
  return authedFetch<OvertimeRegister>(`/hrms/site/overtime?${query}`)
}

export const setOvertime = (
  attendanceId: string,
  body: { overtime_hours: string; reason: string },
) =>
  authedFetch<SiteAttendance>(`/hrms/site/overtime/${attendanceId}`, {
    method: 'PUT',
    body,
  })

export const decideOvertime = (
  attendanceId: string,
  body: { approve: boolean; note: string | null },
) =>
  authedFetch<SiteAttendance>(`/hrms/site/overtime/${attendanceId}/decision`, {
    method: 'POST',
    body,
  })

export type MonthlyWorker = {
  worker_id: string
  worker_code: string
  worker_name: string
  trade_name: string
  contractor_name: string
  days: Record<string, string>
  present: number
  half_days: number
  absent: number
  payable_days: string
  present_days: number
  absent_days: number
  overtime_hours: string
}

export type MonthlyMuster = {
  month: string
  work_site_id: string | null
  work_site_name: string | null
  days_in_month: number
  recorded_days: number
  locked_days: number
  all_locked: boolean
  contractors: {
    contractor_id: string
    contractor_name: string
    payable_days: string
    overtime_hours: string
    workers: MonthlyWorker[]
  }[]
}

export const loadMonthlyMuster = (month: string) =>
  authedFetch<MonthlyMuster>(`/hrms/site/monthly-muster?${new URLSearchParams({ month })}`)
