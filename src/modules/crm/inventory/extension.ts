/**
 * The Inventory pages added to the overview: the flat list with its filters, export and labels, the
 * car parking list with allotment and import, and the construction milestones of a tower.
 * Money and areas arrive as strings, so nothing is rounded on the wire.
 */
import { authedFetch } from '@shared/auth/authedFetch'

type Param = [string, string | number | boolean | readonly (string | number)[] | null | undefined]

function query(params: Param[]): string {
  const search = new URLSearchParams()
  for (const [key, value] of params) {
    if (value === undefined || value === null || value === '') continue
    if (Array.isArray(value)) value.forEach((v: string | number) => search.append(key, String(v)))
    else search.append(key, String(value))
  }
  const text = search.toString()
  return text ? `?${text}` : ''
}

const base = (projectId: string) => `/projects/${projectId}`

// --- the flat list -------------------------------------------------------------------------------

export type FlatRow = {
  id: string
  number: string
  tower_id: string
  tower_name: string
  unit_type_id: string
  unit_type_name: string
  bedrooms: number | null
  floor: number
  facing: string
  status: 'not_released' | 'open' | 'hold' | 'booked' | 'registered'
  saleable_area: string
  version: number
  labels: string[]
  is_mortgaged: boolean
  is_corner: boolean
  ready_to_move_in: boolean
  corpus_fund: string | null
  maintenance_deposit: string | null
  /** The Agreement of Sale's area statement (sq ft) and undivided land share (sq yds). */
  balcony_area?: string | null
  walls_area?: string | null
  common_area?: string | null
  land_share?: string | null
  /** Whose share the flat is under the development agreement. */
  allocation?: 'landowner' | 'developer' | null
  north: string | null
  south: string | null
  east: string | null
  west: string | null
  associate_name: string | null
}

export type FlatFilters = {
  q: string
  towerId: string
  floor: string
  facing: string
  /** Unit types that have this many bedrooms (the BHK filter). */
  typeIds: string[]
  areaMin: string
  areaMax: string
  status: string
  label: string
  mortgaged: '' | 'yes' | 'no'
}

const flatParams = (f: FlatFilters): Param[] => [
  ['q', f.q.trim()],
  ['tower_id', f.towerId ? [f.towerId] : undefined],
  ['floor', f.floor ? [Number(f.floor)] : undefined],
  ['facing', f.facing ? [f.facing] : undefined],
  ['unit_type_id', f.typeIds],
  ['area_min', f.areaMin.trim()],
  ['area_max', f.areaMax.trim()],
  ['status', f.status ? [f.status] : undefined],
  ['label', f.label ? [f.label] : undefined],
  ['mortgaged', f.mortgaged === '' ? undefined : f.mortgaged === 'yes'],
]

export const listFlats = (projectId: string, f: FlatFilters, page: number, rows: number) =>
  authedFetch<{ items: FlatRow[]; total: number }>(
    `${base(projectId)}/units${query([
      ['view', 'full'],
      ...flatParams(f),
      ['limit', rows],
      ['offset', (page - 1) * rows],
    ])}`,
  )

export const flatTotals = (projectId: string, f: FlatFilters) =>
  authedFetch<{ total: number; saleable_area: string }>(
    `${base(projectId)}/units/stats${query([['group_by', 'status'], ...flatParams(f)])}`,
  )

export const exportFlats = (projectId: string, f: FlatFilters) =>
  authedFetch<Blob>(`${base(projectId)}/units/export${query(flatParams(f))}`, {
    responseAs: 'blob',
  })

export type FlatDetailsBody = {
  labels?: string[]
  is_mortgaged?: boolean
  is_corner?: boolean
  ready_to_move_in?: boolean
  corpus_fund?: string | null
  maintenance_deposit?: string | null
  balcony_area?: string | null
  walls_area?: string | null
  common_area?: string | null
  land_share?: string | null
  allocation?: 'landowner' | 'developer' | null
  north?: string | null
  south?: string | null
  east?: string | null
  west?: string | null
}

export const saveFlatDetails = (projectId: string, unitId: string, body: FlatDetailsBody) =>
  authedFetch(`${base(projectId)}/units/${unitId}/details`, { method: 'PATCH', body })

export const bulkLabels = (projectId: string, ids: string[], add: string[], remove: string[]) =>
  authedFetch<{ changed: number }>(`${base(projectId)}/units/bulk-labels`, {
    method: 'POST',
    body: { ids, add, remove },
  })

export type Structure = {
  towers: { id: string; name: string; floors: number; parking_levels?: number }[]
  unit_types: { id: string; name: string; bedrooms: number | null }[]
  parking_areas: { id: string; name: string }[]
  parking_prices?: { id: string; code: string; price: string; sort_order: number }[]
}

export const loadStructure = (projectId: string) =>
  authedFetch<Structure>(`${base(projectId)}/structure`)

// --- the parking price list: one price for each package (B1, B1+B2, B2+B2 ...) -----------------

export type ParkingPrice = { id: string; code: string; price: string; sort_order: number }

export const createParkingPrice = (projectId: string, code: string, price: string) =>
  authedFetch<ParkingPrice>(`${base(projectId)}/parking-prices`, {
    method: 'POST',
    body: { code, price },
  })

export const updateParkingPrice = (projectId: string, id: string, price: string) =>
  authedFetch<ParkingPrice>(`${base(projectId)}/parking-prices/${id}`, {
    method: 'PATCH',
    body: { price },
  })

/** Bring a tower's parking up to this many car bays on each level, B1 first. Only ever adds. */
export const setTowerParking = (projectId: string, towerId: string, levels: number[]) =>
  authedFetch<{ tower: { id: string; parking_levels: number }; bays_added: number }>(
    `${base(projectId)}/towers/${towerId}/parking`,
    { method: 'PUT', body: { levels } },
  )

export const deleteParkingPrice = (projectId: string, id: string) =>
  authedFetch(`${base(projectId)}/parking-prices/${id}`, { method: 'DELETE' })

// --- car parking ---------------------------------------------------------------------------------

export type Bay = {
  id: string
  area_id: string
  area_name: string
  bay_number: number
  vehicle_type: 'car' | 'bike'
  floor: number | null
  status: 'free' | 'allotted' | 'separate_sale'
  unit_id: string | null
  unit_number: string | null
  version: number
}

export type BayFilters = { vehicleType: string; floor: string; status: string }

export const listBays = (projectId: string, f: BayFilters, page: number, rows: number) =>
  authedFetch<{ items: Bay[]; total: number }>(
    `${base(projectId)}/parking-slots${query([
      ['vehicle_type', f.vehicleType],
      ['floor', f.floor ? [Number(f.floor)] : undefined],
      ['status', f.status],
      ['limit', rows],
      ['offset', (page - 1) * rows],
    ])}`,
  )

export const allotBay = (projectId: string, bay: Bay, unitId: string) =>
  authedFetch(`${base(projectId)}/parking-slots/${bay.id}`, {
    method: 'PATCH',
    body: { version: bay.version, status: 'allotted', unit_id: unitId },
  })

export type ImportReport = {
  ok: boolean
  dry_run: boolean
  created: number
  updated: number
  unchanged: number
  errors: { row: number; message: string }[]
  skipped: { row: number; message: string }[]
  /** What the import worked out or will create, for a person to check. */
  notes?: { row: number; message: string }[]
}

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

/**
 * Send an Excel (.xlsx) or CSV file of flats: the app's own columns or a price sheet. A dry run
 * checks every row and writes nothing. ``baseRate`` is the basic price per sq ft where the
 * sheet's column is empty; ``createMissing`` creates the towers and unit types it needs.
 */
export const importFlats = (
  projectId: string,
  file: File,
  o: { dryRun: boolean; baseRate?: string; createMissing: boolean },
) =>
  authedFetch<ImportReport>(
    `${base(projectId)}/inventory/import${query([
      ['kind', 'units'],
      ['dry_run', o.dryRun],
      ['create_missing', o.createMissing],
      ['default_base_rate', o.baseRate],
    ])}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': file.name.toLowerCase().endsWith('.xlsx') ? XLSX_TYPE : 'text/csv',
      },
      body: file,
    },
  )

/** Send a CSV of parking bays. A dry run checks every row and writes nothing. */
export const importParking = (projectId: string, file: File, dryRun: boolean) =>
  authedFetch<ImportReport>(
    `${base(projectId)}/inventory/import${query([
      ['kind', 'parking'],
      ['dry_run', dryRun],
    ])}`,
    { method: 'POST', headers: { 'Content-Type': 'text/csv' }, body: file },
  )

export type FlatPick = { id: string; number: string }

export const listFlatNumbers = async (projectId: string): Promise<FlatPick[]> => {
  const page = await authedFetch<{ items: FlatPick[] }>(
    `${base(projectId)}/units${query([
      ['view', 'grid'],
      ['limit', 1000],
    ])}`,
  )
  return page.items.map((u) => ({ id: u.id, number: u.number }))
}

// --- construction milestones ---------------------------------------------------------------------

export type MilestoneStatus = 'yet_to_start' | 'in_progress' | 'completed'

export type Milestone = {
  id: string
  tower_id: string
  seq: number
  name: string
  status: MilestoneStatus
  completed_at: string | null
  locked: boolean
  opens_after: string | null
}

export type MilestoneReport = {
  progress: {
    total: number
    completed: number
    in_progress: number
    yet_to_start: number
    percent: number
    last_completed: string | null
    in_progress_name: string | null
    up_next: string | null
  }
  items: Milestone[]
}

export const listMilestones = (projectId: string, towerId: string) =>
  authedFetch<MilestoneReport>(`${base(projectId)}/milestones${query([['tower_id', towerId]])}`)

export const addMilestone = (projectId: string, towerId: string, name: string) =>
  authedFetch<MilestoneReport>(`${base(projectId)}/milestones`, {
    method: 'POST',
    body: { tower_id: towerId, name },
  })

export const moveMilestone = (projectId: string, id: string, status: MilestoneStatus) =>
  authedFetch<MilestoneReport>(`${base(projectId)}/milestones/${id}`, {
    method: 'PATCH',
    body: { status },
  })

// --- parking area & bay creation ----------------------------------------------------------------

export type ParkingAreaOut = {
  id: string
  name: string
  sort_order: number
}

export const createParkingArea = (projectId: string, body: { name: string; sort_order?: number }) =>
  authedFetch<ParkingAreaOut>(`${base(projectId)}/parking-areas`, {
    method: 'POST',
    body: { name: body.name, sort_order: body.sort_order ?? 0 },
  })

/** Say what a floor of a clubhouse or other building is. */
export const setFloorFacility = (
  projectId: string,
  towerId: string,
  floor: number,
  body: { name: string; kind: string; notes: string | null },
) => authedFetch(`${base(projectId)}/towers/${towerId}/floors/${floor}`, { method: 'PUT', body })

/** Take the name off a floor again. */
export const clearFloorFacility = (projectId: string, towerId: string, floor: number) =>
  authedFetch(`${base(projectId)}/towers/${towerId}/floors/${floor}`, { method: 'DELETE' })

/** Save how one basement level is drawn (bays per row, where the driveway runs). */
export const saveLevelLayout = (
  projectId: string,
  areaId: string,
  level: string,
  layout: { bays_per_row: number; driveway_after: number },
) =>
  authedFetch(`${base(projectId)}/parking-areas/${areaId}/levels/${level}/layout`, {
    method: 'PUT',
    body: layout,
  })

/** Add free bays at the end of one basement level. */
export const addLevelBays = (
  projectId: string,
  areaId: string,
  level: string,
  body: { count: number; vehicle_type: 'car' | 'bike' },
) =>
  authedFetch<{ added: number }>(
    `${base(projectId)}/parking-areas/${areaId}/levels/${level}/bays`,
    {
      method: 'POST',
      body,
    },
  )

/** Change what a bay is: car or bike, and its size (null clears it). */
export const saveBayDetails = (
  projectId: string,
  bayId: string,
  body: { version: number; vehicle_type?: 'car' | 'bike'; size_label?: string | null },
) =>
  authedFetch<{ version: number }>(`${base(projectId)}/parking-slots/${bayId}/details`, {
    method: 'PATCH',
    body,
  })

/** Free a bay, or offer it for separate sale at a price. */
export const setBaySale = (
  projectId: string,
  bayId: string,
  body:
    | { version: number; status: 'free' }
    | { version: number; status: 'separate_sale'; sale_price: string },
) =>
  authedFetch<{ version: number }>(`${base(projectId)}/parking-slots/${bayId}`, {
    method: 'PATCH',
    body,
  })

/** Remove a free bay. */
export const removeBay = (projectId: string, bayId: string) =>
  authedFetch(`${base(projectId)}/parking-slots/${bayId}`, { method: 'DELETE' })

export const createParkingSlot = (
  projectId: string,
  body: {
    area_id: string
    bay_number: number
    vehicle_type: 'car' | 'bike'
    floor: number | null
    status: 'free' | 'separate_sale'
    sale_price: string | null
  },
) =>
  authedFetch(`${base(projectId)}/parking-slots`, {
    method: 'POST',
    body,
  })

// --- parking packages a flat can be booked with ------------------------------------------------

export type ParkingOption = {
  id: string
  code: string
  price: string
  /** False when a level the package names has fewer free bays than it needs. */
  available: boolean
  needs: { level: string; needed: number; free: number }[]
  /** Why it is unavailable ("B1: needs 2, 1 free"), or null. */
  reason: string | null
}

/** The project's packages for this flat, with what is free now in the flat's own tower. */
export const loadParkingOptions = (projectId: string, unitId: string) =>
  authedFetch<ParkingOption[]>(`${base(projectId)}/units/${unitId}/parking-options`)

// --- bays made from the number of flats ---------------------------------------------------------

export type BaysFromFlats = {
  bays_per_flat: number
  extra_percent: number
  levels?: number
  extra_price?: string
  preview?: boolean
}

export type BaysPlan = {
  tower: { id: string; parking_levels: number }
  flats: number
  levels: number
  included_wanted: number
  extra_wanted: number
  included_have: number
  extra_have: number
  included_added: number
  extra_added: number
  unpriced_levels: string[]
  applied: boolean
}

/** Size a tower's bays from its flats: some come with a flat, some are for sale. Only adds. */
export const setTowerBaysFromFlats = (projectId: string, towerId: string, body: BaysFromFlats) =>
  authedFetch<BaysPlan>(`${base(projectId)}/towers/${towerId}/parking-from-flats`, {
    method: 'POST',
    body,
  })

// --- the bays a flat can be booked with ---------------------------------------------------------

export type UnitBay = {
  id: string
  bay_number: number
  level_code: string
  floor: number | null
  vehicle_type: 'car' | 'bike'
  /** True for a bay offered for separate sale; false for one that comes with a flat. */
  for_sale: boolean
  /** What the bay adds to the price (decimal string): the common price, or its own. */
  charge: string
}

/** The free and for-sale bays in the flat's own tower, each with what it would cost. */
export const loadUnitBays = (projectId: string, unitId: string) =>
  authedFetch<UnitBay[]>(`${base(projectId)}/units/${unitId}/parking-bays`)
