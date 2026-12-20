/**
 * Property Inventory (Project Setup → Planning & Commercial). One inventory serves Project Setup
 * and CRM: the units come from the inventory APIs, the generation batches from the planning
 * register `inventory-batches`. Everything is under `/projects/{projectId}`.
 */
import { authedFetch } from '@shared/auth/authedFetch'

export type Option = readonly [value: string, label: string]

export const labelOf = (options: readonly Option[], value: string | null | undefined): string =>
  options.find(([v]) => v === value)?.[1] ?? (value || '—')

export type UnitStatus = 'not_released' | 'open' | 'hold' | 'booked' | 'registered'
export type Allocation = 'developer' | 'landowner' | 'other'
export type MortgageState = 'clear' | 'mortgaged' | 'release_pending'
export type ConstructionStatus = 'not_started' | 'in_progress' | 'complete'
export type SalesState = 'available' | 'blocked' | 'booked' | 'reserved'

export const ALLOCATION: readonly Option[] = [
  ['developer', 'Developer'],
  ['landowner', 'Landowner'],
  ['other', 'Other'],
]
export const MORTGAGE: readonly Option[] = [
  ['clear', 'Clear'],
  ['mortgaged', 'Mortgaged'],
  ['release_pending', 'Release pending'],
]
export const CONSTRUCTION: readonly Option[] = [
  ['not_started', 'Not started'],
  ['in_progress', 'In progress'],
  ['complete', 'Complete'],
]
export const SALES: readonly Option[] = [
  ['available', 'Available'],
  ['booked', 'Booked'],
  ['reserved', 'Reserved'],
  ['blocked', 'Blocked'],
]
export const BATCH_STATUS: readonly Option[] = [
  ['draft', 'Draft'],
  ['under_review', 'Under review'],
  ['approved', 'Approved'],
  ['superseded', 'Superseded'],
]

export type Tower = { id: string; name: string; floors: number; kind: string; sort_order: number }
export type Structure = { towers: Tower[]; unit_types: { id: string; name: string }[] }

/** `view=grid`: what the matrix needs. */
export type GridUnit = {
  id: string
  number: string
  tower_id: string
  unit_type_id: string
  floor: number
  position: number
  status: UnitStatus
  allocation: Allocation | null
  is_mortgaged: boolean
  inventory_number: number
}

/** `view=full` and `GET /units/{id}`. */
export type Unit = GridUnit & {
  tower_name: string
  unit_type_name: string
  carpet_area: string
  saleable_area: string
  version: number
  plan_reference: string | null
  baseline_version: string | null
  parking_label: string | null
  construction_status: ConstructionStatus
  mortgage_state: MortgageState
  sales_state: SalesState
}

export type Page<T> = { items: T[]; total: number; limit: number; offset: number }

export type Batch = {
  id: string
  number: number
  code: string
  scope_label: string
  tower_ids: string[]
  floor_from: number | null
  floor_to: number | null
  source_baseline: string
  configuration_version: string | null
  baseline_version: string
  unit_count: number
  pending_checks: number
  validation_result: { check: string; passed: boolean; detail: string }[]
  validated_at: string | null
  validation_notes: string | null
  status: string
}

export type BatchInput = {
  scope_label: string
  tower_ids: string[]
  floor_from: number | null
  floor_to: number | null
  source_baseline: string
  configuration_version: string | null
  baseline_version: string
  validation_notes: string | null
  status: string
}

export type PageStatus = 'not_started' | 'in_progress' | 'complete'

const base = (projectId: string) => `/projects/${projectId}`

export const unitCode = (n: number): string => `UNIT-${String(n).padStart(3, '0')}`

export function query(params: Record<string, string | number | boolean | undefined>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value))
  }
  const text = search.toString()
  return text ? `?${text}` : ''
}

export const loadStructure = (projectId: string): Promise<Structure> =>
  authedFetch<Structure>(`${base(projectId)}/structure`)

export const loadTowerGrid = (projectId: string, towerId: string): Promise<Page<GridUnit>> =>
  authedFetch<Page<GridUnit>>(
    `${base(projectId)}/units${query({ view: 'grid', tower_id: towerId, limit: 1000 })}`,
  )

export type UnitFilters = {
  q?: string
  sales_state?: string
  allocation?: string
  mortgage_state?: string
  construction_status?: string
}

export const loadUnits = (
  projectId: string,
  filters: UnitFilters,
  limit: number,
  offset: number,
): Promise<Page<Unit>> =>
  authedFetch<Page<Unit>>(
    `${base(projectId)}/units${query({ view: 'full', ...filters, limit, offset })}`,
  )

export const loadUnit = (projectId: string, unitId: string): Promise<Unit> =>
  authedFetch<Unit>(`${base(projectId)}/units/${unitId}`)

export type UnitEdit = {
  version: number
  allocation?: Allocation | null
  plan_reference?: string | null
  carpet_area?: string
  saleable_area?: string
}

/** A partial edit; a stale `version` is a 409, and a booked unit cannot be changed. */
export const updateUnit = (projectId: string, unitId: string, body: UnitEdit): Promise<Unit> =>
  authedFetch<Unit>(`${base(projectId)}/units/${unitId}`, { method: 'PATCH', body })

/** Unit counts: the total and one row per allocation (`developer`, `landowner`, …). */
export type Stats = { total: number; rows: { key: string; label: string; count: number }[] }

const towerParams = (towerIds: readonly string[]): string =>
  towerIds.map((id) => `&tower_id=${encodeURIComponent(id)}`).join('')

/** Counted over the given towers only (the residential towers, not parking blocks). */
export const loadAllocationStats = (
  projectId: string,
  towerIds: readonly string[],
): Promise<Stats> =>
  authedFetch<Stats>(`${base(projectId)}/units/stats?group_by=allocation${towerParams(towerIds)}`)

export const countMortgaged = async (
  projectId: string,
  towerIds: readonly string[],
): Promise<number> =>
  (
    await authedFetch<Page<GridUnit>>(
      `${base(projectId)}/units?view=grid&mortgaged=true&limit=1${towerParams(towerIds)}`,
    )
  ).total

export type OwnershipAllocation = { owner_type: string; share_percent: string; status: string }

export const loadOwnershipAllocations = (projectId: string): Promise<Page<OwnershipAllocation>> =>
  authedFetch<Page<OwnershipAllocation>>(
    `${base(projectId)}/ownership-allocations${query({ limit: 100 })}`,
  )

export const loadSummaryStatus = async (projectId: string): Promise<PageStatus> =>
  (
    await authedFetch<{ property_inventory: { status: PageStatus } }>(
      `${base(projectId)}/planning-summary`,
    )
  ).property_inventory.status

/** One page of the generation batches; the status filter goes out as `status`, like the foundation. */
export const loadBatches = (
  projectId: string,
  text: string,
  status: string,
  limit: number,
  offset: number,
): Promise<Page<Batch>> =>
  authedFetch<Page<Batch>>(
    `${base(projectId)}/inventory-batches${query({ q: text, status, limit, offset })}`,
  )

export const addBatch = (projectId: string, body: BatchInput): Promise<Batch> =>
  authedFetch<Batch>(`${base(projectId)}/inventory-batches`, { method: 'POST', body })

export const replaceBatch = (projectId: string, id: string, body: BatchInput): Promise<Batch> =>
  authedFetch<Batch>(`${base(projectId)}/inventory-batches/${id}`, { method: 'PUT', body })

export const removeBatch = (projectId: string, id: string): Promise<void> =>
  authedFetch<void>(`${base(projectId)}/inventory-batches/${id}`, { method: 'DELETE' })

export const validateBatch = (projectId: string, id: string): Promise<Batch> =>
  authedFetch<Batch>(`${base(projectId)}/inventory-batches/${id}/validate`, { method: 'POST' })
