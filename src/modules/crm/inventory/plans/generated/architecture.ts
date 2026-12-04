/**
 * Walls, doors and windows for a packed layout. Rooms share edges (the treemap tiles the flat), so
 * every edge is either outside wall or lies between exactly two rooms. From the kinds on each side:
 *
 * - living, dining and foyer flow into each other: no wall between them (open plan);
 * - the kitchen opens onto them through a wide opening, the balcony through a glass slider;
 * - bedrooms, bathrooms, the study and the utility each get one door, from the room they would
 *   really open from (a bedroom's own bathroom from the bedroom, the others from the living area);
 * - the outside wall gets windows in the living rooms, bedrooms, kitchen and bathrooms, a railing
 *   along the balcony, and the main door in the foyer (or the living room).
 *
 * Lengths are feet, with x across the flat and y going back, as in the layout.
 */
import type { RoomKind } from './api'
import type { Layout, PlacedRoom } from './layout'

export type Side = 'N' | 'S' | 'W' | 'E'

/** Wall thickness in feet. */
export const OUTER = 0.75
export const INNER = 0.4

const EPS = 0.02

/** A stretch of a wall line: horizontal ('h') at y = at, or vertical ('v') at x = at. */
export type Line = { axis: 'h' | 'v'; at: number; from: number; to: number }

export type Edge = Line & {
  a: number
  /** The room on the other side, or null for the outside. */
  b: number | null
  sideA: Side
  sideB: Side | null
  /** No wall at all: two open-plan rooms meet here. */
  open: boolean
}

export type OpeningType = 'door' | 'opening' | 'slider' | 'window' | 'entrance' | 'railing'

export type Opening = Line & {
  type: OpeningType
  /** The room a door swings into, or the room the opening belongs to. */
  room: number
  /** The side of `room` the opening is on. */
  side: Side
  /** The room on the other side, or null for the outside. */
  other: number | null
  /** The end of the opening a door is hinged at. */
  hinge: 'from' | 'to'
}

export type Wall = Line & { thick: number; outer: boolean; low: boolean }

export type Architecture = { edges: Edge[]; openings: Opening[]; walls: Wall[] }

const PUBLIC: readonly RoomKind[] = ['living', 'dining', 'foyer']
const isPublic = (k: RoomKind) => PUBLIC.includes(k)
const len = (l: Line) => l.to - l.from

export const opposite = (s: Side): Side => ({ N: 'S', S: 'N', W: 'E', E: 'W' })[s] as Side

/** The line along one side of a room. */
export function sideLine(r: PlacedRoom, s: Side): Line {
  switch (s) {
    case 'N':
      return { axis: 'h', at: r.y, from: r.x, to: r.x + r.w }
    case 'S':
      return { axis: 'h', at: r.y + r.d, from: r.x, to: r.x + r.w }
    case 'W':
      return { axis: 'v', at: r.x, from: r.y, to: r.y + r.d }
    case 'E':
      return { axis: 'v', at: r.x + r.w, from: r.y, to: r.y + r.d }
  }
}

function findEdges(layout: Layout): Edge[] {
  const { rooms, width, depth } = layout
  const edges: Edge[] = []
  rooms.forEach((r, i) => {
    const outside: Record<Side, boolean> = {
      N: r.y < EPS,
      S: Math.abs(r.y + r.d - depth) < EPS,
      W: r.x < EPS,
      E: Math.abs(r.x + r.w - width) < EPS,
    }
    for (const s of ['N', 'S', 'W', 'E'] as const) {
      if (outside[s])
        edges.push({ ...sideLine(r, s), a: i, b: null, sideA: s, sideB: null, open: false })
    }
    // Each shared edge once: from the room above it (its S side) or to its left (its E side).
    for (const s of ['S', 'E'] as const) {
      if (outside[s]) continue
      const mine = sideLine(r, s)
      rooms.forEach((o, j) => {
        if (j === i) return
        const theirs = sideLine(o, opposite(s))
        if (Math.abs(theirs.at - mine.at) > EPS) return
        const from = Math.max(mine.from, theirs.from)
        const to = Math.min(mine.to, theirs.to)
        if (to - from < EPS) return
        const open = isPublic(r.kind) && isPublic(o.kind)
        edges.push({
          axis: mine.axis,
          at: mine.at,
          from,
          to,
          a: i,
          b: j,
          sideA: s,
          sideB: opposite(s),
          open,
        })
      })
    }
  })
  return edges
}

/** The room on the far side of `e` from `room`, and the side of `room` it lies on. */
const across = (e: Edge, room: number) =>
  e.a === room ? { other: e.b, side: e.sideA } : { other: e.a, side: e.sideB as Side }

const touches = (e: Edge, room: number) => e.a === room || e.b === room

const overlaps = (a: Line, b: Line) =>
  a.axis === b.axis &&
  Math.abs(a.at - b.at) < EPS &&
  Math.min(a.to, b.to) - Math.max(a.from, b.from) > EPS

export function buildArchitecture(layout: Layout): Architecture {
  const { rooms } = layout
  const edges = findEdges(layout)
  const openings: Opening[] = []
  const interior = (room: number) =>
    edges.filter((e) => e.b !== null && !e.open && touches(e, room))
  const exterior = (room: number) => edges.filter((e) => e.b === null && e.a === room)

  const add = (
    e: Edge,
    room: number,
    type: OpeningType,
    width: number,
    where: 'centre' | 'end',
  ) => {
    const { other, side } = across(e, room)
    const w = Math.min(width, len(e) - 0.4)
    if (w < 1.5) return false
    // Off the corner by up to half a foot, never past the end of the wall.
    const gap = Math.min(0.5, (len(e) - w) / 2)
    let from = where === 'centre' ? e.from + (len(e) - w) / 2 : e.from + gap
    let hinge: 'from' | 'to' = 'from'
    const clash = (f: number) => openings.some((o) => overlaps(o, { ...e, from: f, to: f + w }))
    if (clash(from)) {
      from = e.to - gap - w
      hinge = 'to'
      if (clash(from)) return false
    }
    openings.push({ axis: e.axis, at: e.at, from, to: from + w, type, room, side, other, hinge })
    return true
  }

  /** The longest edge whose far room passes the first test that any edge passes. */
  const pick = (room: number, tiers: ((other: PlacedRoom) => boolean)[], min: number) => {
    const candidates = interior(room).filter((e) => len(e) >= min)
    for (const ok of tiers) {
      const found = candidates
        .filter((e) => ok(rooms[across(e, room).other as number]))
        .sort((x, y) => len(y) - len(x))[0]
      if (found) return found
    }
    return undefined
  }

  const enclosed: { i: number; tiers: ((o: PlacedRoom) => boolean)[]; width: number }[] = []
  rooms.forEach((r, i) => {
    if (r.kind === 'kitchen') {
      const e = pick(i, [(o) => isPublic(o.kind)], 3)
      if (!(e && add(e, i, 'opening', Math.min(len(e) * 0.6, 8), 'centre'))) {
        enclosed.push({ i, tiers: [(o) => o.kind !== 'bathroom', () => true], width: 3 })
      }
    } else if (r.kind === 'balcony') {
      const e = pick(i, [(o) => isPublic(o.kind), (o) => o.kind === 'bedroom', () => true], 3)
      if (e) add(e, i, 'slider', Math.min(len(e) * 0.7, 8), 'centre')
    } else if (r.kind === 'bathroom') {
      enclosed.push({
        i,
        tiers: [
          (o) => o.kind === 'bedroom' && o.suite !== undefined && o.suite === r.suite,
          (o) => isPublic(o.kind),
          (o) => ['kitchen', 'utility', 'study'].includes(o.kind),
          (o) => o.kind !== 'bathroom',
          () => true,
        ],
        width: 2.6,
      })
    } else if (r.kind === 'utility') {
      enclosed.push({
        i,
        tiers: [(o) => o.kind === 'kitchen', (o) => isPublic(o.kind), () => true],
        width: 2.6,
      })
    } else if (r.kind === 'bedroom' || r.kind === 'study') {
      enclosed.push({
        i,
        tiers: [
          (o) => isPublic(o.kind),
          (o) => o.kind === 'kitchen',
          (o) => o.kind !== 'bathroom',
          () => true,
        ],
        width: 3,
      })
    }
  })
  // Bedrooms first, so a bathroom finds its bedroom's door already placed and keeps clear of it.
  enclosed.sort(
    (x, y) => Number(rooms[x.i].kind === 'bathroom') - Number(rooms[y.i].kind === 'bathroom'),
  )
  // A door prefers the right neighbour over a roomy wall: with each neighbour in turn, a full door
  // with space beside it, then a narrower one that just fits, before trying the next neighbour.
  for (const { i, tiers, width } of enclosed) {
    let placed = false
    for (const tier of tiers) {
      for (const [w, margin] of [
        [width, 1],
        [width - 0.4, 0.3],
      ] as const) {
        const e = pick(i, [tier], w + margin)
        if (e && add(e, i, 'door', w, 'end')) {
          placed = true
          break
        }
      }
      if (placed) break
    }
  }

  // The main door: in the foyer, else the living room, else any open-plan room.
  const hasOutside = (i: number) => exterior(i).length > 0
  const entranceRoom = [
    rooms.findIndex((r, i) => r.kind === 'foyer' && hasOutside(i)),
    rooms.findIndex((r, i) => r.kind === 'living' && hasOutside(i)),
    rooms.findIndex((r, i) => isPublic(r.kind) && hasOutside(i)),
  ].find((i) => i >= 0)
  let entranceEdge: Edge | undefined
  if (entranceRoom !== undefined) {
    // Prefer the front of the flat (the S side, nearest the viewer), then the longest.
    entranceEdge = exterior(entranceRoom).sort(
      (x, y) => Number(y.sideA === 'S') - Number(x.sideA === 'S') || len(y) - len(x),
    )[0]
    // Near a corner, so the door swings against a wall and leaves the room free.
    if (entranceEdge) add(entranceEdge, entranceRoom, 'entrance', 3.5, 'end')
  }

  const GLAZED: readonly RoomKind[] = ['living', 'dining', 'bedroom', 'study', 'kitchen']
  rooms.forEach((r, i) => {
    for (const e of exterior(i)) {
      if (r.kind === 'balcony') {
        openings.push({
          ...lineOf(e),
          type: 'railing',
          room: i,
          side: e.sideA,
          other: null,
          hinge: 'from',
        })
      } else if (e !== entranceEdge && GLAZED.includes(r.kind) && len(e) >= 4) {
        add(e, i, 'window', Math.min(len(e) * 0.55, 9), 'centre')
      } else if (
        e !== entranceEdge &&
        (r.kind === 'bathroom' || r.kind === 'utility') &&
        len(e) >= 3
      ) {
        add(e, i, 'window', Math.min(len(e) * 0.45, 2.5), 'centre')
      }
    }
  })

  return { edges, openings, walls: buildWalls(edges, openings) }
}

const lineOf = (l: Line): Line => ({ axis: l.axis, at: l.at, from: l.from, to: l.to })

/** Each closed edge as wall, less its openings; a balcony railing is a low wall. */
function buildWalls(edges: Edge[], openings: Opening[]): Wall[] {
  const walls: Wall[] = []
  for (const e of edges) {
    if (e.open) continue
    const outer = e.b === null
    const thick = outer ? OUTER : INNER
    const gaps = openings
      .filter((o) => overlaps(o, e))
      .map((o) => [Math.max(o.from, e.from), Math.min(o.to, e.to), o.type] as const)
      .sort((x, y) => x[0] - y[0])
    let cursor = e.from
    const push = (from: number, to: number, low: boolean) => {
      if (to - from < EPS) return
      // Run into the corners at the edge's ends, so walls meet without notches.
      const start = Math.abs(from - e.from) < EPS ? from - thick / 2 : from
      const end = Math.abs(to - e.to) < EPS ? to + thick / 2 : to
      walls.push({ axis: e.axis, at: e.at, from: start, to: end, thick, outer, low })
    }
    for (const [from, to, type] of gaps) {
      push(cursor, from, false)
      if (type === 'railing') push(from, to, true)
      cursor = Math.max(cursor, to)
    }
    push(cursor, e.to, false)
  }
  return walls
}
