/**
 * Furniture for each room, placed the way a person would: the bed's head against the window wall
 * (or the wall facing the door) with a nightstand each side and the wardrobe on a side wall; the
 * sofa facing the TV across the living room; the dining table in the middle with its chairs; the
 * kitchen counters along the walls with the sink and hob; the shower in the corner away from the
 * door. Each piece tries several spots and takes the first one that is inside the room, clear of
 * the other pieces and clear of door swings and openings. A piece with no room for it is left out.
 *
 * The 2D plan and the 3D model draw the same pieces. A piece is a rectangle `w` wide along the wall
 * it backs onto and `d` deep into the room, centred on (x, y); `rot` turns it so its back faces
 * north (0), east (90), south (180) or west (270).
 */
import { opposite, type Architecture, type Side } from './architecture'
import type { Layout, PlacedRoom } from './layout'

export type ItemType =
  | 'bed'
  | 'nightstand'
  | 'wardrobe'
  | 'rug'
  | 'sofa'
  | 'armchair'
  | 'coffeeTable'
  | 'tvUnit'
  | 'floorLamp'
  | 'dining'
  | 'counter'
  | 'sink'
  | 'hob'
  | 'fridge'
  | 'shower'
  | 'wc'
  | 'vanity'
  | 'plant'
  | 'planter'
  | 'desk'
  | 'shelf'
  | 'console'
  | 'washer'
  | 'bistro'

export type Rot = 0 | 90 | 180 | 270

export type Item = {
  type: ItemType
  room: number
  x: number
  y: number
  w: number
  d: number
  rot: Rot
  /** Bedding colour for beds; chair count for dining tables. */
  accent?: string
  seats?: number
}

type Box = { x0: number; y0: number; x1: number; y1: number }

/** Space kept between a piece and the wall line (half a wall and a little air). */
const INSET = 0.45
const ROT: Record<Side, Rot> = { N: 0, E: 90, S: 180, W: 270 }
/** Rugs lie under furniture, and sinks and hobs sit on counters: they never block anything. */
const FLAT: readonly ItemType[] = ['rug', 'sink', 'hob']
/** Pieces too tall to stand in front of a window. */
const TALL: readonly ItemType[] = ['wardrobe', 'fridge', 'shelf', 'tvUnit']

export const footprint = (i: Item): Box => {
  const [w, d] = i.rot === 90 || i.rot === 270 ? [i.d, i.w] : [i.w, i.d]
  return { x0: i.x - w / 2, y0: i.y - d / 2, x1: i.x + w / 2, y1: i.y + d / 2 }
}

const hits = (a: Box, b: Box) =>
  Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.01 &&
  Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.01

const inner = (r: PlacedRoom): Box => ({
  x0: r.x + INSET,
  y0: r.y + INSET,
  x1: r.x + r.w - INSET,
  y1: r.y + r.d - INSET,
})

const wallLength = (r: PlacedRoom, s: Side) => {
  const b = inner(r)
  return s === 'N' || s === 'S' ? b.x1 - b.x0 : b.y1 - b.y0
}

/** A piece backed onto wall `s`, its centre at fraction `t` of the free run along that wall. */
function against(
  r: PlacedRoom,
  s: Side,
  w: number,
  d: number,
  t: number,
): Omit<Item, 'type' | 'room'> {
  const b = inner(r)
  const along = (start: number, length: number) => start + w / 2 + Math.max(0, length - w) * t
  switch (s) {
    case 'N':
      return { x: along(b.x0, b.x1 - b.x0), y: b.y0 + d / 2, w, d, rot: 0 }
    case 'S':
      return { x: along(b.x0, b.x1 - b.x0), y: b.y1 - d / 2, w, d, rot: 180 }
    case 'W':
      return { x: b.x0 + d / 2, y: along(b.y0, b.y1 - b.y0), w, d, rot: 270 }
    case 'E':
      return { x: b.x1 - d / 2, y: along(b.y0, b.y1 - b.y0), w, d, rot: 90 }
  }
}

/** The areas each room must keep clear: door swings, the space in front of openings, windows. */
function keepClear(layout: Layout, arch: Architecture, room: number) {
  const r = layout.rooms[room]
  const clear: { box: Box; tallOnly: boolean }[] = []
  for (const o of arch.openings) {
    const mine = o.room === room ? o.side : o.other === room ? opposite(o.side) : null
    if (!mine) continue
    const swings = o.room === room && (o.type === 'door' || o.type === 'entrance')
    const reach =
      o.type === 'window' ? 1.2 : o.type === 'railing' ? 0 : swings ? o.to - o.from + 0.3 : 1.6
    if (reach === 0) continue
    const box: Box =
      mine === 'N'
        ? { x0: o.from, x1: o.to, y0: r.y, y1: r.y + reach }
        : mine === 'S'
          ? { x0: o.from, x1: o.to, y0: r.y + r.d - reach, y1: r.y + r.d }
          : mine === 'W'
            ? { x0: r.x, x1: r.x + reach, y0: o.from, y1: o.to }
            : { x0: r.x + r.w - reach, x1: r.x + r.w, y0: o.from, y1: o.to }
    clear.push({ box, tallOnly: o.type === 'window' })
  }
  return clear
}

/** Sides of a room by what is on them. */
function sidesOf(arch: Architecture, room: number) {
  const of = (types: string[]) =>
    arch.openings
      .filter((o) => types.includes(o.type))
      .flatMap((o) => (o.room === room ? [o.side] : o.other === room ? [opposite(o.side)] : []))
  return {
    doors: new Set(of(['door', 'entrance', 'opening', 'slider'])),
    windows: new Set(of(['window'])),
    railing: new Set(of(['railing'])),
  }
}

const SIDES: readonly Side[] = ['N', 'S', 'W', 'E']
const T = [0.5, 0.35, 0.65, 0.2, 0.8, 0.05, 0.95]
const BEDDING = ['#8b9a77', '#5f7896', '#b07f5f', '#7d6f8f']

export function furnish(layout: Layout, arch: Architecture): Item[] {
  const items: Item[] = []
  let bedrooms = 0
  layout.rooms.forEach((r, room) => {
    const box = inner(r)
    const clear = keepClear(layout, arch, room)
    const { doors, windows, railing } = sidesOf(arch, room)
    const mine: Item[] = []

    const fits = (item: Item) => {
      const f = footprint(item)
      if (
        f.x0 < box.x0 - 0.01 ||
        f.y0 < box.y0 - 0.01 ||
        f.x1 > box.x1 + 0.01 ||
        f.y1 > box.y1 + 0.01
      )
        return false
      if (FLAT.includes(item.type)) return true
      if (clear.some((c) => (!c.tallOnly || TALL.includes(item.type)) && hits(c.box, f)))
        return false
      return !mine.some((m) => !FLAT.includes(m.type) && hits(footprint(m), f))
    }
    /** The first candidate that fits, added to the room. */
    const place = (
      type: ItemType,
      candidates: Omit<Item, 'type' | 'room'>[],
      extra: Partial<Item> = {},
    ) => {
      for (const c of candidates) {
        const item: Item = { type, room, ...c, ...extra }
        if (fits(item)) {
          mine.push(item)
          return item
        }
      }
      return null
    }
    const alongWalls = (
      type: ItemType,
      w: number,
      d: number,
      sides: readonly Side[],
      ts = T,
      extra = {},
    ) =>
      place(
        type,
        sides.flatMap((s) => ts.map((t) => against(r, s, Math.min(w, wallLength(r, s)), d, t))),
        extra,
      )
    const corners = () => {
      const s = 1.4
      return [
        { x: box.x0 + s / 2, y: box.y0 + s / 2 },
        { x: box.x1 - s / 2, y: box.y0 + s / 2 },
        { x: box.x0 + s / 2, y: box.y1 - s / 2 },
        { x: box.x1 - s / 2, y: box.y1 - s / 2 },
      ].map((p) => ({ ...p, w: s, d: s, rot: 0 as Rot }))
    }
    const plant = () => place('plant', corners())
    const quiet = SIDES.filter((s) => !doors.has(s))

    switch (r.kind) {
      case 'bedroom': {
        const accent = BEDDING[bedrooms++ % BEDDING.length]
        const master = bedrooms === 1
        const heads = [
          ...SIDES.filter((s) => windows.has(s) && !doors.has(s)),
          ...SIDES.filter((s) => doors.has(s)).map(opposite),
          ...quiet,
          ...SIDES,
        ].filter((s, i, all) => all.indexOf(s) === i)
        for (const head of heads) {
          const along = wallLength(r, head)
          const across = head === 'N' || head === 'S' ? box.y1 - box.y0 : box.x1 - box.x0
          const bw = Math.min(master ? 5.6 : 4.9, along * 0.6)
          const bd = Math.min(6.9, across * 0.66)
          const bed = place(
            'bed',
            T.slice(0, 5).map((t) => against(r, head, bw, bd, t)),
            { accent },
          )
          if (!bed) continue
          // Nightstands each side of the bed, on the same wall.
          const side = head === 'N' || head === 'S' ? 'x' : 'y'
          for (const dir of [-1, 1]) {
            const offset = bw / 2 + 0.85
            const ns = against(r, head, 1.5, 1.4, 0)
            if (side === 'x') ns.x = bed.x + dir * offset
            else ns.y = bed.y + dir * offset
            place('nightstand', [ns])
          }
          // A rug from the middle of the bed to past its foot.
          const rug = against(r, head, bw + 2.6, bd * 0.8, 0)
          const shift = bd * 0.45
          if (side === 'x') {
            rug.x = bed.x
            rug.y = head === 'N' ? bed.y + shift : bed.y - shift
          } else {
            rug.y = bed.y
            rug.x = head === 'W' ? bed.x + shift : bed.x - shift
          }
          place('rug', [rug])
          const perpendicular =
            head === 'N' || head === 'S' ? (['W', 'E'] as const) : (['N', 'S'] as const)
          alongWalls(
            'wardrobe',
            Math.min(6.5, wallLength(r, perpendicular[0]) * 0.7),
            2,
            perpendicular.filter((s) => !windows.has(s)),
          )
          break
        }
        plant()
        break
      }
      case 'living': {
        const pairs: [Side, Side][] =
          r.d >= r.w
            ? [
                ['W', 'E'],
                ['E', 'W'],
                ['N', 'S'],
              ]
            : [
                ['N', 'S'],
                ['S', 'N'],
                ['W', 'E'],
              ]
        for (const [back, front] of pairs) {
          const along = wallLength(r, back)
          const across = back === 'N' || back === 'S' ? box.y1 - box.y0 : box.x1 - box.x0
          const sw = Math.min(7.6, along * 0.65)
          let sofa: Item | null = null
          for (const t of T.slice(0, 5)) {
            sofa = place('sofa', [against(r, back, sw, 3, t)])
            if (!sofa) continue
            // Facing the sofa, as near opposite it as the doors allow.
            place(
              'tvUnit',
              [t, ...T].map((tt) => against(r, front, Math.min(5.5, along * 0.5), 1.3, tt)),
            )
            const vertical = back === 'N' || back === 'S'
            const toward = back === 'N' || back === 'W' ? 1 : -1
            const gap = Math.min(across * 0.4, 4.4)
            const centre = vertical
              ? { x: sofa.x, y: sofa.y + toward * gap }
              : { x: sofa.x + toward * gap, y: sofa.y }
            const rot = ROT[back]
            place('rug', [{ ...centre, w: sw + 1.5, d: Math.min(across * 0.6, 7), rot }])
            place('coffeeTable', [{ ...centre, w: Math.min(3.6, sw * 0.5), d: 2, rot }])
            // The armchair beside the coffee table, at the end away from the sofa's open side.
            const chairOffset = sw / 2 + 0.6
            place(
              'armchair',
              [1, -1].map((dir) =>
                vertical
                  ? {
                      x: centre.x + dir * chairOffset,
                      y: centre.y,
                      w: 2.7,
                      d: 2.7,
                      rot: dir > 0 ? (270 as Rot) : (90 as Rot),
                    }
                  : {
                      x: centre.x,
                      y: centre.y + dir * chairOffset,
                      w: 2.7,
                      d: 2.7,
                      rot: dir > 0 ? (0 as Rot) : (180 as Rot),
                    },
              ),
            )
            const lamp = { x: sofa.x, y: sofa.y, rot: sofa.rot, w: 1.1, d: 1.1 }
            place(
              'floorLamp',
              [1, -1].map((dir) =>
                vertical
                  ? { ...lamp, x: sofa!.x + dir * (sw / 2 + 0.7) }
                  : { ...lamp, y: sofa!.y + dir * (sw / 2 + 0.7) },
              ),
            )
            break
          }
          if (sofa) break
        }
        plant()
        plant()
        break
      }
      case 'dining': {
        // Six seats when the room is big enough, else four; along the room's length first.
        const long: Rot = r.w >= r.d ? 0 : 90
        const cx = (box.x0 + box.x1) / 2
        const cy = (box.y0 + box.y1) / 2
        const offsets = [0, -1, 1, -2, 2, -3, 3].map((k) => k * 0.8)
        const options = [6, 4]
          .filter((seats) => seats === 4 || r.sqft >= 120)
          .flatMap((seats) => [long, (long === 0 ? 90 : 0) as Rot].map((rot) => ({ seats, rot })))
        for (const { seats, rot } of options) {
          const w = seats === 6 ? 5.4 + 2.6 : 3.6 + 0.4
          const d = 3.2 + 3.4
          const table = place(
            'dining',
            offsets.flatMap((a) => offsets.map((b) => ({ x: cx + a, y: cy + b, w, d, rot }))),
            { seats },
          )
          if (table) {
            place('rug', [{ x: table.x, y: table.y, w: w + 1, d: d + 0.6, rot }])
            break
          }
        }
        plant()
        break
      }
      case 'kitchen':
      case 'utility': {
        // Counters along up to two walls, longest free wall first, window wall preferred for the
        // sink; the fridge takes a free stretch of wall.
        const order = [...SIDES].sort(
          (a, b) =>
            Number(windows.has(b)) - Number(windows.has(a)) || wallLength(r, b) - wallLength(r, a),
        )
        const runs: Item[] = []
        for (const s of order) {
          if (runs.length === (r.kind === 'kitchen' ? 2 : 1)) break
          const full = wallLength(r, s)
          for (const frac of [1, 0.8, 0.6, 0.45]) {
            const run = alongWalls('counter', full * frac, 2, [s], [0, 1, 0.5])
            if (run) {
              runs.push(run)
              break
            }
          }
        }
        if (r.kind === 'kitchen') {
          // On the counter, so built from its position only (never its type).
          const on = (run: Item) => ({ x: run.x, y: run.y, rot: run.rot })
          if (runs[0])
            place('sink', [{ ...on(runs[0]), w: Math.min(2.8, runs[0].w * 0.45), d: 1.5 }])
          const hobRun = runs[1] ?? runs[0]
          if (hobRun) {
            const hob = { ...on(hobRun), w: 2, d: 1.6 }
            if (hobRun === runs[0]) {
              const shift = Math.min(hobRun.w * 0.3, 2.4)
              if (hobRun.rot === 0 || hobRun.rot === 180) hob.x += shift
              else hob.y += shift
            }
            place('hob', [hob])
          }
          alongWalls('fridge', 2.6, 2.4, quiet, [0, 1, 0.5, 0.2, 0.8])
        } else {
          alongWalls('washer', 2.2, 2.2, quiet, [0, 1, 0.5])
        }
        break
      }
      case 'bathroom': {
        const door = arch.openings.find(
          (o) => (o.room === room || o.other === room) && o.type === 'door',
        )
        const dx = door ? (door.axis === 'h' ? (door.from + door.to) / 2 : door.at) : box.x0
        const dy = door ? (door.axis === 'h' ? door.at : (door.from + door.to) / 2) : box.y0
        const s = Math.min(3.2, (box.x1 - box.x0) * 0.48, (box.y1 - box.y0) * 0.48)
        const spots = [
          { x: box.x0 + s / 2, y: box.y0 + s / 2 },
          { x: box.x1 - s / 2, y: box.y0 + s / 2 },
          { x: box.x0 + s / 2, y: box.y1 - s / 2 },
          { x: box.x1 - s / 2, y: box.y1 - s / 2 },
        ].sort((a, b) => Math.hypot(b.x - dx, b.y - dy) - Math.hypot(a.x - dx, a.y - dy))
        place(
          'shower',
          spots.map((c) => ({ ...c, w: s, d: s, rot: 0 as Rot })),
        )
        alongWalls('wc', 1.7, 2.3, quiet, [0.5, 0.2, 0.8, 0, 1])
        alongWalls('vanity', 2.4, 1.6, quiet, [0.5, 0.2, 0.8, 0, 1])
        break
      }
      case 'balcony': {
        const edge = SIDES.filter((s) => railing.has(s))
        for (const t of [0.04, 0.96])
          alongWalls('planter', Math.min(4.5, wallLength(r, edge[0] ?? 'N') * 0.3), 1.3, edge, [t])
        if (r.sqft >= 60) {
          place('bistro', [
            { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2, w: 3.6, d: 2.4, rot: 0 },
          ])
        }
        break
      }
      case 'study': {
        alongWalls('desk', 4.2, 2.2, [...SIDES.filter((s) => windows.has(s)), ...quiet])
        alongWalls('shelf', 3.6, 1.2, quiet)
        plant()
        break
      }
      case 'foyer': {
        alongWalls('console', 3.4, 1.2, quiet)
        plant()
        break
      }
    }
    items.push(...mine)
  })
  return items
}

/** The size of a room's name, in feet: smaller in small rooms, and never wider than the room. */
export function labelSize(r: PlacedRoom) {
  const size = Math.max(0.7, Math.min(1.15, Math.min(r.w, r.d) * 0.1))
  return Math.min(size, (r.w - 0.8) / (r.name.length * 0.56))
}

/** Where a room's name goes: of a few spots, the one that covers least of the room's furniture. */
export function labelSpot(r: PlacedRoom, roomItems: readonly Item[], size: number) {
  const solid = roomItems.filter((i) => !FLAT.includes(i.type)).map(footprint)
  const w = Math.max(r.name.length * size * 0.55, 3)
  const h = size * 2.2
  const cx = r.x + r.w / 2
  const cy = r.y + r.d / 2
  const spots = [0, 0.22, -0.22, 0.34, -0.34].flatMap((fy) =>
    [0, -0.2, 0.2].map((fx) => ({ x: cx + fx * r.w, y: cy + fy * r.d })),
  )
  const clash = (p: { x: number; y: number }) => {
    const b = { x0: p.x - w / 2, x1: p.x + w / 2, y0: p.y - h / 2, y1: p.y + h / 2 }
    return solid.reduce((sum, f) => {
      const ox = Math.min(b.x1, f.x1) - Math.max(b.x0, f.x0)
      const oy = Math.min(b.y1, f.y1) - Math.max(b.y0, f.y0)
      return sum + (ox > 0 && oy > 0 ? ox * oy : 0)
    }, 0)
  }
  return spots.reduce((best, p) => (clash(p) < clash(best) - 0.01 ? p : best), spots[0])
}
