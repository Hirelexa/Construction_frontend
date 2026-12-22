import type { Building } from './towerModel'

/** One building on the site plan, in metres from the middle of the site; y runs down the plan. */
export type Placement = {
  id: string
  name: string
  kind: Building['kind']
  /** The phase the building belongs to, shown on its card. */
  phase: string | null
  x: number
  y: number
  /** The footprint before turning. */
  w: number
  d: number
  /** Degrees clockwise: 0, 90, 180 or 270. */
  rotation: number
}

/** Buildings snap to this grid, in metres. */
export const SNAP = 5
/** The furthest a building may stand from the middle of the site, in metres. */
export const LIMIT = 2000

export const snap = (n: number): number => Math.round(n / SNAP) * SNAP

export const clampToSite = (n: number): number => Math.min(LIMIT, Math.max(-LIMIT, n))

/** The buildings as the 3D model has them now, as a plan to arrange. */
export const placementsOf = (buildings: readonly Building[]): Placement[] =>
  buildings.map((b) => ({
    id: b.id,
    name: b.name,
    kind: b.kind,
    phase: b.phase,
    x: b.x,
    y: b.z,
    w: b.width,
    d: b.depth,
    rotation: b.rotation,
  }))

/** Width and depth on the plan once the building is turned. */
export const turned = (p: Pick<Placement, 'w' | 'd' | 'rotation'>): [number, number] =>
  p.rotation % 180 === 0 ? [p.w, p.d] : [p.d, p.w]

/** The ground a building covers: left, right, top and bottom edges. */
export function boxOf(p: Placement): { l: number; r: number; t: number; b: number } {
  const [w, d] = turned(p)
  return { l: p.x - w / 2, r: p.x + w / 2, t: p.y - d / 2, b: p.y + d / 2 }
}

/** The buildings that stand on one another (edges touching is fine). */
export function overlapping(placements: readonly Placement[]): Set<string> {
  const clash = new Set<string>()
  const boxes = placements.map((p) => ({ id: p.id, ...boxOf(p) }))
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]
      const b = boxes[j]
      if (a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b) {
        clash.add(a.id)
        clash.add(b.id)
      }
    }
  }
  return clash
}

/** A straight, named road across or down the site, in metres; one axis stays the same. */
export type RoadPlace = {
  id: string
  name: string
  x1: number
  y1: number
  x2: number
  y2: number
  width: number
}

/** The usual width of a road, in metres. */
export const ROAD_WIDTH = 6
/** The shortest a road may be made, in metres. */
export const MIN_ROAD = 10

export const isAcross = (r: Pick<RoadPlace, 'y1' | 'y2'>): boolean => r.y1 === r.y2

export const roadLength = (r: RoadPlace): number => Math.abs(r.x2 - r.x1) + Math.abs(r.y2 - r.y1)

/** The ground a road covers: left, right, top and bottom edges. */
export function roadBox(r: RoadPlace): { l: number; r: number; t: number; b: number } {
  const half = r.width / 2
  return isAcross(r)
    ? { l: Math.min(r.x1, r.x2), r: Math.max(r.x1, r.x2), t: r.y1 - half, b: r.y1 + half }
    : { l: r.x1 - half, r: r.x1 + half, t: Math.min(r.y1, r.y2), b: Math.max(r.y1, r.y2) }
}

/** A road moved by whole metres, both ends together. */
export const roadMoved = (r: RoadPlace, dx: number, dy: number): RoadPlace => ({
  ...r,
  x1: clampToSite(r.x1 + dx),
  x2: clampToSite(r.x2 + dx),
  y1: clampToSite(r.y1 + dy),
  y2: clampToSite(r.y2 + dy),
})

/** A road made longer (or shorter, with a negative amount) at its far end, never under MIN_ROAD. */
export function roadStretched(r: RoadPlace, by: number): RoadPlace {
  const length = Math.max(MIN_ROAD, Math.min(2 * LIMIT, roadLength(r) + by))
  return isAcross(r)
    ? { ...r, x2: clampToSite(r.x1 + length) }
    : { ...r, y2: clampToSite(r.y1 + length) }
}

/** A road turned a quarter about its middle: across becomes down and the other way round. */
export function roadTurned(r: RoadPlace): RoadPlace {
  const length = roadLength(r)
  const cx = (r.x1 + r.x2) / 2
  const cy = (r.y1 + r.y2) / 2
  return isAcross(r)
    ? { ...r, x1: cx, x2: cx, y1: clampToSite(cy - length / 2), y2: clampToSite(cy + length / 2) }
    : { ...r, y1: cy, y2: cy, x1: clampToSite(cx - length / 2), x2: clampToSite(cx + length / 2) }
}

/** The buildings standing on a road, and the roads with a building on them (roads may cross). */
export function onRoads(
  placements: readonly Placement[],
  roads: readonly RoadPlace[],
): { buildings: Set<string>; roads: Set<string> } {
  const found = { buildings: new Set<string>(), roads: new Set<string>() }
  for (const road of roads) {
    const a = roadBox(road)
    for (const p of placements) {
      const b = boxOf(p)
      if (a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b) {
        found.buildings.add(p.id)
        found.roads.add(road.id)
      }
    }
  }
  return found
}

// --- The boundary wall and the amenities ------------------------------------------------------

export type ShapeCategory = 'park' | 'court' | 'pool' | 'play' | 'parking' | 'utility' | 'other'

export const CATEGORIES: readonly {
  value: ShapeCategory
  label: string
  fill: string
  stroke: string
}[] = [
  { value: 'park', label: 'Park / garden', fill: '#cfe8c0', stroke: '#5f9a4f' },
  { value: 'court', label: 'Sports court', fill: '#f6dcbc', stroke: '#c9822f' },
  { value: 'pool', label: 'Swimming pool', fill: '#c0e4f6', stroke: '#3b8fc1' },
  { value: 'play', label: 'Play area', fill: '#fbe6ad', stroke: '#c29517' },
  { value: 'parking', label: 'Parking', fill: '#dde1e8', stroke: '#8f98ab' },
  {
    value: 'utility',
    label: 'Utility (tank, STP, transformer)',
    fill: '#e4dcf1',
    stroke: '#8567b3',
  },
  { value: 'other', label: 'Other', fill: '#ececec', stroke: '#8a8a8a' },
]

export const categoryOf = (value: string) =>
  CATEGORIES.find((c) => c.value === value) ?? CATEGORIES[CATEGORIES.length - 1]

/** The spaces to suggest when naming one; picking a name sets its kind too. */
export const SPACE_NAMES: readonly { name: string; category: ShapeCategory }[] = [
  { name: 'Park', category: 'park' },
  { name: 'Garden', category: 'park' },
  { name: 'Basketball court', category: 'court' },
  { name: 'Tennis court', category: 'court' },
  { name: 'Badminton court', category: 'court' },
  { name: 'Volleyball court', category: 'court' },
  { name: 'Pickleball court', category: 'court' },
  { name: 'Swimming pool', category: 'pool' },
  { name: 'Kids play area', category: 'play' },
  { name: 'Jogging track', category: 'play' },
  { name: 'Visitor parking', category: 'parking' },
  { name: 'Water tank', category: 'utility' },
  { name: 'STP', category: 'utility' },
  { name: 'Transformer yard', category: 'utility' },
]

/** The official size of a court, in metres, for the sports that have one. */
const STANDARD_SIZES: readonly { match: RegExp; label: string; w: number; d: number }[] = [
  { match: /basketball/i, label: 'Basketball court', w: 28, d: 15 },
  { match: /tennis/i, label: 'Tennis court', w: 23.77, d: 10.97 },
  { match: /badminton/i, label: 'Badminton court', w: 13.4, d: 6.1 },
  { match: /volleyball/i, label: 'Volleyball court', w: 18, d: 9 },
  { match: /pickleball/i, label: 'Pickleball court', w: 13.41, d: 6.1 },
]

export const standardSizeFor = (name: string) => STANDARD_SIZES.find((s) => s.match.test(name))

/** Corners are placed on a whole metre. */
export const snapCorner = (n: number): number => clampToSite(Math.round(n))

export type Corner = [number, number]

/** The wall round the project (one) or an amenity (any number), as drawn on the plan. */
export type ShapePlace = {
  id: string
  kind: 'boundary' | 'amenity'
  category: ShapeCategory
  name: string
  points: Corner[]
}

export const BOUNDARY_NAME = 'Site boundary'
export const MIN_SIDE = 1

const roundTo = (n: number, places: number): number => {
  const f = 10 ** places
  return Math.round(n * f) / f
}

/** The ground a shape covers, in square metres. */
export function shapeArea(points: readonly Corner[]): number {
  let sum = 0
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length]
    sum += p[0] * q[1] - q[0] * p[1]
  })
  return roundTo(Math.abs(sum) / 2, 2)
}

export const sideLength = (a: Corner, b: Corner): number =>
  roundTo(Math.hypot(b[0] - a[0], b[1] - a[1]), 2)

export const shapePerimeter = (points: readonly Corner[]): number =>
  roundTo(
    points.reduce((sum, p, i) => sum + sideLength(p, points[(i + 1) % points.length]), 0),
    2,
  )

export function shapeBounds(points: readonly Corner[]): {
  l: number
  r: number
  t: number
  b: number
} {
  const xs = points.map((p) => p[0])
  const ys = points.map((p) => p[1])
  return { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) }
}

/** A four-cornered shape with its sides across and down, whose width and depth can be typed. */
export function isRectangle(points: readonly Corner[]): boolean {
  if (points.length !== 4) return false
  const { l, r, t, b } = shapeBounds(points)
  return points.every(([x, y]) => (x === l || x === r) && (y === t || y === b)) && l < r && t < b
}

export const rectangle = (x: number, y: number, w: number, d: number): Corner[] => [
  [x, y],
  [x + w, y],
  [x + w, y + d],
  [x, y + d],
]

const side = (p: Corner, q: Corner, r: Corner): number =>
  Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]))

/** Whether a shape is one the server accepts: three corners or more, none repeated, an area, and
 * no sides crossing one another. */
export function validShape(points: readonly Corner[]): boolean {
  const n = points.length
  if (n < 3) return false
  if (points.some((p, i) => p[0] === points[(i + 1) % n][0] && p[1] === points[(i + 1) % n][1])) {
    return false
  }
  if (shapeArea(points) === 0) return false
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (j === i + 1 || (i === 0 && j === n - 1)) continue
      const [a, b] = [points[i], points[(i + 1) % n]]
      const [c, d] = [points[j], points[(j + 1) % n]]
      if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return false
    }
  }
  return true
}

/** Whether a point on the ground is inside a shape. */
export function insideShape(points: readonly Corner[], x: number, y: number): boolean {
  let inside = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i]
    const [xj, yj] = points[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** A shape moved by whole metres, every corner together. */
export const shapeMoved = (s: ShapePlace, dx: number, dy: number): ShapePlace => ({
  ...s,
  points: s.points.map(([x, y]): Corner => [clampToSite(x + dx), clampToSite(y + dy)]),
})

/** One corner moved to a whole metre. */
export const cornerMoved = (s: ShapePlace, index: number, x: number, y: number): ShapePlace => ({
  ...s,
  points: s.points.map((p, i): Corner => (i === index ? [snapCorner(x), snapCorner(y)] : p)),
})

/** A new corner in the middle of the side that starts at `index`. */
export function cornerAdded(s: ShapePlace, index: number): ShapePlace {
  const a = s.points[index]
  const b = s.points[(index + 1) % s.points.length]
  const middle: Corner = [Math.round((a[0] + b[0]) / 2), Math.round((a[1] + b[1]) / 2)]
  return { ...s, points: [...s.points.slice(0, index + 1), middle, ...s.points.slice(index + 1)] }
}

export const cornerRemoved = (s: ShapePlace, index: number): ShapePlace =>
  s.points.length <= 3 ? s : { ...s, points: s.points.filter((_, i) => i !== index) }

/** A rectangle round the buildings and roads with some room to spare, as a first boundary. */
export function startingBoundary(
  placements: readonly Placement[],
  roads: readonly RoadPlace[],
): Corner[] {
  const boxes = [...placements.map(boxOf), ...roads.map(roadBox)]
  const l = Math.min(0, ...boxes.map((b) => b.l))
  const r = Math.max(0, ...boxes.map((b) => b.r))
  const t = Math.min(0, ...boxes.map((b) => b.t))
  const b = Math.max(0, ...boxes.map((b2) => b2.b))
  const room = 15
  const [x1, y1] = [snap(l - room), snap(t - room)]
  const [x2, y2] = [snap(r + room), snap(b + room)]
  return rectangle(x1, y1, Math.max(MIN_SIDE, x2 - x1), Math.max(MIN_SIDE, y2 - y1))
}

/** What the server is sent for the drawn shapes. */
export const shapesBody = (shapes: readonly ShapePlace[]) =>
  shapes.map((s) => ({
    kind: s.kind,
    category: s.category,
    name: s.name.trim(),
    points: s.points.map(([x, y]): [string, string] => [x.toFixed(2), y.toFixed(2)]),
  }))

/** What the server is sent: every building with its place, and the roads where they are given. */
export const layoutBody = (
  placements: readonly Placement[],
  roads?: readonly RoadPlace[],
  shapes?: readonly ShapePlace[],
) => ({
  towers: placements.map((p) => ({
    tower_id: p.id,
    x_m: p.x.toFixed(2),
    y_m: p.y.toFixed(2),
    rotation: p.rotation,
  })),
  ...(shapes && { shapes: shapesBody(shapes) }),
  ...(roads && {
    roads: roads.map((r) => ({
      name: r.name.trim(),
      x1_m: r.x1.toFixed(2),
      y1_m: r.y1.toFixed(2),
      x2_m: r.x2.toFixed(2),
      y2_m: r.y2.toFixed(2),
      width_m: r.width.toFixed(2),
    })),
  }),
})

/** What is sent to put every building back to the automatic placement. */
export const resetBody = (placements: readonly Placement[]) => ({
  towers: placements.map((p) => ({ tower_id: p.id })),
})
