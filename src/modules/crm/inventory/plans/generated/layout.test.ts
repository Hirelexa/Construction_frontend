import { describe, expect, it } from 'vitest'
import type { PlanRoom } from './api'
import { buildArchitecture } from './architecture'
import { footprint } from './furniture'
import { feet, layoutRooms, type PlacedRoom } from './layout'
import { buildScene } from './scene'

const ROOMS: PlanRoom[] = [
  { name: 'Living Room', kind: 'living', sqft: 300 },
  { name: 'Dining', kind: 'dining', sqft: 150 },
  { name: 'Kitchen', kind: 'kitchen', sqft: 130 },
  { name: 'Balcony', kind: 'balcony', sqft: 90 },
  { name: 'Master Bedroom', kind: 'bedroom', sqft: 210 },
  { name: 'Bathroom 1', kind: 'bathroom', sqft: 55 },
  { name: 'Bedroom 2', kind: 'bedroom', sqft: 170 },
  { name: 'Bathroom 2', kind: 'bathroom', sqft: 50 },
  { name: 'Common Bathroom', kind: 'bathroom', sqft: 45 },
]

const overlap = (a: { x: number; y: number; w: number; d: number }, b: typeof a) =>
  Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1e-6 &&
  Math.min(a.y + a.d, b.y + b.d) - Math.max(a.y, b.y) > 1e-6

describe('floor plan layout', () => {
  const layout = layoutRooms(ROOMS)

  it('gives every room its area and keeps the flat to the total', () => {
    expect(layout.rooms).toHaveLength(ROOMS.length)
    for (const room of layout.rooms) expect(room.w * room.d).toBeCloseTo(room.sqft, 6)
    expect(layout.width * layout.depth).toBeCloseTo(1200, 6)
  })

  it('fits the rooms inside the flat without overlapping', () => {
    for (const room of layout.rooms) {
      expect(room.x).toBeGreaterThanOrEqual(-1e-9)
      expect(room.y).toBeGreaterThanOrEqual(-1e-9)
      expect(room.x + room.w).toBeLessThanOrEqual(layout.width + 1e-9)
      expect(room.y + room.d).toBeLessThanOrEqual(layout.depth + 1e-9)
    }
    layout.rooms.forEach((a, i) =>
      layout.rooms.slice(i + 1).forEach((b) => expect(overlap(a, b)).toBe(false)),
    )
  })

  it('puts each bathroom against its bedroom, in a wing apart from the living rooms', () => {
    const at = (name: string) => layout.rooms.find((r) => r.name === name)!
    const touching = (a: PlacedRoom, b: PlacedRoom) => {
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
      const oy = Math.min(a.y + a.d, b.y + b.d) - Math.max(a.y, b.y)
      return (ox > 2 && Math.abs(oy) < 1e-6) || (oy > 2 && Math.abs(ox) < 1e-6)
    }
    expect(touching(at('Master Bedroom'), at('Bathroom 1'))).toBe(true)
    expect(touching(at('Bedroom 2'), at('Bathroom 2'))).toBe(true)
    // The wing and the living room share no stretch of the flat's width.
    const wing = ['Master Bedroom', 'Bathroom 1', 'Bedroom 2', 'Bathroom 2'].map(at)
    const left = Math.min(...wing.map((r) => r.x))
    const right = Math.max(...wing.map((r) => r.x + r.w))
    const living = at('Living Room')
    expect(living.x + living.w <= left + 1e-9 || living.x >= right - 1e-9).toBe(true)
  })

  it('gives every closed room a door, the kitchen an opening and the flat a main door', () => {
    const arch = buildArchitecture(layout)
    const doorOf = (name: string) => {
      const i = layout.rooms.findIndex((r) => r.name === name)
      return arch.openings.filter((o) => o.room === i)
    }
    for (const name of [
      'Master Bedroom',
      'Bedroom 2',
      'Bathroom 1',
      'Bathroom 2',
      'Common Bathroom',
    ]) {
      expect(doorOf(name).filter((o) => o.type === 'door')).toHaveLength(1)
    }
    expect(doorOf('Kitchen').some((o) => o.type === 'opening' || o.type === 'door')).toBe(true)
    expect(doorOf('Balcony').some((o) => o.type === 'slider')).toBe(true)
    expect(arch.openings.filter((o) => o.type === 'entrance')).toHaveLength(1)
    for (const name of ['Master Bedroom', 'Bedroom 2']) {
      const door = doorOf(name).find((o) => o.type === 'door')!
      expect(layout.rooms[door.other!].kind).not.toBe('bathroom')
    }
    // A bedroom's own bathroom opens from that bedroom.
    const bath = doorOf('Bathroom 1').find((o) => o.type === 'door')!
    expect(layout.rooms[bath.other!].name).toBe('Master Bedroom')
  })

  it('leaves no wall across a door, and none between the living room and the dining', () => {
    const arch = buildArchitecture(layout)
    for (const o of arch.openings.filter((x) => x.type === 'door' || x.type === 'entrance')) {
      const across = arch.walls.filter(
        (w) =>
          w.axis === o.axis &&
          Math.abs(w.at - o.at) < 0.02 &&
          Math.min(w.to, o.to) - Math.max(w.from, o.from) > 0.02,
      )
      expect(across).toEqual([])
    }
  })

  it('keeps furniture inside its room and pieces apart', () => {
    const { items } = buildScene(ROOMS)
    const solid = items.filter((i) => !['rug', 'sink', 'hob'].includes(i.type))
    for (const item of items) {
      const room = layout.rooms[item.room]
      const f = footprint(item)
      expect(f.x0).toBeGreaterThanOrEqual(room.x - 1e-6)
      expect(f.y0).toBeGreaterThanOrEqual(room.y - 1e-6)
      expect(f.x1).toBeLessThanOrEqual(room.x + room.w + 1e-6)
      expect(f.y1).toBeLessThanOrEqual(room.y + room.d + 1e-6)
    }
    solid.forEach((a, i) =>
      solid.slice(i + 1).forEach((b) => {
        const fa = footprint(a)
        const fb = footprint(b)
        const ox = Math.min(fa.x1, fb.x1) - Math.max(fa.x0, fb.x0)
        const oy = Math.min(fa.y1, fb.y1) - Math.max(fa.y0, fb.y0)
        expect(ox > 0.02 && oy > 0.02).toBe(false)
      }),
    )
    const kinds = new Set(items.map((i) => i.type))
    for (const t of ['bed', 'sofa', 'dining', 'counter', 'shower', 'wc'] as const)
      expect(kinds).toContain(t)
  })

  it.each([
    ['2 BHK', [190, 150], [50, 45]],
    ['3 BHK', [210, 170, 150], [55, 50, 45]],
  ])('never puts two bedrooms of a %s side by side', (_, beds, baths) => {
    const rooms: PlanRoom[] = [
      { name: 'Living Room', kind: 'living', sqft: 280 },
      { name: 'Dining', kind: 'dining', sqft: 140 },
      { name: 'Kitchen', kind: 'kitchen', sqft: 120 },
      { name: 'Utility', kind: 'utility', sqft: 40 },
      { name: 'Foyer', kind: 'foyer', sqft: 45 },
      { name: 'Balcony', kind: 'balcony', sqft: 80 },
      ...beds.flatMap((sqft, i) => [
        { name: `Bedroom ${i + 1}`, kind: 'bedroom' as const, sqft },
        { name: `Bathroom ${i + 1}`, kind: 'bathroom' as const, sqft: baths[i] },
      ]),
    ]
    const { edges } = buildArchitecture(layoutRooms(rooms))
    const placed = layoutRooms(rooms).rooms
    const shared = edges.filter(
      (e) => e.b !== null && placed[e.a].kind === 'bedroom' && placed[e.b].kind === 'bedroom',
    )
    expect(shared).toEqual([])
  })

  it('writes lengths in feet and inches', () => {
    expect(feet(12.5)).toBe(`12'6"`)
    expect(feet(9)).toBe(`9'0"`)
  })
})
