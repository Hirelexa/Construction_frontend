import { authedFetch } from '@shared/auth/authedFetch'

type Status = 'draft' | 'under_review' | 'approved'

/** What the specifications still lack, as the server works it out from what is recorded. */
export type SpecCoverage = {
  groups: number
  groups_without_items: string[]
  items: number
  items_without_mapping: number
  /** The first few of them. */
  unmapped_items: { code: string; name: string; spec_group: string }[]
  mappings_without_grade: number
  packages: {
    unit_type_id: string
    name: string
    flats: number
    specification_package: string | null
    configuration_status: Status | null
  }[]
  flats_without_package: number
}

export type ScheduleRoomCheck = 'no_rooms' | 'no_carpet' | 'ok' | 'over' | 'short'

/** Each flat type's rooms and openings, and the openings the project needs in all. */
export type ScheduleCheck = {
  rows: {
    unit_type_id: string
    name: string
    flats: number
    planned_units: number | null
    configuration_status: Status | null
    rooms: number
    /** Sq ft, as text. */
    rooms_sqft: string | null
    avg_carpet_sqft: string | null
    room_check: ScheduleRoomCheck
    openings: number
    ready: boolean
  }[]
  openings: { opening_type: 'door' | 'window' | 'ventilator'; kinds: number; quantity: number }[]
  total_openings: number
  flats_without_configuration: number
}

export const loadSpecCoverage = (projectId: string): Promise<SpecCoverage> =>
  authedFetch<SpecCoverage>(`/projects/${projectId}/specification-coverage`)

export const loadScheduleCheck = (projectId: string): Promise<ScheduleCheck> =>
  authedFetch<ScheduleCheck>(`/projects/${projectId}/schedule-check`)

/** Whether the plan and the design are settled enough to release the flats for sale. */
export type SalesReadiness = {
  ready: boolean
  checks: { key: string; label: string; passed: boolean; detail: string }[]
  /** True when the project holds the release of flats back until it is ready. */
  block_release: boolean
}

export const loadSalesReadiness = (projectId: string): Promise<SalesReadiness> =>
  authedFetch<SalesReadiness>(`/projects/${projectId}/sales-readiness`)

/** Hold the release of flats for sale back until the design is ready, or stop holding it back. */
export const saveDesignSettings = (
  projectId: string,
  blockRelease: boolean,
): Promise<SalesReadiness> =>
  authedFetch<SalesReadiness>(`/projects/${projectId}/design-settings`, {
    method: 'PUT',
    body: { block_release: blockRelease },
  })

/** The revisions and statuses a design deliverable has had, newest first. */
export type DeliverableRevision = {
  id: string
  revision: string | null
  status: 'draft' | 'under_review' | 'approved'
  changed_by_name: string | null
  created_at: string
}

export const loadRevisions = (
  projectId: string,
  deliverableId: string,
): Promise<DeliverableRevision[]> =>
  authedFetch<DeliverableRevision[]>(
    `/projects/${projectId}/design-deliverables/${deliverableId}/revisions`,
  )
