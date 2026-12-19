import type { Building } from './towerModel'

/** One building on the site plan, in metres from the middle of the site; y runs down the plan. */
export type Placement = {
  id: string
  name: string
  kind: Building['kind']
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

/** What the server is sent: every building with its place. */
export const layoutBody = (placements: readonly Placement[]) => ({
  towers: placements.map((p) => ({
    tower_id: p.id,
    x_m: p.x.toFixed(2),
    y_m: p.y.toFixed(2),
    rotation: p.rotation,
  })),
})

/** What is sent to put every building back to the automatic placement. */
export const resetBody = (placements: readonly Placement[]) => ({
  towers: placements.map((p) => ({ tower_id: p.id })),
})
