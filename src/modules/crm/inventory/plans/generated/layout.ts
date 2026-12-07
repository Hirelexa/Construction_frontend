/**
 * Turns a flat's room list (name, kind, square feet, from the backend's parameter file) into a
 * floor plan: one rectangle per room, in feet, whose area matches the room's. d3-hierarchy's
 * treemap does the packing; the zoning on top of it keeps the plan believable:
 *
 *   ┌───────────────┬── balcony ──┬──────────┐
 *   │    master     │   dining    │ kitchen  │
 *   ├────────┬──────┤             │          │
 *   │ bath 1 │ hall ├────┬────────┴──────────┤
 *   ├────────┴──────┤bath│                   │
 *   │   bedroom 2   ├────┤   living room     │
 *   │               │util│                   │
 *   └───────────────┴────┴───────────────────┘
 *
 * See `zones` for the rules.
 */
import {
  hierarchy,
  treemap,
  treemapDice,
  treemapSlice,
  treemapSquarify,
  type HierarchyRectangularNode,
} from 'd3-hierarchy'
import type { RoomKind, PlanRoom } from './api'

export type PlacedRoom = PlanRoom & {
  x: number
  y: number
  w: number
  d: number
  /** Bedrooms and the bathrooms that belong to them share a suite number. */
  suite?: number
}

export type Layout = {
  /** Outside size of the flat, in feet: x runs across (width), y runs back (depth). */
  width: number
  depth: number
  rooms: PlacedRoom[]
}

/** Width over depth of the whole flat. */
const ASPECT = 1.4

type Tile = 'dice' | 'slice' | 'squarify' | 'auto'

type Node = {
  name: string
  tile?: Tile
  room?: PlanRoom
  suite?: number
  children?: Node[]
}

const leaf = (room: PlanRoom, suite?: number): Node => ({ name: room.name, room, suite })
const group = (name: string, tile: Tile, children: Node[]): Node[] =>
  children.length === 0 ? [] : children.length === 1 ? children : [{ name, tile, children }]

/**
 * The zones, after a typical two-bedroom apartment:
 *
 * - on the left, the bedrooms down the outside wall, master at the top and bedroom 2 at the bottom,
 *   kept apart by a band holding the master's bathroom and the hall, which both bedrooms open onto.
 *   A flat without both a hall and a utility puts all its bathrooms in the band;
 * - on the right at the back, the study, the dining room under the balcony, and the kitchen;
 * - on the right at the front, bedroom 2's bathroom over the utility, then the living room (where
 *   the main door is), then any further bedrooms, each with its own bathroom, in the far corner so no
 *   two bedrooms share a wall.
 */
function zones(rooms: readonly PlanRoom[]): Node {
  const of = (...kinds: RoomKind[]) =>
    rooms.filter((r) => kinds.includes(r.kind)).map((r) => leaf(r))
  const bedrooms = rooms.filter((r) => r.kind === 'bedroom')
  const bathrooms = rooms.filter((r) => r.kind === 'bathroom')
  const bath = (i: number) => (bathrooms[i] ? [leaf(bathrooms[i], i)] : [])
  const spare = bathrooms.slice(Math.max(bedrooms.length, 2)).map((r) => leaf(r))
  // Bedroom 2's bathroom needs the utility beside it to be a usable shape on the front row, and
  // the hall in the band for bedroom 2 to open onto. Without both, the bathrooms all go in the band
  // and the living room comes first on the front row, beside bedroom 2.
  const compact = of('utility').length === 0 || of('foyer').length === 0

  // Left column: master, the band, bedroom 2.
  const band = group('band', 'auto', [
    ...bath(0),
    ...of('foyer'),
    ...(compact ? [...bath(1), ...spare] : []),
  ])
  const wing = [
    ...(bedrooms[0] ? [leaf(bedrooms[0], 0)] : []),
    ...band,
    ...(bedrooms[1] ? [leaf(bedrooms[1], 1)] : []),
  ]

  // Back row: the study, the balcony over the dining room, the kitchen (always beside the dining).
  const dining = group('dining', 'slice', [...of('balcony'), ...of('dining')])
  const back = [...of('study'), ...dining, ...of('kitchen'), ...(compact ? of('utility') : [])]

  // Front row: bedroom 2's bathroom over the utility, the living room, further bedrooms.
  const hall = compact ? [] : group('hall', 'slice', [...bath(1), ...spare, ...of('utility')])
  const more = bedrooms
    .slice(2)
    .flatMap((b, k) => group(`suite-${k + 2}`, 'auto', [leaf(b, k + 2), ...bath(k + 2)]))
  const front = [...hall, ...of('living'), ...more]

  const right = [...group('back', 'dice', back), ...group('front', 'dice', front)]
  return {
    name: 'flat',
    tile: 'dice',
    children: [...group('bedrooms', 'slice', wing), ...group('living', 'slice', right)],
  }
}

const SQUARIFY = treemapSquarify.ratio(1.2)

/** Lays a node's children out: 'auto' puts them side by side along the node's longer side. */
function tile(
  node: HierarchyRectangularNode<Node>,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
) {
  const kind = node.data.tile ?? 'squarify'
  if (kind === 'squarify') return SQUARIFY(node, x0, y0, x1, y1)
  const across = kind === 'dice' || (kind === 'auto' && x1 - x0 >= y1 - y0)
  return (across ? treemapDice : treemapSlice)(node, x0, y0, x1, y1)
}

export function layoutRooms(rooms: readonly PlanRoom[]): Layout {
  const total = rooms.reduce((sum, r) => sum + r.sqft, 0)
  const width = Math.sqrt(total * ASPECT)
  const depth = total / width
  // No sorting: the order in `zones` decides which rooms are neighbours.
  const root = hierarchy(zones(rooms)).sum((n) => n.room?.sqft ?? 0)
  const packed = treemap<Node>().size([width, depth]).tile(tile).round(false)(root)
  return {
    width,
    depth,
    rooms: packed
      .leaves()
      .filter((n) => n.data.room)
      .map((n) => ({
        ...n.data.room!,
        x: n.x0,
        y: n.y0,
        w: n.x1 - n.x0,
        d: n.y1 - n.y0,
        suite: n.data.suite,
      })),
  }
}

/** 12.5 ft → 12'6". */
export function feet(value: number): string {
  const inches = Math.round(value * 12)
  return `${Math.floor(inches / 12)}'${inches % 12}"`
}
