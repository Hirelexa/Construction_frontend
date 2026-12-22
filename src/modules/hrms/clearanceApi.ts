import { authedFetch } from '@shared/auth/authedFetch'
import { fetchEveryPage } from '@shared/api/pagination'
import { loadWorkSites } from './api'
import { loadSiteAttendanceOptions, loadSiteScope } from './portals/site/api'
import { localDate } from './portals/site/today'

/** Safety clearances, QR gate passes and daily zone checklists (spec 5.7, 5.14, SITE-011/013). */

export type InductionStatus = 'pending' | 'passed' | 'expired'
export type MedicalFitness = 'pending' | 'fit' | 'unfit' | 'expired'
export type DocumentCompliance = 'missing' | 'expired' | 'pending' | 'compliant'
export type GatePassStatus = 'active' | 'suspended' | 'expired' | 'revoked'
export type ChecklistStatus = 'pass' | 'action_required'

type Page<T> = { items: T[]; total: number; limit: number; offset: number }
/** ``total`` counts the rows listed; ``deployed`` and ``cleared`` count everyone in view. */
export type ClearancePage = Page<Clearance> & { deployed: number; cleared: number }

export type Clearance = {
  worker_id: string
  worker_code: string
  worker_name: string
  contractor_id: string
  contractor_name: string | null
  project_id: string
  project_name: string | null
  document_compliance: DocumentCompliance
  induction_status: InductionStatus
  induction_date: string | null
  medical_fitness: MedicalFitness
  medical_valid_to: string | null
  ppe_issued: boolean
  ppe_items: string[]
  ppe_issued_at: string | null
  verified_by: string | null
  verified_at: string | null
  readiness: 'cleared' | 'warning'
  warnings: string[]
  gate_pass: {
    id: string
    pass_number: string
    valid_from: string
    valid_to: string
    status: GatePassStatus
  } | null
}

export type ClearanceUpdate = {
  project_id: string
  induction_status?: InductionStatus
  induction_date?: string | null
  medical_fitness?: MedicalFitness
  medical_valid_to?: string | null
  ppe_issued?: boolean
  ppe_items?: string[]
}

export type GatePass = {
  id: string
  pass_number: string
  qr_token: string
  worker_id: string
  worker_code: string
  worker_name: string
  contractor_id: string
  contractor_name: string | null
  trade_name: string | null
  project_id: string
  project_name: string | null
  work_site_id: string | null
  work_site_name: string | null
  valid_from: string
  valid_to: string
  status: GatePassStatus
  issued_by: string | null
  created_at: string
  revoked_at: string | null
  revoke_reason: string | null
  readiness: 'cleared' | 'warning'
  warnings: string[]
}

export type GatePassCreate = {
  worker_id: string
  project_id: string
  work_site_id?: string | null
  valid_from?: string | null
  valid_to: string
}

export type ChecklistItem = {
  item: string
  status: 'pass' | 'fail'
  owner?: string | null
  corrective_action?: string | null
}

export type Checklist = {
  id: string
  project_id: string
  project_name: string | null
  work_site_id: string
  work_site_name: string | null
  location_id: string | null
  location_label: string | null
  check_date: string
  checklist_title: string
  items: ChecklistItem[]
  overall_status: ChecklistStatus
  failed_items: number
  submitted_by: string | null
  submitted_by_name: string | null
  created_at: string
}

export type ChecklistCreate = {
  project_id: string
  work_site_id: string
  location_id?: string | null
  check_date: string
  checklist_title: string
  items: ChecklistItem[]
}

const query = (params: Record<string, string | number | boolean | null | undefined>) => {
  const q = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') q.set(key, String(value))
  }
  const text = q.toString()
  return text ? `?${text}` : ''
}

// ---- clearances ---------------------------------------------------------------------------------

export const loadReadiness = (filters: {
  project_id?: string
  contractor_id?: string
  only_warnings?: boolean
  q?: string
}) => fetchEveryPage<ClearancePage>(`/hrms/workforce/clearances${query({ ...filters })}`)

export const loadClearance = (workerId: string, projectId?: string) =>
  authedFetch<Clearance>(
    `/hrms/workforce/workers/${workerId}/clearance${query({ project_id: projectId })}`,
  )

export const saveClearance = (workerId: string, body: ClearanceUpdate) =>
  authedFetch<Clearance>(`/hrms/workforce/workers/${workerId}/clearance`, { method: 'PUT', body })

// ---- gate passes --------------------------------------------------------------------------------

export const loadGatePasses = (filters: {
  project_id?: string
  worker_id?: string
  pass_status?: GatePassStatus | ''
  q?: string
}) => fetchEveryPage<Page<GatePass>>(`/hrms/workforce/gate-passes${query({ ...filters })}`)

export const issueGatePass = (body: GatePassCreate) =>
  authedFetch<GatePass>('/hrms/workforce/gate-passes', { method: 'POST', body })

export const revokeGatePass = (id: string, reason: string) =>
  authedFetch<GatePass>(`/hrms/workforce/gate-passes/${id}/revoke`, {
    method: 'POST',
    body: { reason },
  })

export const scanGatePass = (token: string) =>
  authedFetch<GatePass>(`/hrms/workforce/gate-passes/scan/${encodeURIComponent(token)}`)

export const loadContractorGatePasses = (passStatus?: GatePassStatus | '') =>
  fetchEveryPage<Page<GatePass>>(
    `/hrms/contractor/gate-passes${query({ pass_status: passStatus })}`,
  )

export const loadContractorClearances = () =>
  fetchEveryPage<ClearancePage>(`/hrms/contractor/clearances${query({})}`)

// ---- zone checklists ----------------------------------------------------------------------------

export const loadChecklists = (filters: {
  project_id?: string
  work_site_id?: string
  overall_status?: ChecklistStatus | ''
  date_from?: string
  date_to?: string
}) => fetchEveryPage<Page<Checklist>>(`/hrms/safety/checklists${query({ ...filters })}`)

export const submitChecklist = (body: ChecklistCreate) =>
  authedFetch<Checklist>('/hrms/safety/checklists', { method: 'POST', body })

/** A site the person may inspect, with its project. */
export type InspectableSite = {
  id: string
  name: string
  project_id: string
  project_name: string
}

/**
 * The sites a checklist can be filed for. HR reads every work site; a site manager reads the sites
 * of the projects they are assigned to.
 */
export async function loadInspectableSites(siteManager: boolean): Promise<InspectableSite[]> {
  if (!siteManager) {
    const sites = await loadWorkSites()
    return sites
      .filter((s) => s.is_active)
      .map((s) => ({
        id: s.id,
        name: s.name,
        project_id: s.project_id,
        project_name: s.project_name,
      }))
  }
  const scope = await loadSiteScope()
  const projects = new Map(scope.assignments.map((a) => [a.project_id, a]))
  const result: InspectableSite[] = []
  for (const assignment of projects.values()) {
    const options = await loadSiteAttendanceOptions(assignment.project_id, localDate())
    const allowed = scope.assignments.filter((a) => a.project_id === assignment.project_id)
    const wholeProject = allowed.some((a) => a.site_id === null)
    for (const site of options.sites) {
      if (wholeProject || allowed.some((a) => a.site_id === site.id)) {
        result.push({
          id: site.id,
          name: site.name,
          project_id: assignment.project_id,
          project_name: assignment.project_name,
        })
      }
    }
  }
  return result
}

/** The towers, floors and zones of a site, for the checklist's location picker. */
export async function loadSiteLocations(
  site: InspectableSite,
  siteManager: boolean,
): Promise<{ id: string; label: string }[]> {
  if (siteManager) {
    const options = await loadSiteAttendanceOptions(site.project_id, localDate(), site.id)
    return options.locations
  }
  try {
    const rows = await authedFetch<
      { id: string; tower: string | null; floor: string | null; zone: string | null }[]
    >(`/hrms/site/locations${query({ work_site_id: site.id })}`)
    return rows.map((r) => ({
      id: r.id,
      label: [r.tower, r.floor, r.zone].filter(Boolean).join(' / '),
    }))
  } catch {
    // Locations are optional: a checklist can cover the whole site.
    return []
  }
}

// ---- labels -------------------------------------------------------------------------------------

const WARNING_LABELS: Record<string, string> = {
  documents_missing: 'No documents',
  documents_pending: 'Documents awaiting HR',
  documents_expired: 'Document expired',
  induction_pending: 'Induction pending',
  induction_expired: 'Induction expired',
  medical_pending: 'Medical pending',
  medical_unfit: 'Medically unfit',
  medical_expired: 'Medical expired',
  ppe_not_issued: 'PPE not issued',
}

export const warningLabel = (code: string) => WARNING_LABELS[code] ?? code.replace(/_/g, ' ')

export const PPE_OPTIONS = [
  'Helmet',
  'Safety shoes',
  'Reflective vest',
  'Gloves',
  'Safety goggles',
  'Full-body harness',
  'Ear protection',
  'Dust mask',
] as const

/** The URL a gate pass QR code opens: the gate's check screen. */
export const gatePassUrl = (token: string) =>
  `${window.location.origin}/hrms/gate-pass/${encodeURIComponent(token)}`
