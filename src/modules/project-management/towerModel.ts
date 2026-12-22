import type { Tower } from './managementApi'

/** What a floor of a building is used for; it decides its colour in the 3D view. */
export type FloorKind =
  'basement' | 'podium' | 'commercial' | 'service' | 'refuge' | 'residential' | 'amenity'

export const FLOOR_LABEL: Record<FloorKind, string> = {
  basement: 'Basement',
  podium: 'Podium',
  commercial: 'Commercial',
  service: 'Service',
  refuge: 'Refuge',
  residential: 'Residential',
  amenity: 'Clubhouse / other',
}

export const FLOOR_COLOR: Record<FloorKind, string> = {
  basement: '#8b93a1',
  podium: '#a58b6a',
  commercial: '#d6a24a',
  service: '#6f7f95',
  refuge: '#3f9d86',
  residential: '#c9d5e6',
  amenity: '#9b8ad1',
}

/** Metres, used where a tower has no floor-to-floor height set. */
export const DEFAULT_FLOOR_HEIGHT = 3
const BASEMENT_HEIGHT = 3.2
const GAP = 12

export type Level = {
  kind: FloorKind
  /** Floor number, 1 for the ground floor up; 0 for a basement. */
  floor: number
  /** Basement number (B1 is the highest), 0 for a floor above the ground. */
  basement: number
  /** Metres from the ground to the bottom of the floor; below zero for a basement. */
  y: number
  height: number
}

export type Building = {
  id: string
  name: string
  kind: Tower['kind']
  phase: string | null
  approved: boolean
  floors: number
  basements: number
  levels: Level[]
  /** Centre of the building on the ground, in metres. */
  x: number
  z: number
  /** Degrees clockwise seen from above: 0, 90, 180 or 270. */
  rotation: number
  /** True when the building has a place on the site plan; otherwise the grid placed it. */
  placed: boolean
  width: number
  depth: number
  /** Metres above the ground. */
  height: number
  /** True when no floor height was set, so the standard one was used. */
  assumedHeight: boolean
  /** True when the footprint comes from a floor area entered in Floor configuration. */
  measured: boolean
}

/** A road laid flat on the ground: both ends in metres, and its width. */
export type Road = {
  id: string
  name: string
  x1: number
  z1: number
  x2: number
  z2: number
  width: number
}

/** The wall round the project or an amenity, flat on the ground: the corners in metres (x, z). */
export type Shape = {
  id: string
  kind: 'boundary' | 'amenity'
  category: string
  name: string
  points: [number, number][]
}

export type TowerModel = {
  buildings: Building[]
  roads: Road[]
  shapes: Shape[]
  width: number
  depth: number
  height: number
  assumedHeights: boolean
  /** True when at least one footprint is drawn at its real floor area. */
  measured: boolean
}

/**
 * The use of each floor of a building, from the lowest up. The counts are the ones set for the
 * tower; where the special floors sit is schematic: podium and commercial floors at the base,
 * service floors at the top, refuge floors spread evenly through what is left.
 */
export function floorKinds(
  t: Pick<
    Tower,
    'floors' | 'kind' | 'podium_levels' | 'commercial_floors' | 'service_floors' | 'refuge_floors'
  >,
): FloorKind[] {
  const n = t.floors
  if (t.kind !== 'tower') return Array<FloorKind>(n).fill('amenity')
  const kinds = Array<FloorKind>(n).fill('residential')
  let bottom = 0
  const fromBottom = (count: number, kind: FloorKind) => {
    for (let c = 0; c < count && bottom < n; c++) kinds[bottom++] = kind
  }
  fromBottom(t.podium_levels, 'podium')
  fromBottom(t.commercial_floors, 'commercial')
  let top = n - 1
  for (let c = 0; c < t.service_floors && top >= bottom; c++) kinds[top--] = 'service'
  const free: number[] = []
  for (let i = bottom; i <= top; i++) free.push(i)
  if (t.refuge_floors >= free.length) {
    for (const i of free) kinds[i] = 'refuge'
  } else {
    for (let k = 1; k <= t.refuge_floors; k++) {
      kinds[free[Math.floor((k * free.length) / (t.refuge_floors + 1))]] = 'refuge'
    }
  }
  return kinds
}

function floorHeight(t: Tower): { metres: number; assumed: boolean } {
  const set = Number(t.floor_height_m)
  if (t.floor_height_m !== null && set > 0) return { metres: set, assumed: false }
  const whole = Number(t.building_height_m)
  if (t.building_height_m !== null && whole > 0 && t.floors > 0) {
    return { metres: whole / t.floors, assumed: false }
  }
  return { metres: DEFAULT_FLOOR_HEIGHT, assumed: true }
}

const FOOTPRINT: Record<Tower['kind'], readonly [width: number, depth: number]> = {
  tower: [20, 20],
  clubhouse: [28, 16],
  other: [22, 16],
}

/** A footprint at the real floor area, keeping the proportions of the standard one. */
function footprint(kind: Tower['kind'], area: number | undefined): [number, number, boolean] {
  const [w, d] = FOOTPRINT[kind]
  if (area === undefined || !(area > 0)) return [w, d, false]
  const ratio = w / d
  const clamp = (n: number) => Math.min(Math.max(n, 8), 80)
  return [clamp(Math.sqrt(area * ratio)), clamp(Math.sqrt(area / ratio)), true]
}

/**
 * Lays the buildings of a project out in rows on the ground, ready for the 3D view. `plates` has
 * the floor area in square metres of a building where it is known (from Floor configuration);
 * such a building is drawn at that size, the others at a standard one.
 */
export function buildModel(
  towers: readonly Tower[],
  plates: ReadonlyMap<string, number> = new Map(),
  siteRoads: readonly {
    id: string
    name: string
    x1_m: string
    y1_m: string
    x2_m: string
    y2_m: string
    width_m: string
  }[] = [],
  siteShapes: readonly {
    id: string
    kind: 'boundary' | 'amenity'
    category: string
    name: string
    points: readonly (readonly [string, string])[]
  }[] = [],
): TowerModel {
  const shapes = siteShapes.map((s): Shape => ({
    id: s.id,
    kind: s.kind,
    category: s.category,
    name: s.name,
    points: s.points.map(([x, z]): [number, number] => [Number(x), Number(z)]),
  }))
  const roads = siteRoads.map((r): Road => ({
    id: r.id,
    name: r.name,
    x1: Number(r.x1_m),
    z1: Number(r.y1_m),
    x2: Number(r.x2_m),
    z2: Number(r.y2_m),
    width: Number(r.width_m),
  }))
  const sorted = [...towers].sort(
    (a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name),
  )
  const sizes = sorted.map((t) => footprint(t.kind, plates.get(t.id)))
  const columns = Math.max(1, Math.min(sorted.length, 4))
  const cellW = Math.max(0, ...sizes.map((z) => z[0])) + GAP
  const cellD = Math.max(0, ...sizes.map((z) => z[1])) + GAP
  const rows = Math.ceil(sorted.length / columns)

  const buildings = sorted.map((t, i): Building => {
    const { metres, assumed } = floorHeight(t)
    const levels: Level[] = []
    for (let b = t.parking_levels; b >= 1; b--) {
      levels.push({
        kind: 'basement',
        floor: 0,
        basement: b,
        y: -b * BASEMENT_HEIGHT,
        height: BASEMENT_HEIGHT,
      })
    }
    floorKinds(t).forEach((kind, f) =>
      levels.push({ kind, floor: f + 1, basement: 0, y: f * metres, height: metres }),
    )
    const [width, depth, measured] = sizes[i]
    const placed = t.site_x_m != null && t.site_y_m != null
    return {
      measured,
      id: t.id,
      name: t.name,
      kind: t.kind,
      phase: t.phase,
      approved: t.design_status === 'approved',
      floors: t.floors,
      basements: t.parking_levels,
      levels,
      x: placed ? Number(t.site_x_m) : ((i % columns) - (columns - 1) / 2) * cellW,
      z: placed ? Number(t.site_y_m) : (Math.floor(i / columns) - (rows - 1) / 2) * cellD,
      rotation: placed ? (t.site_rotation ?? 0) : 0,
      placed,
      width,
      depth,
      height: t.floors * metres,
      assumedHeight: assumed,
    }
  })

  // The ground the buildings cover, so the camera is framed on a site plan as well as on the grid.
  const reach = (pick: (b: Building) => number, size: (b: Building) => number): number =>
    2 * Math.max(0, ...buildings.map((b) => Math.abs(pick(b)) + size(b) / 2)) + GAP
  const across = (b: Building) => (b.rotation % 180 === 0 ? b.width : b.depth)
  const down = (b: Building) => (b.rotation % 180 === 0 ? b.depth : b.width)
  // The camera frames the buildings only: a long road running off the site must not shrink them.
  return {
    buildings,
    roads,
    shapes,
    width: Math.max(
      columns * cellW,
      reach((b) => b.x, across),
    ),
    depth: Math.max(
      rows * cellD,
      reach((b) => b.z, down),
    ),
    height: Math.max(0, ...buildings.map((b) => b.height)),
    assumedHeights: buildings.some((b) => b.assumedHeight),
    measured: buildings.some((b) => b.measured),
  }
}

/** What the 3D view colours the floors by. */
export type ViewBy = 'use' | 'design' | 'sales'

export const VIEW_BY_LABEL: Record<ViewBy, string> = {
  use: 'Floor use',
  design: 'Design status',
  sales: 'Sales',
}

export const DESIGN_COLOR = { draft: '#e5b54a', approved: '#4caf8a' } as const
/** A floor with no flats, in the Sales view. */
export const NO_FLATS_COLOR = '#d3d8e2'

/** The colour of one flat in the Sales view, by where it stands in the sale. */
export const FLAT_COLOR: Record<string, string> = {
  open: '#a6dcb8',
  not_released: '#cfd4de',
  hold: '#f0c987',
  booked: '#6c93ea',
  registered: '#2f4fb3',
}
export const FLAT_STATUS_LABEL: Record<string, string> = {
  open: 'Open',
  not_released: 'Not released',
  hold: 'On hold',
  booked: 'Booked',
  registered: 'Registered',
}

export type Flat = {
  id: string
  number: string
  status: string
  type: string
  facing: string
  /** Saleable area in square feet. */
  saleable: number
  price: number
}

/** The flats on each floor of each building, left to right, keyed `towerId:floor`. */
export type FloorFlats = ReadonlyMap<string, readonly Flat[]>

export function flatsByFloor(
  units: readonly {
    id: string
    number: string
    towerId: string
    floor: number
    position: number
    status: string
    type: string
    facing: string
    saleable: number
    price: number
  }[],
): FloorFlats {
  const map = new Map<string, (Flat & { position: number })[]>()
  for (const u of units) {
    const key = `${u.towerId}:${u.floor}`
    const row = map.get(key) ?? []
    row.push({
      id: u.id,
      number: u.number,
      status: u.status,
      type: u.type,
      facing: u.facing,
      saleable: u.saleable,
      price: u.price,
      position: u.position,
    })
    map.set(key, row)
  }
  for (const row of map.values()) row.sort((a, b) => a.position - b.position)
  return map
}

/** Every flat of a building. */
export function flatsOfBuilding(buildingId: string, flats: FloorFlats | undefined): Flat[] {
  const all: Flat[] = []
  for (const [key, row] of flats ?? []) if (key.startsWith(`${buildingId}:`)) all.push(...row)
  return all
}

/** The flat with this number or id on a floor, if there is one. */
export function findFlat(
  flats: FloorFlats | undefined,
  buildingId: string,
  floor: number,
  id: string,
): Flat | undefined {
  return flats?.get(`${buildingId}:${floor}`)?.find((f) => f.id === id)
}

/** How many flats a building has in all. */
export function flatsIn(buildingId: string, flats: FloorFlats | undefined): number {
  let n = 0
  for (const [key, row] of flats ?? []) if (key.startsWith(`${buildingId}:`)) n += row.length
  return n
}

/** "2 booked, 1 open": the flats of a floor by status, in the order of the sale. */
export function statusSummary(row: readonly Flat[]): string {
  return Object.keys(FLAT_STATUS_LABEL)
    .map((status) => [status, row.filter((f) => f.status === status).length] as const)
    .filter(([, count]) => count > 0)
    .map(([status, count]) => `${count} ${FLAT_STATUS_LABEL[status].toLowerCase()}`)
    .join(', ')
}

/** "4 flats" or "1 flat". */
export const flatsText = (n: number): string => `${n} ${n === 1 ? 'flat' : 'flats'}`

/**
 * The colour of each block drawn for one floor of a building in the chosen view: one block per flat
 * where the flats are known, otherwise one for the whole floor. Basements keep their own colour.
 */
export function blockColors(
  building: Pick<Building, 'id' | 'approved'>,
  level: Level,
  by: ViewBy,
  flats?: FloorFlats,
): string[] {
  const row = level.floor > 0 ? (flats?.get(`${building.id}:${level.floor}`) ?? []) : []
  const one = (color: string) => (row.length > 0 ? row.map(() => color) : [color])
  if (level.kind === 'basement' || by === 'use') return one(FLOOR_COLOR[level.kind])
  if (by === 'design') return one(building.approved ? DESIGN_COLOR.approved : DESIGN_COLOR.draft)
  return row.length > 0 ? row.map((f) => FLAT_COLOR[f.status] ?? NO_FLATS_COLOR) : [NO_FLATS_COLOR]
}

/**
 * The floor area each building is drawn at: the typical residential floor, the middle of the
 * residential floors that have an area. A building with no residential floor entered falls back to
 * its largest floor. Keyed by building id.
 */
export function typicalFloorAreas(rows: readonly Record<string, unknown>[]): Map<string, number> {
  const residential = new Map<string, number[]>()
  const largest = new Map<string, number>()
  for (const row of rows) {
    const area = Number(row.area_sqm)
    if (!(area > 0)) continue
    const id = String(row.tower_id)
    largest.set(id, Math.max(largest.get(id) ?? 0, area))
    if (row.floor_type === 'residential')
      residential.set(id, [...(residential.get(id) ?? []), area])
  }
  const result = new Map<string, number>()
  for (const [id, top] of largest) {
    const areas = (residential.get(id) ?? []).sort((a, b) => a - b)
    const middle = Math.floor(areas.length / 2)
    result.set(
      id,
      areas.length === 0
        ? top
        : areas.length % 2 === 1
          ? areas[middle]
          : (areas[middle - 1] + areas[middle]) / 2,
    )
  }
  return result
}

/** Where one flat sits on the floor plate, as fractions of the plate: its centre and its size. */
export type FlatCell = { x: number; z: number; w: number; d: number; row: 'front' | 'back' }

/**
 * How the flats of a floor are laid out on its plate, left to right, front to back. One to three
 * flats stand side by side in a row. Four or more are split over two rows, so each is close to a
 * square (four flats make a 2 × 2 grid) and every flat has a wall on the outside, to read and to
 * click. When the count is odd the front row takes the extra flat. Fractions run from -0.5 (left,
 * back) to 0.5 (right, front) and add up to the whole plate.
 */
export function flatLayout(count: number): FlatCell[] {
  if (count <= 0) return []
  if (count <= 3) {
    return Array.from({ length: count }, (_, k) => ({
      x: (k + 0.5) / count - 0.5,
      z: 0,
      w: 1 / count,
      d: 1,
      row: 'front' as const,
    }))
  }
  const front = Math.ceil(count / 2)
  const back = count - front
  return Array.from({ length: count }, (_, k) => {
    const inFront = k < front
    const perRow = inFront ? front : back
    const at = inFront ? k : k - front
    return {
      x: (at + 0.5) / perRow - 0.5,
      z: inFront ? 0.25 : -0.25,
      w: 1 / perRow,
      d: 0.5,
      row: inFront ? ('front' as const) : ('back' as const),
    }
  })
}
