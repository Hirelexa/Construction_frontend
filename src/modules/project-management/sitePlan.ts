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

/** What the server is sent: every building with its place, and the roads where they are given. */
export const layoutBody = (placements: readonly Placement[], roads?: readonly RoadPlace[]) => ({
  towers: placements.map((p) => ({
    tower_id: p.id,
    x_m: p.x.toFixed(2),
    y_m: p.y.toFixed(2),
    rotation: p.rotation,
  })),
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
