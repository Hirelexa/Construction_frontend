import type { PlanRoom } from './api'
import { buildArchitecture, type Architecture } from './architecture'
import { furnish, type Item } from './furniture'
import { layoutRooms, type Layout } from './layout'

/** Everything both drawings need: where the rooms are, the walls and openings, the furniture. */
export type Scene = { layout: Layout; arch: Architecture; items: Item[] }

export function buildScene(rooms: readonly PlanRoom[]): Scene {
  const layout = layoutRooms(rooms)
  const arch = buildArchitecture(layout)
  return { layout, arch, items: furnish(layout, arch) }
}

/** The direction from an opening's wall into the room it belongs to. */
export const inward = (side: 'N' | 'S' | 'W' | 'E') =>
  ({ N: [0, 1], S: [0, -1], W: [1, 0], E: [-1, 0] })[side] as [number, number]
