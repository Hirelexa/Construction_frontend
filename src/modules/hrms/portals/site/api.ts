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

export const createSiteAttendanceBulk = (records: SiteAttendanceCreate[]) =>
  authedFetch<{ results: SiteAttendanceBulkResult[] }>('/hrms/site-attendance/bulk', {
    method: 'POST',
    body: { records },
  })

export const loadSiteExceptions = (workDate: string) =>
  authedFetch<SiteException[]>(`/hrms/site/exceptions?${new URLSearchParams({ work_date: workDate })}`)

export type OvertimeRow = {
  id: string
  attendance_code: string
  work_date: string
  project_id: string
  project_name: string
  worker_id: string
  worker_code: string
  worker_name: string
  contractor_name: string
  work_order_no: string
  overtime_hours: string
  overtime_state: 'none' | 'approved' | 'pending_hr' | 'verified'
  state: 'recorded' | 'submitted' | 'hr_verified' | 'locked'
  max_per_day: string | null
}

export type OvertimeRegister = {
  hr_threshold_hours: string
  total_hours: string
  pending_hr: number
  items: OvertimeRow[]
}

export const loadOvertime = (from: string, to: string, overtimeState?: string) => {
  const query = new URLSearchParams({ from, to, limit: '100' })
  if (overtimeState) query.set('overtime_state', overtimeState)
  return authedFetch<OvertimeRegister>(`/hrms/site/overtime?${query}`)
}

export const setOvertime = (attendanceId: string, body: { overtime_hours: string; reason: string }) =>
  authedFetch<SiteAttendance>(`/hrms/site/overtime/${attendanceId}`, { method: 'PUT', body })

export const decideOvertime = (attendanceId: string, body: { approve: boolean; note: string | null }) =>
  authedFetch<SiteAttendance>(`/hrms/site/overtime/${attendanceId}/decision`, {
    method: 'POST',
    body,
  })

export type MonthlyWorker = {
  worker_id: string
  worker_code: string
  worker_name: string
  trade_name: string | null
  days: Record<string, 'P' | 'A' | 'H'>
  present: number
  half_days: number
  absent: number
  payable_days: string
  overtime_hours: string
}

export type MonthlyMuster = {
  month: string
  days_in_month: number
  recorded_days: number
  locked_days: number
  all_locked: boolean
  contractors: {
    contractor_id: string
    contractor_name: string
    workers: MonthlyWorker[]
    payable_days: string
    overtime_hours: string
  }[]
}

export const loadMonthlyMuster = (month: string) =>
  authedFetch<MonthlyMuster>(`/hrms/site/monthly-muster?${new URLSearchParams({ month })}`)
