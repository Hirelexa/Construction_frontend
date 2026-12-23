/**
 * The Inventory page's connection to the backend (`/projects/{id}/...`, see the backend's
 * docs/INVENTORY_REQUIREMENTS.md). Money and areas arrive as strings so nothing is rounded on the
 * wire; they are turned into numbers here, once, for display only. The server computes every price.
 */
import { allPages, findProjectId } from '@shared/api/projects'
import { authedFetch } from '@shared/auth/authedFetch'
import type { UnitStatus } from '@shared/data/types'

export type ApiTower = {
  id: string
  name: string
  floors: number
  /** A tower of flats, or a clubhouse or other building with no flats. Missing: a tower. */
  kind?: 'tower' | 'clubhouse' | 'other'
  /** Basement levels B1 .. Bn under the tower. */
  parking_levels?: number
  sort_order: number
}
export type ApiUnitType = { id: string; name: string; bedrooms: number | null; sort_order: number }
/** How one basement level is drawn: bays fill rows of this length, with a driveway between. */
export type LevelLayout = { bays_per_row: number; driveway_after: number }
export type ApiArea = {
  id: string
  name: string
  tower_id?: string | null
  sort_order: number
  /** By level code ("B1"); a level with no entry is drawn in two rows round a driveway. */
  layout?: Record<string, LevelLayout>
}
/** A parking package the project sells (B1, B1+B2 ...) and its price, a string with 2 decimals. */
export type ApiParkingPrice = { id: string; code: string; price: string; sort_order: number }
/** The bays on one basement level of a tower, by status. */
export type ApiParkingLevel = {
  area_id: string
  tower_id: string | null
  level_code: string
  total: number
  free: number
  allotted: number
  separate_sale: number
}
/** What one floor of a clubhouse or other building is. */
export type ApiFloorFacility = {
  tower_id: string
  floor: number
  name: string
  kind: string
  notes: string | null
}

export type ApiStructure = {
  towers: ApiTower[]
  unit_types: ApiUnitType[]
  parking_areas: ApiArea[]
  parking_prices?: ApiParkingPrice[]
  parking_summary?: ApiParkingLevel[]
  floor_facilities?: ApiFloorFacility[]
  site_roads?: ApiSiteRoad[]
  site_shapes?: ApiSiteShape[]
}

/** The boundary wall or an amenity drawn on the site plan; the corners are [x, y] metres, as text. */
export type ApiSiteShape = {
  id: string
  kind: 'boundary' | 'amenity'
  category: string
  name: string
  points: [string, string][]
}

/** A named road on the site plan; coordinates are metres from the middle of the site, as text. */
export type ApiSiteRoad = {
  id: string
  name: string
  x1_m: string
  y1_m: string
  x2_m: string
  y2_m: string
  width_m: string
}

type ApiUnitGrid = {
  id: string
  number: string
  tower_id: string
  unit_type_id: string
  floor: number
  position: number
  facing: string
  status: UnitStatus
  saleable_area: string
  price: string
}
type ApiUnitFull = ApiUnitGrid & {
  tower_name: string
  unit_type_name: string
  view_label: string | null
  carpet_area: string
  base_rate: string
  floor_rise_amount: string
  view_charge_amount: string
  additional_price_amount?: string
  additional_price_reason?: string | null
  version: number
}
type ApiSlot = {
  id: string
  area_id: string
  area_name: string
  bay_number: number
  vehicle_type?: 'car' | 'bike'
  level_code?: string
  size_label?: string | null
  status: 'free' | 'allotted' | 'separate_sale'
  unit_id: string | null
  unit_number: string | null
  sale_price: string | null
  version: number
}
type ApiUnitDetail = ApiUnitFull & {
  price_breakup: {
    base: string
    floor_rise: string
    view_charge: string
    additional_price?: string
    additional_price_reason?: string | null
    total: string
  }
  parking_slots: ApiSlot[]
  hold: { id: string; held_by_label: string; note: string | null; expires_at: string } | null
  server_time: string
}
type ApiStats = { total: number; rows: { key: string; label: string; count: number }[] }
type ApiTransition = {
  action: string
  changed: number
  skipped: number
  skipped_units: { id: string; number: string | null; reason: string }[]
}

/** A flat as the grid, the list and the selection panel need it. */
export type Unit = {
  id: string
  number: string
  towerId: string
  typeId: string
  type: string
  floor: number
  position: number
  facing: string
  status: UnitStatus
  saleable: number
  price: number
}

export type Slot = {
  id: string
  areaId: string
  area: string
  bay: number
  /** The basement level the bay is on: B1, B2 ... */
  level: string
  vehicle: 'car' | 'bike'
  size: string | null
  status: ApiSlot['status']
  unitId: string | null
  unitNumber: string | null
  price: string | null
  version: number
}

export type UnitDetail = {
  version?: number
  carpet: number
  saleable: number
  rate: number
  view: string | null
  breakup: {
    base: number
    floorRise: number
    viewCharge: number
    additionalPrice?: number
    additionalPriceReason?: string | null
    total: number
  }
  heldBy: string | null
  holdUntil: string | null
  parking: string[]
}

export type Inventory = {
  projectId: string
  structure: ApiStructure
  units: Unit[]
  slots: Slot[]
  /** Counts per status for the whole project, from the server's grouped query. */
  counts: Record<UnitStatus, number>
}

const num = (value: string): number => Number(value)

const EMPTY_COUNTS: Record<UnitStatus, number> = {
  not_released: 0,
  open: 0,
  hold: 0,
  booked: 0,
  registered: 0,
}

const mapGridUnit = (u: ApiUnitGrid, typeName: ReadonlyMap<string, string>): Unit => ({
  id: u.id,
  number: u.number,
  towerId: u.tower_id,
  typeId: u.unit_type_id,
  type: typeName.get(u.unit_type_id) ?? '',
  floor: u.floor,
  position: u.position,
  facing: u.facing,
  status: u.status,
  saleable: num(u.saleable_area),
  price: num(u.price),
})

export async function loadInventory(projectId: string): Promise<Inventory> {
  const base = `/projects/${projectId}`
  const [structure, grid, slots, stats] = await Promise.all([
    authedFetch<ApiStructure>(`${base}/structure`),
    allPages<ApiUnitGrid>(`${base}/units?view=grid`, 1000),
    allPages<ApiSlot>(`${base}/parking-slots`, 100),
    authedFetch<ApiStats>(`${base}/units/stats?group_by=status`),
  ])
  const typeName = new Map(structure.unit_types.map((t) => [t.id, t.name]))
  const counts = { ...EMPTY_COUNTS }
  for (const row of stats.rows) {
    if (row.key in counts) counts[row.key as UnitStatus] = row.count
  }
  return {
    projectId,
    structure,
    counts,
    units: grid.map((u) => mapGridUnit(u, typeName)),
    slots: slots.map(toSlot),
  }
}

export type UnitsPageQuery = {
  statuses: readonly UnitStatus[]
  typeIds: readonly string[]
  facings: readonly string[]
  page: number
  limit: number
  typeNames: ReadonlyMap<string, string>
}

/** Server-paged units slice for the Inventory List view, filtered by status, type and facing. */
export async function loadUnitsPage(
  projectId: string,
  opts: UnitsPageQuery,
): Promise<{ items: Unit[]; total: number }> {
  if (opts.statuses.length === 0 || opts.typeIds.length === 0 || opts.facings.length === 0) {
    return { items: [], total: 0 }
  }
  const params = new URLSearchParams({
    view: 'grid',
    limit: String(opts.limit),
    offset: String((opts.page - 1) * opts.limit),
  })
  for (const s of opts.statuses) params.append('status', s)
  for (const id of opts.typeIds) params.append('unit_type_id', id)
  for (const f of opts.facings) params.append('facing', f)
  const res = await authedFetch<{ items: ApiUnitGrid[]; total: number }>(
    `/projects/${projectId}/units?${params}`,
  )
  return { items: res.items.map((u) => mapGridUnit(u, opts.typeNames)), total: res.total }
}

const toSlot = (s: ApiSlot): Slot => ({
  id: s.id,
  areaId: s.area_id,
  area: s.area_name,
  bay: s.bay_number,
  level: s.level_code ?? 'B1',
  vehicle: s.vehicle_type ?? 'car',
  size: s.size_label ?? null,
  status: s.status,
  unitId: s.unit_id,
  unitNumber: s.unit_number,
  price: s.sale_price,
  version: s.version,
})

/**
 * The pricing facts of every flat, by id, from the full list (100 flats a request). Enough to fill
 * the side panel the moment a flat is hovered; the hold and the parking come with the flat's own
 * detail. The base is worked out the way the server does: saleable area x base rate, to the paisa.
 */
export async function loadUnitFacts(projectId: string): Promise<Map<string, UnitDetail>> {
  const units = await allPages<ApiUnitFull>(`/projects/${projectId}/units?view=full`, 100)
  return new Map(
    units.map((u) => [
      u.id,
      {
        version: u.version,
        carpet: num(u.carpet_area),
        saleable: num(u.saleable_area),
        rate: num(u.base_rate),
        view: u.view_label,
        breakup: {
          base: Math.round(num(u.saleable_area) * num(u.base_rate) * 100) / 100,
          floorRise: num(u.floor_rise_amount),
          viewCharge: num(u.view_charge_amount),
          additionalPrice: num(u.additional_price_amount ?? '0'),
          additionalPriceReason: u.additional_price_reason ?? null,
          total: num(u.price),
        },
        heldBy: null,
        holdUntil: null,
        parking: [],
      },
    ]),
  )
}

export async function loadUnitDetail(projectId: string, unitId: string): Promise<UnitDetail> {
  const d = await authedFetch<ApiUnitDetail>(`/projects/${projectId}/units/${unitId}`)
  return {
    version: d.version,
    carpet: num(d.carpet_area),
    saleable: num(d.saleable_area),
    rate: num(d.base_rate),
    view: d.view_label,
    breakup: {
      base: num(d.price_breakup.base),
      floorRise: num(d.price_breakup.floor_rise),
      viewCharge: num(d.price_breakup.view_charge),
      additionalPrice: num(d.price_breakup.additional_price ?? '0'),
      additionalPriceReason: d.price_breakup.additional_price_reason ?? null,
      total: num(d.price_breakup.total),
    },
    heldBy: d.hold?.held_by_label ?? null,
    holdUntil: d.hold?.expires_at ?? null,
    parking: d.parking_slots.map((s) => `${s.area_name} · bay ${s.bay_number}`),
  }
}

export async function updateUnitAdditionalPrice(
  projectId: string,
  unitId: string,
  version: number,
  amount: string,
  reason: string | null,
): Promise<void> {
  await authedFetch(`/projects/${projectId}/units/${unitId}`, {
    method: 'PATCH',
    body: {
      version,
      additional_price_amount: amount,
      additional_price_reason: reason,
    },
  })
}

export type PriceRow = {
  key: string
  tower: string
  type: string
  count: number
  saleable: number
  rateFrom: number
  rateTo: number
  from: number
  to: number
}

/** The price list: every flat's full pricing, grouped by tower and type. */
export async function loadPriceList(projectId: string, towers: ApiTower[]): Promise<PriceRow[]> {
  const units = await allPages<ApiUnitFull>(`/projects/${projectId}/units?view=full`, 100)
  const order = new Map(towers.map((t, i) => [t.id, i]))
  const rows = new Map<string, PriceRow>()
  for (const u of units) {
    const key = `${u.tower_id}|${u.unit_type_id}`
    const price = num(u.price)
    const rate = num(u.base_rate)
    const row = rows.get(key)
    if (row) {
      row.count += 1
      row.rateFrom = Math.min(row.rateFrom, rate)
      row.rateTo = Math.max(row.rateTo, rate)
      row.from = Math.min(row.from, price)
      row.to = Math.max(row.to, price)
    } else {
      rows.set(key, {
        key,
        tower: u.tower_name,
        type: u.unit_type_name,
        count: 1,
        saleable: num(u.saleable_area),
        rateFrom: rate,
        rateTo: rate,
        from: price,
        to: price,
      })
    }
  }
  return [...rows.entries()]
    .sort(
      ([a], [b]) =>
        (order.get(a.split('|')[0]) ?? 0) - (order.get(b.split('|')[0]) ?? 0) || a.localeCompare(b),
    )
    .map(([, row]) => row)
}

export { findProjectId }

export type Action = 'open' | 'hold_back' | 'hold' | 'release' | 'extend'

export type TransitionOutcome = {
  changed: number
  skipped: number
  /** Why the first skipped flat could not move, when any were skipped. */
  firstReason: string | null
}

/** The only way to change a status. One flat or many go through the same server code. */
export async function transition(
  projectId: string,
  action: Action,
  target: { unitIds: string[] } | { status: UnitStatus[] },
): Promise<TransitionOutcome> {
  const body =
    'unitIds' in target
      ? { action, unit_ids: target.unitIds }
      : { action, filters: { status: target.status } }
  const result = await authedFetch<ApiTransition>(`/projects/${projectId}/units/transitions`, {
    method: 'POST',
    body,
  })
  return {
    changed: result.changed,
    skipped: result.skipped,
    firstReason: result.skipped_units[0]?.reason ?? null,
  }
}

/** What the booking of a flat sold for parking (the bays themselves come with the flat's detail). */
export type BookedParking = {
  type: string | null
  level: string | null
  size: string | null
  bays: number | null
  amount: number | null
}

/** The newest booking of a flat, for the parking it was sold with. */
export async function loadBookedParking(projectId: string, unitId: string): Promise<BookedParking> {
  const found = await authedFetch<{
    items: {
      parking_type: string | null
      parking_level: string | null
      parking_size: string | null
      parking_slots: number | null
      parking_amount: string
    }[]
  }>(`/projects/${projectId}/bookings?unit_id=${unitId}&limit=1`)
  const b = found.items[0]
  return {
    type: b?.parking_type ?? null,
    level: b?.parking_level ?? null,
    size: b?.parking_size ?? null,
    bays: b?.parking_slots ?? null,
    amount: b && b.parking_type ? Number(b.parking_amount) : null,
  }
}

/**
 * Cancel the booking on a flat. The booking is found from the flat, and its current version is read
 * first because the server wants the version the cancel is based on. The server frees the flat and
 * its parking and puts the lead's rating back; it refuses when money has been received.
 */
export async function cancelBookingOfUnit(
  projectId: string,
  unitId: string,
  reason: string,
): Promise<void> {
  const found = await authedFetch<{ items: { id: string }[] }>(
    `/projects/${projectId}/bookings?unit_id=${unitId}&status=booked&limit=1`,
  )
  const booking = found.items[0]
  if (!booking) throw new Error('This flat has no booking to cancel. Reload the page.')
  const current = await authedFetch<{ version: number }>(
    `/projects/${projectId}/bookings/${booking.id}`,
  )
  await authedFetch(`/projects/${projectId}/bookings/actions`, {
    method: 'POST',
    body: { action: 'cancel', booking_id: booking.id, version: current.version, reason },
  })
}
