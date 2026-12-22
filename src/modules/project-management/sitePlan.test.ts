import { describe, expect, it } from 'vitest'
import {
  boxOf,
  layoutBody,
  onRoads,
  overlapping,
  resetBody,
  roadBox,
  roadMoved,
  roadStretched,
  roadTurned,
  snap,
  turned,
  type Placement,
  type RoadPlace,
  cornerAdded,
  cornerRemoved,
  insideShape,
  isRectangle,
  rectangle,
  shapeArea,
  shapePerimeter,
  standardSizeFor,
  validShape,
  type ShapePlace,
} from './sitePlan'

const at = (id: string, x: number, y: number, over: Partial<Placement> = {}): Placement => ({
  id,
  name: id,
  kind: 'tower',
  phase: null,
  x,
  y,
  w: 20,
  d: 10,
  rotation: 0,
  ...over,
})

const road = (id: string, over: Partial<RoadPlace> = {}): RoadPlace => ({
  id,
  name: id,
  x1: -30,
  y1: 20,
  x2: 30,
  y2: 20,
  width: 6,
  ...over,
})

describe('the site plan', () => {
  it('snaps to the grid', () => {
    expect(snap(12.4)).toBe(10)
    expect(snap(12.5)).toBe(15)
    expect(snap(-7.6)).toBe(-10)
  })

  it('swaps the sides of a building turned a quarter', () => {
    expect(turned(at('a', 0, 0))).toEqual([20, 10])
    expect(turned(at('a', 0, 0, { rotation: 90 }))).toEqual([10, 20])
    expect(turned(at('a', 0, 0, { rotation: 180 }))).toEqual([20, 10])
    expect(boxOf(at('a', 0, 0, { rotation: 270 }))).toEqual({ l: -5, r: 5, t: -10, b: 10 })
  })

  it('finds the buildings that stand on one another, and lets edges touch', () => {
    expect(overlapping([at('a', 0, 0), at('b', 20, 0)]).size).toBe(0)
    expect([...overlapping([at('a', 0, 0), at('b', 15, 5), at('c', 100, 100)])].sort()).toEqual([
      'a',
      'b',
    ])
    // Turned a quarter, the first reaches further down and now meets the one below it.
    expect(overlapping([at('a', 0, 0, { rotation: 90 }), at('b', 0, 14)]).size).toBe(2)
  })

  it('writes every building with its place, or none to go back to automatic', () => {
    const plan = [at('a', 12.5, -30, { rotation: 90 }), at('b', -40, 15)]
    expect(layoutBody(plan)).toEqual({
      towers: [
        { tower_id: 'a', x_m: '12.50', y_m: '-30.00', rotation: 90 },
        { tower_id: 'b', x_m: '-40.00', y_m: '15.00', rotation: 0 },
      ],
    })
    expect(resetBody(plan)).toEqual({ towers: [{ tower_id: 'a' }, { tower_id: 'b' }] })
  })

  it('gives a road the ground it covers, across or down', () => {
    expect(roadBox(road('a'))).toEqual({ l: -30, r: 30, t: 17, b: 23 })
    expect(roadBox(road('b', { x1: 10, x2: 10, y1: -20, y2: 40 }))).toEqual({
      l: 7,
      r: 13,
      t: -20,
      b: 40,
    })
  })

  it('moves, stretches and turns a road, keeping it straight', () => {
    expect(roadMoved(road('a'), 5, -10)).toMatchObject({ x1: -25, x2: 35, y1: 10, y2: 10 })
    expect(roadStretched(road('a'), 5)).toMatchObject({ x1: -30, x2: 35, y1: 20, y2: 20 })
    // Never shorter than 10 m.
    expect(roadStretched(road('a'), -500)).toMatchObject({ x1: -30, x2: -20 })
    const down = roadTurned(road('a'))
    expect(down).toMatchObject({ x1: 0, x2: 0, y1: -10, y2: 50 })
    expect(roadTurned(down)).toMatchObject({ x1: -30, x2: 30, y1: 20, y2: 20 })
  })

  it('finds a road with a building on it, and lets roads cross each other', () => {
    const buildings = [at('a', 0, 20), at('b', 0, -50)]
    const found = onRoads(buildings, [
      road('r1'),
      road('r2', { x1: 100, x2: 100, y1: -90, y2: 90 }),
    ])
    expect([...found.buildings]).toEqual(['a'])
    expect([...found.roads]).toEqual(['r1'])
    // Touching the edge is fine.
    expect(onRoads([at('c', 0, 8)], [road('r1')]).buildings.size).toBe(0)
    expect(onRoads([], [road('r1'), road('r2', { x1: 0, x2: 0, y1: 0, y2: 40 })]).roads.size).toBe(
      0,
    )
  })

  it('sends the roads with the buildings, only when they are given', () => {
    expect(layoutBody([at('a', 0, 0)])).not.toHaveProperty('roads')
    expect(layoutBody([at('a', 0, 0)], [road('x', { name: ' Main road ' })]).roads).toEqual([
      {
        name: 'Main road',
        x1_m: '-30.00',
        y1_m: '20.00',
        x2_m: '30.00',
        y2_m: '20.00',
        width_m: '6.00',
      },
    ])
    expect(layoutBody([at('a', 0, 0)], []).roads).toEqual([])
    expect(resetBody([at('a', 0, 0)])).not.toHaveProperty('roads')
  })
})

describe('shapes on the site plan', () => {
  const court: ShapePlace = {
    id: 's',
    kind: 'amenity',
    category: 'court',
    name: 'Court',
    points: rectangle(0, 0, 28, 15),
  }

  it('works out the real size of a shape from its corners', () => {
    expect(shapeArea(court.points)).toBe(420)
    expect(shapePerimeter(court.points)).toBe(86)
    expect(
      shapeArea([
        [0, 0],
        [10, 0],
        [0, 10],
      ]),
    ).toBe(50)
    expect(isRectangle(court.points)).toBe(true)
    expect(isRectangle(cornerAdded(court, 0).points)).toBe(false)
  })

  it('knows the official size of a court', () => {
    expect(standardSizeFor('Basketball court')).toMatchObject({ w: 28, d: 15 })
    expect(standardSizeFor('tennis court')).toMatchObject({ w: 23.77, d: 10.97 })
    expect(standardSizeFor('Park')).toBeUndefined()
  })

  it('refuses a shape with crossing sides, a repeated corner or no area', () => {
    expect(validShape(court.points)).toBe(true)
    const bowTie: [number, number][] = [
      [0, 0],
      [10, 10],
      [10, 0],
      [0, 10],
    ]
    expect(validShape(bowTie)).toBe(false)
    expect(
      validShape([
        [0, 0],
        [5, 0],
        [10, 0],
      ]),
    ).toBe(false)
    expect(
      validShape([
        [0, 0],
        [0, 0],
        [10, 5],
        [0, 9],
      ]),
    ).toBe(false)
  })

  it('adds a corner in the middle of a side, and never goes under three corners', () => {
    const more = cornerAdded(court, 0)
    expect(more.points[1]).toEqual([14, 0])
    expect(more.points).toHaveLength(5)
    const triangle = { ...court, points: court.points.slice(0, 3) }
    expect(cornerRemoved(triangle, 0).points).toHaveLength(3)
    expect(cornerRemoved(court, 0).points).toHaveLength(3)
  })

  it('tells whether a point is inside', () => {
    expect(insideShape(court.points, 10, 5)).toBe(true)
    expect(insideShape(court.points, 40, 5)).toBe(false)
  })
})
