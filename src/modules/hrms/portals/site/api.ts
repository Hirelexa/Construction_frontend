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

export type SiteWorkerOption = {
  allocation_id: string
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
  default_activity_id: string | null
  default_activity_name: string | null
  default_location_id: string | null
  default_location_label: string | null
}

export type SiteAttendanceOptions = {
  sites: { id: string; name: string }[]
  workers: SiteWorkerOption[]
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

export type SiteLocationRecord = {
  id: string
  work_site_id: string
  tower: string | null
  floor: string | null
  zone: string | null
  label: string
  created_at: string
}

export type SiteActivityRecord = {
  id: string
  project_id: string
  code: string
  name: string
  wbs_ref: string | null
  uom: string | null
  parent_id: string | null
  status: string
  created_at: string
}

export const loadSiteLocations = (workSiteId: string) =>
  authedFetch<SiteLocationRecord[]>(
    `/hrms/site/locations?${new URLSearchParams({ work_site_id: workSiteId })}`,
  )

export const createSiteLocation = (body: SiteLocationCreate) =>
  authedFetch<SiteLocationRecord>('/hrms/site/locations', { method: 'POST', body })

export const loadSiteActivities = (projectId: string) =>
  authedFetch<SiteActivityRecord[]>(
    `/hrms/site/activities?${new URLSearchParams({ project_id: projectId })}`,
  )

export const createSiteActivity = (body: SiteActivityCreate) =>
  authedFetch<SiteActivityRecord>('/hrms/site/activities', { method: 'POST', body })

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

export type ProgressCreate = {
  project_id: string
  work_site_id: string
  location_id: string | null
  activity_id: string
  work_date: string
  planned_qty: string
  completed_qty: string
  delay_reason: string | null
  notes: string | null
}

export type ProgressRecord = {
  id: string
  project_id: string
  project_name: string
  work_site_id: string
  work_site_name: string
  location_id: string | null
  location_label: string | null
  activity_id: string
  activity_code: string
  activity_name: string
  work_date: string
  planned_qty: string
  completed_qty: string
  uom: string
  labour_hours_snapshot: string
  delay_reason: string | null
  notes: string | null
  photo_keys: string[]
  recorded_by: string
  created_at: string
}

export type ProductivityRow = {
  project_id: string
  project_name: string
  activity_id: string
  activity_code: string
  activity_name: string
  uom: string
  planned_qty: string
  completed_qty: string
  worker_days: number
  regular_hours: string
  overtime_hours: string
  total_hours: string
  total_wage: string | null
  hours_per_unit: string | null
  cost_per_unit: string | null
}

export type HandoverCreate = {
  project_id: string
  work_site_id: string
  shift_id: string
  handover_date: string
  active_activities_summary: string
  manpower_summary: string | null
  open_issues: string | null
}

export type HandoverRecord = {
  id: string
  project_id: string
  project_name: string
  work_site_id: string
  work_site_name: string
  shift_id: string
  shift_name: string
  handover_date: string
  outgoing_account_id: string
  outgoing_name: string
  incoming_account_id: string | null
  incoming_name: string | null
  active_activities_summary: string
  manpower_summary: string | null
  open_issues: string | null
  status: 'submitted' | 'acknowledged'
  acknowledged_at: string | null
  acknowledgement_note: string | null
  created_at: string
}

export const updateAllocationDefaults = (
  allocationId: string,
  body: { default_activity_id?: string | null; default_location_id?: string | null },
) =>
  authedFetch<{
    id: string
    default_activity_id: string | null
    default_location_id: string | null
  }>(`/hrms/workforce/allocations/${allocationId}`, { method: 'PATCH', body })

export const loadSiteProgress = (
  params: {
    project_id?: string
    work_site_id?: string
    activity_id?: string
    from?: string
    to?: string
  } = {},
) => {
  const query = new URLSearchParams({ limit: '100' })
  if (params.project_id) query.set('project_id', params.project_id)
  if (params.work_site_id) query.set('work_site_id', params.work_site_id)
  if (params.activity_id) query.set('activity_id', params.activity_id)
  if (params.from) query.set('from', params.from)
  if (params.to) query.set('to', params.to)
  return authedFetch<{ items: ProgressRecord[]; total: number; limit: number; offset: number }>(
    `/hrms/site/progress?${query}`,
  )
}

export const createSiteProgress = (body: ProgressCreate) =>
  authedFetch<ProgressRecord>('/hrms/site/progress', { method: 'POST', body })

export const uploadProgressPhoto = (progressId: string, file: File) => {
  const form = new FormData()
  form.append('file', file)
  return authedFetch<ProgressRecord>(`/hrms/site/progress/${progressId}/photos`, {
    method: 'POST',
    body: form,
  })
}

export async function downloadProgressPhoto(progressId: string, key: string) {
  const query = new URLSearchParams({ key })
  const blob = await authedFetch<Blob>(`/hrms/site/progress/${progressId}/photos?${query}`, {
    responseAs: 'blob',
  })
  const url = URL.createObjectURL(blob)
  const link = window.document.createElement('a')
  link.href = url
  link.download = key.split('/').pop() || 'site-photo'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const loadLabourProductivity = (
  params: { project_id?: string; from?: string; to?: string } = {},
) => {
  const query = new URLSearchParams()
  if (params.project_id) query.set('project_id', params.project_id)
  if (params.from) query.set('from', params.from)
  if (params.to) query.set('to', params.to)
  const qsText = query.toString()
  return authedFetch<ProductivityRow[]>(
    qsText ? `/hrms/labour-productivity?${qsText}` : '/hrms/labour-productivity',
  )
}

export const loadSiteHandovers = (
  params: {
    project_id?: string
    work_site_id?: string
    status?: 'submitted' | 'acknowledged'
  } = {},
) => {
  const query = new URLSearchParams({ limit: '100' })
  if (params.project_id) query.set('project_id', params.project_id)
  if (params.work_site_id) query.set('work_site_id', params.work_site_id)
  if (params.status) query.set('status', params.status)
  return authedFetch<{ items: HandoverRecord[]; total: number; limit: number; offset: number }>(
    `/hrms/site/handovers?${query}`,
  )
}

export const createSiteHandover = (body: HandoverCreate) =>
  authedFetch<HandoverRecord>('/hrms/site/handovers', { method: 'POST', body })

export const acknowledgeSiteHandover = (handoverId: string, note: string | null) =>
  authedFetch<HandoverRecord>(`/hrms/site/handovers/${handoverId}/acknowledge`, {
    method: 'POST',
    body: { note },
  })
