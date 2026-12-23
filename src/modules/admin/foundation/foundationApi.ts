/**
 * The Project foundation pages (`/projects/{id}/general` and the rest). Reading and saving are for
 * `roles:manage` only; the server enforces it, the screens only follow it.
 */
import { authedFetch } from '@shared/auth/authedFetch'
import { PAGE_SIZE } from '@shared/api/pagination'
import type { ProjectStatus } from '@shared/projects/projectsApi'

export type ImageKind = 'logo' | 'cover'

export type GeneralInfo = {
  id: string
  /** The number in the project's "PRJ-0001" id. */
  project_number: number
  code: string
  name: string
  status: ProjectStatus
  legal_name: string | null
  company: string | null
  business_unit: string | null
  project_type: string | null
  development_model: string | null
  description: string | null
  country: string | null
  state: string | null
  district: string | null
  city: string | null
  locality: string | null
  pin_code: string | null
  /** A decimal, sent by the server as text. */
  latitude: string | null
  longitude: string | null
  address: string | null
  /** `YYYY-MM-DD` */
  planned_start_date: string | null
  planned_completion_date: string | null
  actual_start_date: string | null
  measurement_system: string | null
  financial_year: string | null
  logo_version: number | null
  cover_version: number | null
  /** The fields marked * that are still empty; none means the page is complete. */
  missing: string[]
  updated_at: string
}

/** What a save may send: text fields as typed (empty clears), everything else as chosen. */
export type GeneralInput = Partial<
  Pick<
    GeneralInfo,
    | 'name'
    | 'status'
    | 'legal_name'
    | 'company'
    | 'business_unit'
    | 'project_type'
    | 'development_model'
    | 'description'
    | 'country'
    | 'state'
    | 'district'
    | 'city'
    | 'locality'
    | 'pin_code'
    | 'latitude'
    | 'longitude'
    | 'address'
    | 'planned_start_date'
    | 'planned_completion_date'
    | 'actual_start_date'
    | 'measurement_system'
    | 'financial_year'
  >
>

export const projectCode = (number: number): string => `PRJ-${String(number).padStart(4, '0')}`

export const loadGeneral = (projectId: string): Promise<GeneralInfo> =>
  authedFetch<GeneralInfo>(`/projects/${projectId}/general`)

/** Empty text and empty dates are sent as `null`, which clears the field. */
export function saveGeneral(projectId: string, input: GeneralInput): Promise<GeneralInfo> {
  const body: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) continue
    if (typeof value === 'string') {
      const text = value.trim()
      body[key] = text === '' && key !== 'name' ? null : text
    } else {
      body[key] = value
    }
  }
  return authedFetch<GeneralInfo>(`/projects/${projectId}/general`, { method: 'PATCH', body })
}

const UPLOAD_TIMEOUT_MS = 60_000

export function uploadImage(projectId: string, kind: ImageKind, file: File): Promise<GeneralInfo> {
  const body = new FormData()
  body.append('file', file)
  return authedFetch<GeneralInfo>(`/projects/${projectId}/media/${kind}`, {
    method: 'PUT',
    body,
    timeoutMs: UPLOAD_TIMEOUT_MS,
  })
}

export const removeImage = (projectId: string, kind: ImageKind): Promise<GeneralInfo> =>
  authedFetch<GeneralInfo>(`/projects/${projectId}/media/${kind}`, { method: 'DELETE' })

/** The image's bytes. `GET` needs the Authorization header, so an `<img src>` cannot load it. */
export const loadImage = (projectId: string, kind: ImageKind, version: number): Promise<Blob> =>
  authedFetch<Blob>(`/projects/${projectId}/media/${kind}?v=${version}`, { responseAs: 'blob' })

/** What the organization's other projects already use, offered as suggestions. */
export type GeneralOptions = { companies: string[]; business_units: string[] }

export const loadGeneralOptions = (): Promise<GeneralOptions> =>
  authedFetch<GeneralOptions>('/projects/general-options')

// --- The registers (land, legal, approvals) and the page summary -------------------------------

export type PageStatus = 'not_started' | 'in_progress' | 'complete'

export const STATUS_WORDS: Record<PageStatus, string> = {
  complete: 'Complete',
  in_progress: 'In progress',
  not_started: 'Not started',
}

export type FoundationSummary = {
  general: { status: PageStatus; missing: string[] }
  land: {
    status: PageStatus
    parcels: number
    total_area_sqm: string
    developable_sqm: string
    owners: number
    ownership_groups: number
    landowner_share_percent: string | null
    total_units: number
    landowner_units: number | null
    developer_units: number | null
    unreconciled_parcels: number
  }
  legal: {
    status: PageStatus
    records: number
    verified: number
    under_review: number
    open_observations: number
    open_risks: number
  }
  approvals: {
    status: PageStatus
    applicable: number
    approved: number
    under_review: number
    pending: number
    percent_complete: number
  }
  area: {
    status: PageStatus
    towers: number
    approved_towers: number
    floors: number
    flats: number
    land_area_sqm: string
    statement_rows: number
    approved_rows: number
    residential_floors: number
    built_up_sqm: string
    floor_rows: number
    approved_floor_rows: number
    /** The proposed figure of the area line called Gross plot area, if there is one. */
    gross_plot_sqm: string | null
    /** The building approvals this project needs, and how many are approved. */
    building_approvals: number
    building_approvals_approved: number
  }
  design: {
    status: PageStatus
    deliverables: number
    approved_deliverables: number
    open_deliverables: number
    streams: number
    freezes: number
    approved_freezes: number
    unit_types: number
    flats: number
  }
  specifications: {
    status: PageStatus
    groups: number
    items: number
    approved_items: number
    items_for_review: number
    mappings: number
    linked_mappings: number
  }
  schedules: {
    status: PageStatus
    unit_types: number
    unit_types_with_rooms: number
    rooms: number
    approved_rooms: number
    openings: number
    approved_openings: number
    configurations: number
    approved_configurations: number
    mapped_flats: number
    flats: number
  }
  team: {
    status: PageStatus
    roles: number
    required_roles: number
    /** The required roles that an active person holds. */
    filled_roles: number
    /** The names of the required roles nobody holds. */
    vacant_roles: string[]
    members: number
    active_members: number
    responsibilities: number
    /** Lines of the matrix whose Responsible or Accountable role is vacant. */
    pending_responsibilities: number
    /** Employees allocated above 100% across all their projects. */
    over_allocated: number
  }
}

export const loadSummary = (projectId: string): Promise<FoundationSummary> =>
  authedFetch<FoundationSummary>(`/projects/${projectId}/foundation-summary`)

/** A saved record as the server returns it: its id, its code (`LP-001`) and its fields. */
export type Row = { id: string; code?: string } & Record<string, unknown>

export type RegisterPage = { items: Row[]; total: number; limit: number; offset: number }

export type RegisterQuery = { q?: string; status?: string; parcel_id?: string }

const queryString = (params: Record<string, string | number | undefined>): string => {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value))
  }
  const text = search.toString()
  return text ? `?${text}` : ''
}

export const loadRegister = (
  projectId: string,
  path: string,
  query: RegisterQuery,
  limit: number,
  offset: number,
): Promise<RegisterPage> =>
  authedFetch<RegisterPage>(
    `/projects/${projectId}/${path}${queryString({ ...query, limit, offset })}`,
  )

/** Every record of a register, all pages (for a drop-down or an export). */
export async function loadAllRows(
  projectId: string,
  path: string,
  query: RegisterQuery = {},
): Promise<Row[]> {
  const rows: Row[] = []
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const page = await loadRegister(projectId, path, query, PAGE_SIZE, offset)
    rows.push(...page.items)
    if (rows.length >= page.total || page.items.length === 0) return rows
  }
}

export const addRow = (
  projectId: string,
  path: string,
  body: Record<string, unknown>,
): Promise<Row> => authedFetch<Row>(`/projects/${projectId}/${path}`, { method: 'POST', body })

export const replaceRow = (
  projectId: string,
  path: string,
  id: string,
  body: Record<string, unknown>,
): Promise<Row> => authedFetch<Row>(`/projects/${projectId}/${path}/${id}`, { method: 'PUT', body })

export const removeRow = (projectId: string, path: string, id: string): Promise<void> =>
  authedFetch<void>(`/projects/${projectId}/${path}/${id}`, { method: 'DELETE' })

export const loadAllocation = (
  projectId: string,
): Promise<{ landowner_share_percent: string } | null> =>
  authedFetch(`/projects/${projectId}/land-allocation`)

export const saveAllocation = (
  projectId: string,
  share: string,
): Promise<{ landowner_share_percent: string }> =>
  authedFetch(`/projects/${projectId}/land-allocation`, {
    method: 'PUT',
    body: { landowner_share_percent: share },
  })

export type GeneratedFloors = { created: number; skipped: number; rows: Row[] }

/** Give a building a record for each floor from its design; floors already there stay as they are. */
export const generateFloors = (projectId: string, towerId: string): Promise<GeneratedFloors> =>
  authedFetch<GeneratedFloors>(`/projects/${projectId}/floor-configuration/generate`, {
    method: 'POST',
    body: { tower_id: towerId },
  })

/**
 * The organization's active employees, for the drop-down that picks who holds a role. The HRMS
 * keeps the employee record; the team only points at it.
 */
export async function loadEmployeeOptions(): Promise<Row[]> {
  type EmployeeItem = {
    id: string
    employee_code: string
    full_name: string
    designation?: string | null
    department_name?: string | null
  }
  const rows: Row[] = []
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const page = await authedFetch<{ items: EmployeeItem[]; total: number }>(
      `/hrms/employees${queryString({ status: 'active', limit: PAGE_SIZE, offset })}`,
    )
    rows.push(...page.items.map((e) => ({ ...e })))
    if (rows.length >= page.total || page.items.length === 0) return rows
  }
}

// --- the uploaded file of a record (a design deliverable, a legal record or a statutory approval) ---

const documentPath = (projectId: string, path: string, id: string): string =>
  `/projects/${projectId}/${path}/${id}/document`

export function uploadRecordDocument(
  projectId: string,
  path: string,
  id: string,
  file: File,
): Promise<Row> {
  const body = new FormData()
  body.append('file', file)
  return authedFetch<Row>(documentPath(projectId, path, id), {
    method: 'POST',
    body,
    timeoutMs: UPLOAD_TIMEOUT_MS,
  })
}

export const removeRecordDocument = (projectId: string, path: string, id: string): Promise<Row> =>
  authedFetch<Row>(documentPath(projectId, path, id), { method: 'DELETE' })

/** The file's bytes: the request needs the sign-in, so a plain link cannot load it. */
export const loadRecordDocument = (projectId: string, path: string, id: string): Promise<Blob> =>
  authedFetch<Blob>(documentPath(projectId, path, id), { responseAs: 'blob' })
