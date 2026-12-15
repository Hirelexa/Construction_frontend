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
  towers: { id: string; name: string; floors: number }[]
  unit_types: { id: string; name: string; bedrooms: number | null }[]
  parking_areas: { id: string; name: string }[]
}

export const loadStructure = (projectId: string) =>
  authedFetch<Structure>(`${base(projectId)}/structure`)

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

export const createParkingArea = (
  projectId: string,
  body: { name: string; sort_order?: number },
) =>
  authedFetch<ParkingAreaOut>(`${base(projectId)}/parking-areas`, {
    method: 'POST',
    body: { name: body.name, sort_order: body.sort_order ?? 0 },
  })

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
