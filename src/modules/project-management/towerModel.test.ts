import { describe, expect, it } from 'vitest'
import type { Tower } from './managementApi'
import {
  blockColors,
  flatLayout,
  buildModel,
  DEFAULT_FLOOR_HEIGHT,
  DESIGN_COLOR,
  FLAT_COLOR,
  FLOOR_COLOR,
  floorKinds,
  flatsByFloor,
  flatsIn,
  flatsText,
  NO_FLATS_COLOR,
  statusSummary,
  typicalFloorAreas,
} from './towerModel'

const tower = (over: Partial<Tower> = {}): Tower => ({
  id: 't1',
  name: 'Tower A',
  floors: 10,
  kind: 'tower',
  parking_levels: 0,
  sort_order: 0,
  phase: null,
  podium_levels: 0,
  commercial_floors: 0,
  service_floors: 0,
  refuge_floors: 0,
  floor_height_m: null,
  building_height_m: null,
  structural_system: null,
  lift_configuration: null,
  construction_sequence: null,
  design_status: 'draft',
  site_x_m: null,
  site_y_m: null,
  site_rotation: 0,
  ...over,
})

describe('floorKinds', () => {
  it('makes every floor residential when nothing special is set', () => {
    expect(floorKinds(tower({ floors: 4 }))).toEqual([
      'residential',
      'residential',
      'residential',
      'residential',
    ])
  })

  it('puts the podium and commercial floors at the base and the service floors on top', () => {
    const kinds = floorKinds(
      tower({ floors: 8, podium_levels: 2, commercial_floors: 1, service_floors: 1 }),
    )
    expect(kinds.slice(0, 3)).toEqual(['podium', 'podium', 'commercial'])
    expect(kinds[7]).toBe('service')
    expect(kinds.filter((k) => k === 'residential')).toHaveLength(4)
  })

  it('spreads the refuge floors through the floors that are left', () => {
    const kinds = floorKinds(tower({ floors: 12, refuge_floors: 2 }))
    expect(kinds.filter((k) => k === 'refuge')).toHaveLength(2)
    expect(kinds[0]).toBe('residential')
    expect(kinds[11]).toBe('residential')
  })

  it('keeps the counts it was given even when they fill the building', () => {
    const kinds = floorKinds(
      tower({ floors: 3, podium_levels: 1, commercial_floors: 1, refuge_floors: 5 }),
    )
    expect(kinds).toEqual(['podium', 'commercial', 'refuge'])
  })

  it('draws a clubhouse in one colour', () => {
    expect(floorKinds(tower({ kind: 'clubhouse', floors: 2 }))).toEqual(['amenity', 'amenity'])
  })
})

describe('buildModel', () => {
  it('stacks the floors at the height set for them, with basements below the ground', () => {
    const { buildings, height, assumedHeights } = buildModel([
      tower({ floors: 3, floor_height_m: '3.15', parking_levels: 2 }),
    ])
    const b = buildings[0]
    expect(assumedHeights).toBe(false)
    expect(b.height).toBeCloseTo(9.45)
    expect(height).toBeCloseTo(9.45)
    expect(b.levels).toHaveLength(5)
    expect(b.levels.filter((l) => l.kind === 'basement').map((l) => l.y)).toEqual([-6.4, -3.2])
    const above = b.levels.filter((l) => l.kind !== 'basement')
    expect(above.map((l) => l.y)).toEqual([0, 3.15, 6.3])
  })

  it('works the floor height out from the building height, and says when it had to assume one', () => {
    const fromBuilding = buildModel([tower({ floors: 10, building_height_m: '35' })])
    expect(fromBuilding.buildings[0].height).toBeCloseTo(35)
    expect(fromBuilding.assumedHeights).toBe(false)

    const assumed = buildModel([tower({ floors: 10 })])
    expect(assumed.buildings[0].height).toBe(10 * DEFAULT_FLOOR_HEIGHT)
    expect(assumed.assumedHeights).toBe(true)
  })

  it('lays the buildings out in order without overlapping', () => {
    const { buildings } = buildModel([
      tower({ id: 'c', name: 'C', sort_order: 2 }),
      tower({ id: 'a', name: 'A', sort_order: 0 }),
      tower({ id: 'b', name: 'B', sort_order: 1, kind: 'clubhouse', floors: 2 }),
    ])
    expect(buildings.map((b) => b.id)).toEqual(['a', 'b', 'c'])
    const xs = buildings.map((b) => b.x)
    expect(xs[0]).toBeLessThan(xs[1])
    expect(xs[1]).toBeLessThan(xs[2])
    expect(xs[1] - xs[0]).toBeGreaterThan(20)
    expect(xs[0] + xs[2]).toBeCloseTo(0)
  })

  it('starts a new row after four buildings', () => {
    const { buildings, depth } = buildModel(
      [1, 2, 3, 4, 5].map((n) => tower({ id: `t${n}`, name: `T${n}`, sort_order: n })),
    )
    expect(new Set(buildings.map((b) => b.z)).size).toBe(2)
    expect(depth).toBeGreaterThan(50)
  })

  it('marks approved buildings and copes with none', () => {
    expect(buildModel([tower({ design_status: 'approved' })]).buildings[0].approved).toBe(true)
    const none = buildModel([])
    expect(none.buildings).toEqual([])
    expect(none.height).toBe(0)
  })
})

describe('buildModel: floors, basements and real sizes', () => {
  it('numbers the floors from 1 and the basements from B1, the highest', () => {
    const b = buildModel([tower({ floors: 2, parking_levels: 2 })]).buildings[0]
    expect(b.levels.filter((l) => l.basement > 0).map((l) => l.basement)).toEqual([2, 1])
    expect(b.levels.filter((l) => l.floor > 0).map((l) => l.floor)).toEqual([1, 2])
  })

  it('draws a building at its typical residential floor, not its largest floor', () => {
    const floors = [
      { tower_id: 'a', floor_type: 'podium', area_sqm: '3000' },
      { tower_id: 'a', floor_type: 'residential', area_sqm: '1400' },
      { tower_id: 'a', floor_type: 'residential', area_sqm: '1500' },
      { tower_id: 'a', floor_type: 'residential', area_sqm: '1450' },
      { tower_id: 'b', floor_type: 'podium', area_sqm: '900' },
      { tower_id: 'b', floor_type: 'service', area_sqm: '1200' },
      { tower_id: 'c', floor_type: 'residential', area_sqm: null },
    ]
    const areas = typicalFloorAreas(floors)
    expect(areas.get('a')).toBe(1450)
    // No residential floor entered: the largest floor stands in.
    expect(areas.get('b')).toBe(1200)
    expect(areas.has('c')).toBe(false)
  })

  it('draws a building at its real floor area, and the others at the standard size', () => {
    const { buildings, measured } = buildModel(
      [tower({ id: 'a', name: 'A' }), tower({ id: 'b', name: 'B', sort_order: 1 })],
      new Map([['a', 1600]]),
    )
    expect(measured).toBe(true)
    expect(buildings[0].measured).toBe(true)
    expect(buildings[0].width * buildings[0].depth).toBeCloseTo(1600)
    expect(buildings[1].measured).toBe(false)
    expect(buildings[1].width).toBe(20)
    // Whatever the sizes, the buildings do not overlap.
    expect(buildings[1].x - buildings[0].x).toBeGreaterThan(40)
  })

  it('keeps a very small or very large floor area within sensible bounds', () => {
    const small = buildModel([tower()], new Map([['t1', 4]])).buildings[0]
    const large = buildModel([tower()], new Map([['t1', 1_000_000]])).buildings[0]
    expect(small.width).toBeGreaterThanOrEqual(8)
    expect(large.width).toBeLessThanOrEqual(80)
  })
})

describe('the flats on each floor', () => {
  const approved = { id: 't1', approved: true }
  const draft = { id: 't1', approved: false }
  const floor = { kind: 'residential' as const, floor: 2, basement: 0, y: 3, height: 3 }
  const basement = { kind: 'basement' as const, floor: 0, basement: 1, y: -3, height: 3 }
  const unit = (n: number, floorNo: number, position: number, status = 'open', towerId = 't1') => ({
    id: `u${towerId}${floorNo}${n}`,
    number: `${floorNo}0${n}`,
    towerId,
    floor: floorNo,
    position,
    status,
    type: '2 BHK',
    facing: 'east',
    saleable: 1200,
    price: 6000000,
  })
  const flats = flatsByFloor([
    unit(3, 2, 3, 'registered'),
    unit(1, 2, 1, 'booked'),
    unit(2, 2, 2, 'open'),
    unit(4, 2, 4, 'open'),
    unit(1, 3, 1, 'hold'),
    unit(1, 2, 1, 'open', 't2'),
  ])

  it('groups the flats by building and floor, left to right', () => {
    expect(flats.get('t1:2')?.map((f) => f.number)).toEqual(['201', '202', '203', '204'])
    expect(flats.get('t1:3')).toHaveLength(1)
    expect(flatsIn('t1', flats)).toBe(5)
    expect(flatsIn('t2', flats)).toBe(1)
    expect(flatsIn('t1', undefined)).toBe(0)
  })

  it('draws one block for each flat of a floor, and one for a floor without flats', () => {
    expect(blockColors(approved, floor, 'use', flats)).toEqual(
      Array(4).fill(FLOOR_COLOR.residential),
    )
    expect(blockColors(approved, { ...floor, floor: 9 }, 'use', flats)).toEqual([
      FLOOR_COLOR.residential,
    ])
    expect(blockColors(approved, floor, 'use')).toHaveLength(1)
  })

  it('colours by use, or by whether the design is approved', () => {
    expect(blockColors(draft, floor, 'design')[0]).toBe(DESIGN_COLOR.draft)
    expect(blockColors(approved, floor, 'design')[0]).toBe(DESIGN_COLOR.approved)
  })

  it('colours each flat by where it stands in the sale', () => {
    expect(blockColors(approved, floor, 'sales', flats)).toEqual([
      FLAT_COLOR.booked,
      FLAT_COLOR.open,
      FLAT_COLOR.registered,
      FLAT_COLOR.open,
    ])
  })

  it('shows a floor with no flats, or flats not loaded yet, in one neutral colour', () => {
    expect(blockColors(approved, { ...floor, floor: 9 }, 'sales', flats)).toEqual([NO_FLATS_COLOR])
    expect(blockColors(approved, floor, 'sales')).toEqual([NO_FLATS_COLOR])
  })

  it('keeps a basement its own colour in every view', () => {
    for (const by of ['use', 'design', 'sales'] as const) {
      expect(blockColors(approved, basement, by, flats)).toEqual([FLOOR_COLOR.basement])
    }
  })

  it('lays four flats out as a 2 by 2 of squares, and keeps one to three in a row', () => {
    const four = flatLayout(4)
    expect(four.map((c) => [c.x, c.z, c.w, c.d])).toEqual([
      [-0.25, 0.25, 0.5, 0.5],
      [0.25, 0.25, 0.5, 0.5],
      [-0.25, -0.25, 0.5, 0.5],
      [0.25, -0.25, 0.5, 0.5],
    ])
    expect(four.map((c) => c.row)).toEqual(['front', 'front', 'back', 'back'])
    expect(flatLayout(3).map((c) => [c.w, c.d, c.z])).toEqual([
      [1 / 3, 1, 0],
      [1 / 3, 1, 0],
      [1 / 3, 1, 0],
    ])
    expect(flatLayout(0)).toEqual([])
  })

  it('splits more flats over two rows that fill the plate, the front row taking the extra', () => {
    for (const n of [5, 6, 7, 8, 11]) {
      const cells = flatLayout(n)
      expect(cells).toHaveLength(n)
      const area = cells.reduce((sum, c) => sum + c.w * c.d, 0)
      expect(area).toBeCloseTo(1)
      expect(cells.filter((c) => c.row === 'front')).toHaveLength(Math.ceil(n / 2))
    }
  })

  it('puts a building where the site plan says, turned as asked, and frames the whole site', () => {
    const model = buildModel([
      tower({ id: 'a', name: 'A' }),
      tower({ id: 'b', name: 'B', site_x_m: '120.00', site_y_m: '-30.50', site_rotation: 90 }),
    ])
    const [a, b] = model.buildings
    expect([a.placed, a.rotation]).toEqual([false, 0])
    expect([b.placed, b.x, b.z, b.rotation]).toEqual([true, 120, -30.5, 90])
    // The camera is framed on the far building, not only on the automatic grid.
    expect(model.width).toBeGreaterThan(240)
  })

  it('sums a floor up in words', () => {
    expect(statusSummary(flats.get('t1:2') ?? [])).toBe('2 open, 1 booked, 1 registered')
    expect(flatsText(1)).toBe('1 flat')
    expect(flatsText(4)).toBe('4 flats')
  })

  it('lays the roads on the ground without letting them shrink the buildings in the view', () => {
    const plain = buildModel([tower()])
    expect(plain.roads).toEqual([])
    const { roads, width, depth } = buildModel([tower()], new Map(), [
      {
        id: 'r1',
        name: 'Main',
        x1_m: '-200.00',
        y1_m: '60.00',
        x2_m: '200.00',
        y2_m: '60.00',
        width_m: '8.00',
      },
    ])
    expect(roads).toEqual([{ id: 'r1', name: 'Main', x1: -200, z1: 60, x2: 200, z2: 60, width: 8 }])
    expect(width).toBe(plain.width)
    expect(depth).toBe(plain.depth)
  })
})
