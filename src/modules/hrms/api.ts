/**
 * The HRMS pages' connection to the backend (`/hrms/...`). The server's answers are used as they
 * come: names are the API's (snake_case), counts and statuses are the server's, and hours arrive
 * as text so nothing is rounded on the wire. The screen never works out a total itself.
 */
import { API_URL } from '@shared/api/client'
import { walkPages } from '@shared/api/pagination'
import { authedFetch } from '@shared/auth/authedFetch'
import { getAccessToken } from '@shared/auth/session'

type Params = Record<string, string | number | boolean | undefined | null>

function query(params: Params): string {
  const q = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') q.set(key, String(value))
  }
  const text = q.toString()
  return text ? `?${text}` : ''
}

const get = <T>(path: string, params: Params = {}) => authedFetch<T>(`/hrms${path}${query(params)}`)
const send = <T>(method: 'POST' | 'PATCH', path: string, body?: unknown) =>
  authedFetch<T>(`/hrms${path}`, { method, body: body ?? {} })
const del = <T = void>(path: string) => authedFetch<T>(`/hrms${path}`, { method: 'DELETE' })

// --- shared vocabulary -------------------------------------------------------------------------

export type EmploymentType = 'full_time' | 'part_time' | 'contract' | 'intern'
export type WorkerKind = 'office' | 'site' | 'both'
/** A project an employee works on, or a position is open for. */
export type ProjectRef = { id: string; name: string }
export type EmployeeStatus = 'active' | 'on_notice' | 'exited'
export type PositionStatus = 'open' | 'on_hold' | 'closed'
export type JobBoard = 'indeed' | 'naukri' | 'linkedin' | 'other'
export type QuestionType = 'text' | 'textarea' | 'file'
export type ApplicationQuestion = {
  id: string
  label: string
  type: QuestionType
  required: boolean
}
export type AttachmentRef = {
  question_id: string
  filename: string
}
export const JOB_BOARD_LABEL: Record<JobBoard, string> = {
  indeed: 'Indeed',
  naukri: 'Naukri',
  linkedin: 'LinkedIn',
  other: 'Other',
}
export type CandidateStage = 'applied' | 'screening' | 'interview' | 'offer' | 'hired' | 'rejected'
export type AttendanceStatus = 'working' | 'present' | 'absent'
export type AttendanceSource = 'qr_gps' | 'biometric' | 'manual'

export const EMPLOYMENT_LABEL: Record<EmploymentType, string> = {
  full_time: 'Full time',
  part_time: 'Part time',
  contract: 'Contract',
  intern: 'Intern',
}
export const KIND_LABEL: Record<WorkerKind, string> = {
  office: 'Office',
  site: 'Site',
  both: 'Both',
}
export const EMPLOYEE_STATUS_LABEL: Record<EmployeeStatus, string> = {
  active: 'Active',
  on_notice: 'On notice',
  exited: 'Left',
}
export const STAGE_LABEL: Record<CandidateStage, string> = {
  applied: 'Applied',
  screening: 'Screening',
  interview: 'Interview',
  offer: 'Offer',
  hired: 'Hired',
  rejected: 'Rejected',
}
export const SOURCE_LABEL: Record<AttendanceSource, string> = {
  qr_gps: 'QR + GPS',
  biometric: 'Biometric',
  manual: 'Entered by hand',
}

// --- departments -------------------------------------------------------------------------------

export type Department = {
  id: string
  name: string
  code: string | null
  description: string | null
  parent_id: string | null
  parent_name: string | null
  head_id: string | null
  head_name: string | null
  is_active: boolean
  headcount: number
  open_positions: number
}
export type DepartmentInput = {
  name?: string
  code?: string | null
  description?: string | null
  parent_id?: string | null
  head_id?: string | null
  is_active?: boolean
}

export const loadDepartments = (includeInactive = false) =>
  get<Department[]>('/departments', { include_inactive: includeInactive })
export const createDepartment = (body: DepartmentInput) =>
  send<Department>('POST', '/departments', body)
export const updateDepartment = (id: string, body: DepartmentInput) =>
  send<Department>('PATCH', `/departments/${id}`, body)
export const deleteDepartment = (id: string) => del(`/departments/${id}`)

// --- employees ---------------------------------------------------------------------------------

export type EmployeeRow = {
  id: string
  employee_code: string
  full_name: string
  email: string | null
  phone: string | null
  designation: string | null
  department_id: string | null
  department_name: string | null
  manager_id: string | null
  manager_name: string | null
  projects: ProjectRef[]
  employment_type: EmploymentType
  worker_kind: WorkerKind
  status: EmployeeStatus
  joined_on: string
  exited_on: string | null
  has_login: boolean
}
export type EmployeeDetail = EmployeeRow & {
  user_id: string | null
  user_email: string | null
  user_role_id?: string | null
  user_role_name?: string | null
  address: string | null
  emergency_contact_name: string | null
  emergency_contact_phone: string | null
  notes: string | null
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
  created_at: string
}
export type EmployeeHistoryItem = {
  id: string
  employee_id: string
  event_type: string
  field_name: string
  previous_value: string | null
  new_value: string | null
  effective_date: string | null
  changed_by: string | null
  changed_by_name: string | null
  created_at: string
}
export type EmployeePage = {
  items: EmployeeRow[]
  total: number
  limit: number
  offset: number
  counts: Record<EmployeeStatus, number>
}
export type EmployeeFilter = {
  q: string
  status: EmployeeStatus | ''
  department_id: string
  worker_kind: WorkerKind | ''
}
export type EmployeeInput = {
  full_name?: string
  email?: string | null
  phone?: string | null
  designation?: string | null
  department_id?: string | null
  manager_id?: string | null
  project_ids?: string[]
  user_id?: string | null
  employment_type?: EmploymentType
  worker_kind?: WorkerKind
  joined_on?: string
  address?: string | null
  emergency_contact_name?: string | null
  emergency_contact_phone?: string | null
  notes?: string | null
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
  pan?: string | null
  bank_account?: string | null
  /** An HRMS role: send a sign-in invitation that opens HRMS only, with this role. */
  invite_module_role_id?: string | null
}
export type LinkableUser = {
  id: string
  name: string
  email: string
  role_id?: string | null
  role_name?: string | null
}
export type HrmsRole = { id: string; name: string; is_default?: boolean }

export const loadEmployees = (f: EmployeeFilter, limit: number, offset: number) =>
  get<EmployeePage>('/employees', { ...f, limit, offset })
export const loadEmployee = (id: string) => get<EmployeeDetail>(`/employees/${id}`)
export const loadEmployeeHistory = (id: string) =>
  get<EmployeeHistoryItem[]>(`/employees/${id}/history`)
export const revealEmployeeSensitive = (
  id: string,
  field: 'pan' | 'bank_account',
  reason: string,
) => send<{ field: string; value: string }>('POST', `/employees/${id}/reveal`, { field, reason })
export const createEmployee = (body: EmployeeInput) =>
  send<EmployeeDetail>('POST', '/employees', body)
export const updateEmployee = (id: string, body: EmployeeInput) =>
  send<EmployeeDetail>('PATCH', `/employees/${id}`, body)
export const changeEmployeeStatus = (id: string, status: EmployeeStatus, exitedOn?: string) =>
  send<EmployeeDetail>('POST', `/employees/${id}/status`, {
    status,
    ...(exitedOn ? { exited_on: exitedOn } : {}),
  })
export const loadLinkableUsers = (employeeId?: string) =>
  get<LinkableUser[]>('/linkable-users', { employee_id: employeeId })
/** The HRMS roles a person can be given (the HRMS head and Administrator may read them). */
export const loadHrmsRoles = () => authedFetch<HrmsRole[]>('/admin/module-roles?module_id=hrms')
/** Change the HRMS role of a person who already has a login. */
export const setHrmsRole = (userId: string, roleId: string) =>
  authedFetch<void>(`/admin/modules/hrms/members/${userId}`, {
    method: 'PUT',
    body: { role_id: roleId },
  })

// --- recruitment -------------------------------------------------------------------------------

export type Position = {
  id: string
  title: string
  department_id: string
  department_name: string
  projects: ProjectRef[]
  openings: number
  employment_type: EmploymentType
  description: string | null
  status: PositionStatus
  opened_on: string
  closed_on: string | null
  share_token?: string
  job_boards?: string[]
  board_statuses?: Record<string, string>
  application_questions?: ApplicationQuestion[]
  hired: number
  in_pipeline: number
  candidates: number
}
export type PositionInput = {
  department_id?: string
  title?: string
  openings?: number
  employment_type?: EmploymentType
  project_ids?: string[]
  description?: string | null
  status?: PositionStatus
  job_boards?: JobBoard[]
  application_questions?: ApplicationQuestion[]
}
export type PublicPosition = {
  id: string
  title: string
  department_name: string
  organization_name: string
  employment_type: EmploymentType
  openings: number
  projects: ProjectRef[]
  description: string | null
  opened_on: string
  status: PositionStatus
  application_questions?: ApplicationQuestion[]
}
export type PublicApplyInput = {
  full_name: string
  email: string
  phone: string
  notes?: string | null
}
export type PublicApplyResult = {
  candidate_id: string
  position_title: string
  message: string
}
export type Candidate = {
  id: string
  position_id: string
  position_title: string
  department_name: string
  full_name: string
  email: string | null
  phone: string | null
  source: string | null
  stage: CandidateStage
  notes: string | null
  answers?: Record<string, string>
  resume_filename?: string | null
  attachment_files?: AttachmentRef[]
  rejected_reason: string | null
  employee_id: string | null
  stage_changed_at: string
  created_at: string
}
export type CandidatePage = {
  items: Candidate[]
  total: number
  limit: number
  offset: number
  by_stage: Record<CandidateStage, number>
}
export type CandidateInput = {
  position_id?: string
  full_name?: string
  email?: string | null
  phone?: string | null
  source?: string | null
  notes?: string | null
}

export const loadPositions = (status: PositionStatus | '' = '') =>
  get<Position[]>('/positions', { status })
export const createPosition = (body: PositionInput) => send<Position>('POST', '/positions', body)
export const updatePosition = (id: string, body: PositionInput) =>
  send<Position>('PATCH', `/positions/${id}`, body)
export const publishPosition = (id: string, boards: JobBoard[]) =>
  send<Position>('POST', `/positions/${id}/publish`, { boards })
export async function loadPublicPosition(token: string): Promise<PublicPosition> {
  const res = await fetch(`${API_URL}/api/v1/hrms/public/positions/${encodeURIComponent(token)}`)
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as {
      detail?: string
      error?: { message?: string }
    } | null
    throw new Error(body?.error?.message ?? body?.detail ?? 'Position not found or no longer open.')
  }
  return (await res.json()) as PublicPosition
}
export async function applyPublicPosition(
  token: string,
  body: FormData,
): Promise<PublicApplyResult> {
  const res = await fetch(
    `${API_URL}/api/v1/hrms/public/positions/${encodeURIComponent(token)}/apply`,
    {
      method: 'POST',
      body,
    },
  )
  if (!res.ok) {
    const errBody = (await res.json().catch(() => null)) as {
      detail?: string
      error?: { message?: string }
    } | null
    throw new Error(errBody?.error?.message ?? errBody?.detail ?? 'Could not submit application.')
  }
  return (await res.json()) as PublicApplyResult
}
export async function downloadCandidateFile(path: string, filename: string): Promise<void> {
  const token = getAccessToken()
  const res = await fetch(`${API_URL}/api/v1/hrms${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    credentials: 'include',
  })
  if (!res.ok) throw new Error('Could not download file.')
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
export const loadCandidates = (positionId: string, stage: CandidateStage | '', q: string) =>
  walkPages((limit, offset) =>
    get<CandidatePage>('/candidates', { position_id: positionId, stage, q, limit, offset }),
  )
export const createCandidate = (body: CandidateInput) =>
  send<Candidate>('POST', '/candidates', body)
export const updateCandidate = (id: string, body: CandidateInput) =>
  send<Candidate>('PATCH', `/candidates/${id}`, body)
export const moveCandidate = (
  id: string,
  stage: Exclude<CandidateStage, 'hired'>,
  reason?: string,
) =>
  send<Candidate>('POST', `/candidates/${id}/stage`, {
    stage,
    ...(reason ? { rejected_reason: reason } : {}),
  })
export const hireCandidate = (
  id: string,
  body: { joined_on: string; designation?: string; worker_kind: WorkerKind },
) => send<Candidate>('POST', `/candidates/${id}/hire`, body)

// --- work sites and attendance -----------------------------------------------------------------

export type WorkSite = {
  id: string
  project_id: string
  project_name: string
  name: string
  latitude: string
  longitude: string
  radius_m: number
  is_active: boolean
  /** Only people who manage HRMS get the code. */
  qr_token: string | null
  checked_in_now: number
}
export type WorkSiteInput = {
  project_id?: string
  name?: string
  latitude?: string
  longitude?: string
  radius_m?: number
  is_active?: boolean
}
export type AttendanceRecord = {
  id: string
  employee_id: string
  employee_code: string
  employee_name: string
  work_date: string
  work_site_id: string | null
  work_site_name: string | null
  check_in_at: string
  check_out_at: string | null
  hours: string | null
  source: AttendanceSource
  in_distance_m: number | null
  out_distance_m: number | null
  note: string | null
  corrected: boolean
  corrected_reason: string | null
}
export type DailyRow = {
  employee_id: string
  employee_code: string
  full_name: string
  designation: string | null
  department_name: string | null
  status: AttendanceStatus
  record_id: string | null
  work_site_name: string | null
  check_in_at: string | null
  check_out_at: string | null
  hours: string | null
  source: AttendanceSource | null
  corrected: boolean
}
export type DailySummary = {
  total: number
  working: number
  present: number
  absent: number
  total_hours: string
}
export type DailyAttendance = { date: string; summary: DailySummary; items: DailyRow[] }
export type MyAttendance = {
  employee_id: string | null
  employee_name: string | null
  open_record: AttendanceRecord | null
  recent: AttendanceRecord[]
}
export type PunchResult = {
  action: 'check_in' | 'check_out'
  distance_m: number
  site_name: string
  record: AttendanceRecord
}
export type Position2D = { latitude: string; longitude: string; accuracy_m?: string }

export const loadWorkSites = () => get<WorkSite[]>('/work-sites')
export const createWorkSite = (body: WorkSiteInput) => send<WorkSite>('POST', '/work-sites', body)
export const updateWorkSite = (id: string, body: WorkSiteInput) =>
  send<WorkSite>('PATCH', `/work-sites/${id}`, body)
export const rotateSiteQr = (id: string) => send<WorkSite>('POST', `/work-sites/${id}/rotate-qr`)
export const loadDaily = (
  day: string,
  departmentId: string,
  status: AttendanceStatus | '',
  q: string,
) =>
  get<DailyAttendance>('/attendance/daily', { date: day, department_id: departmentId, status, q })
export const loadMyAttendance = () => get<MyAttendance>('/attendance/me')
export const punch = (qrToken: string, at: Position2D) =>
  send<PunchResult>('POST', '/attendance/punch', { qr_token: qrToken, ...at })
export const addManualAttendance = (body: {
  employee_id: string
  work_site_id?: string
  check_in_at: string
  check_out_at?: string
  reason: string
}) => send<AttendanceRecord>('POST', '/attendance/manual', body)
export const addManualAttendanceBulk = (body: {
  employee_ids: string[]
  work_site_id?: string
  check_in_at: string
  check_out_at?: string
  reason: string
}) => send<AttendanceRecord[]>('POST', '/attendance/manual/bulk', body)
export const loadRecords = (day: string, employeeId = '') =>
  walkPages((limit, offset) =>
    get<{ items: AttendanceRecord[]; total: number }>('/attendance/records', {
      from: day,
      to: day,
      employee_id: employeeId,
      limit,
      offset,
    }),
  )
export const correctAttendance = (
  id: string,
  body: { check_in_at?: string; check_out_at?: string; reason: string },
) => send<AttendanceRecord>('PATCH', `/attendance/records/${id}`, body)

// --- biometrics --------------------------------------------------------------------------------

export type Device = {
  id: string
  work_site_id: string
  work_site_name: string
  name: string
  vendor: string | null
  serial_number: string
  status: 'active' | 'disabled'
  key_last4: string
  last_seen_at: string | null
  online: boolean
  enrolled: number
}
export type DeviceWithKey = Device & { api_key: string }
export type Enrolment = {
  id: string
  device_id: string
  employee_id: string
  employee_code: string
  employee_name: string
  device_user_code: string
  enrolled_at: string
}

export const loadDevices = () => get<Device[]>('/biometric/devices')
export const createDevice = (body: {
  work_site_id: string
  name: string
  vendor?: string
  serial_number: string
}) => send<DeviceWithKey>('POST', '/biometric/devices', body)
export const updateDevice = (
  id: string,
  body: {
    name?: string
    vendor?: string | null
    work_site_id?: string
    status?: 'active' | 'disabled'
  },
) => send<Device>('PATCH', `/biometric/devices/${id}`, body)
export const rotateDeviceKey = (id: string) =>
  send<DeviceWithKey>('POST', `/biometric/devices/${id}/rotate-key`)
export const loadEnrolments = (deviceId: string) =>
  get<Enrolment[]>(`/biometric/devices/${deviceId}/enrolments`)
export const enrol = (body: { device_id: string; employee_id: string; device_user_code: string }) =>
  send<Enrolment>('POST', '/biometric/enrolments', body)
export const removeEnrolment = (id: string) =>
  authedFetch<void>(`/hrms/biometric/enrolments/${id}`, { method: 'DELETE' })

// --- dashboard ---------------------------------------------------------------------------------

export type CountBy = { label: string; count: number }
export type HrmsDashboard = {
  as_of: string
  headcount: number
  active: number
  on_notice: number
  exited_this_month: number
  by_department: CountBy[]
  by_kind: CountBy[]
  by_type: CountBy[]
  attendance: DailySummary
  attendance_trend: { date: string; present: number }[]
  attendance_trend_detail?: { date: string; present: number; absent: number; on_leave: number }[]
  open_positions: number
  open_vacancies: number
  in_pipeline: number
  pipeline: CountBy[]
  devices_active: number
  devices_offline: number
  enrolled: number
  employees_without_login: number
  on_leave_today?: number
  site_workforce?: number
  attendance_exceptions?: number
  project_workforce?: CountBy[]
  recent_hires: {
    id: string
    employee_code: string
    full_name: string
    designation: string | null
    department_name: string | null
    joined_on: string
  }[]
}

export const loadDashboard = () => get<HrmsDashboard>('/dashboard')
