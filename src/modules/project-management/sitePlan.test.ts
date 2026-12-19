import { describe, expect, it } from 'vitest'
import { boxOf, layoutBody, overlapping, resetBody, snap, turned, type Placement } from './sitePlan'

const at = (id: string, x: number, y: number, over: Partial<Placement> = {}): Placement => ({
  id,
  name: id,
  kind: 'tower',
  x,
  y,
  w: 20,
  d: 10,
  rotation: 0,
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
})
