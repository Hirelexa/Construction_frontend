import { describe, expect, it } from 'vitest'
import { ApiError } from '@shared/api/client'
import {
  emptyRow,
  explainGenerateError,
  formProblem,
  previewRow,
  suggestName,
  toPayload,
  toTwoDecimals,
  totalFlats,
  validateRows,
  type TowerRow,
} from './structureForm'

const row = (over: Partial<TowerRow> = {}): TowerRow => ({
  ...emptyRow('A'),
  floors: '10',
  flatsPerFloor: '4',
  unitTypeId: 'k1',
  carpet: '800',
  saleable: '1000',
  rate: '5000',
  ...over,
})
const errorsOf = (r: TowerRow, existing: string[] = []) =>
  validateRows([r], existing, ['k1'])[r.key] ?? {}

describe('suggestName', () => {
  it('suggests the first unused letter', () => {
    expect(suggestName([])).toBe('A')
    expect(suggestName(['A', 'B'])).toBe('C')
    expect(suggestName(['a'])).toBe('B')
    expect(suggestName([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'])).toBe('T27')
  })
})

describe('previewRow and totals', () => {
  it('gives the flat count and the first and last flat numbers', () => {
    expect(previewRow(row())).toEqual({ flats: 40, first: 'A-0101', last: 'A-1004' })
    expect(previewRow(row({ name: ' B ', floors: '100', flatsPerFloor: '20' }))).toEqual({
      flats: 2000,
      first: 'B-0101',
      last: 'B-10020',
    })
  })

  it('has no preview until the numbers are valid', () => {
    expect(previewRow(row({ floors: '' }))).toBeNull()
    expect(previewRow(row({ floors: '101' }))).toBeNull()
    expect(previewRow(row({ flatsPerFloor: '21' }))).toBeNull()
    expect(previewRow(row({ name: '' }))).toBeNull()
    expect(previewRow(row({ floors: '2.5' }))).toBeNull()
  })

  it('adds the flats of every filled row', () => {
    expect(totalFlats([row(), row({ floors: '14' }), row({ floors: '' })])).toBe(96)
  })
})

describe('toTwoDecimals', () => {
  it('writes plain numbers with two decimals, on the text', () => {
    expect(toTwoDecimals('800')).toBe('800.00')
    expect(toTwoDecimals('1,000.5')).toBe('1000.50')
    expect(toTwoDecimals(' 0.1 ')).toBe('0.10')
    expect(toTwoDecimals('007.25')).toBe('7.25')
    expect(toTwoDecimals('12345678901234.99')).toBe('12345678901234.99')
  })

  it('rejects anything else', () => {
    for (const bad of ['', 'abc', '1.234', '-5', '1e3', '.5', '5.']) {
      expect(toTwoDecimals(bad), bad).toBeNull()
    }
  })
})

describe('validateRows', () => {
  it('accepts a good row', () => {
    expect(errorsOf(row())).toEqual({})
  })

  it('checks the tower name', () => {
    expect(errorsOf(row({ name: ' ' })).name).toMatch(/name/i)
    expect(errorsOf(row({ name: 'x'.repeat(41) })).name).toMatch(/40/)
    expect(errorsOf(row({ name: 'a' }), ['A']).name).toMatch(/already exists/)
    const a = row()
    const b = row({ name: ' a ' })
    const found = validateRows([a, b], [], ['k1'])
    expect(found[a.key]?.name).toMatch(/share a name/)
    expect(found[b.key]?.name).toMatch(/share a name/)
  })

  it('checks floors and flats per floor', () => {
    for (const bad of ['', '0', '101', '1.5', '-1', 'x']) {
      expect(errorsOf(row({ floors: bad })).floors, bad).toMatch(/1 to 100/)
    }
    for (const bad of ['', '0', '21', '2.5']) {
      expect(errorsOf(row({ flatsPerFloor: bad })).flatsPerFloor, bad).toMatch(/1 to 20/)
    }
    expect(errorsOf(row({ floors: '100', flatsPerFloor: '20' }))).toEqual({})
    expect(errorsOf(row({ floors: '1', flatsPerFloor: '1' }))).toEqual({})
  })

  it('checks the flat type', () => {
    expect(errorsOf(row({ unitTypeId: '' })).unitTypeId).toBeDefined()
    expect(errorsOf(row({ unitTypeId: 'gone' })).unitTypeId).toBeDefined()
  })

  it('checks the areas and the rate', () => {
    expect(errorsOf(row({ carpet: '0' })).carpet).toBeDefined()
    expect(errorsOf(row({ carpet: '' })).carpet).toBeDefined()
    expect(errorsOf(row({ saleable: 'abc' })).saleable).toBeDefined()
    expect(errorsOf(row({ carpet: '900', saleable: '899.99' })).saleable).toMatch(/smaller/)
    expect(errorsOf(row({ carpet: '900', saleable: '900' }))).toEqual({})
    expect(errorsOf(row({ carpet: '123456789' })).carpet).toBeDefined()
    expect(errorsOf(row({ rate: '-1' })).rate).toBeDefined()
    expect(errorsOf(row({ rate: '0' }))).toEqual({})
    expect(errorsOf(row({ rate: '1.234' })).rate).toBeDefined()
  })
})

describe('formProblem', () => {
  it('limits the towers and the flats of one call', () => {
    expect(formProblem([])).toMatch(/at least one/)
    expect(formProblem(Array.from({ length: 21 }, () => row({ floors: '1' })))).toMatch(/20 towers/)
    expect(formProblem(Array.from({ length: 20 }, () => row({ floors: '1' })))).toBeNull()
    const big = [
      row({ floors: '100', flatsPerFloor: '20' }),
      row({ floors: '50', flatsPerFloor: '20' }),
    ]
    expect(formProblem(big)).toBeNull() // exactly 3000
    expect(formProblem([...big, row({ floors: '1', flatsPerFloor: '1' })])).toMatch(/3,000/)
  })
})

describe('toPayload', () => {
  it('sends numbers as numbers and money as two-decimal strings', () => {
    expect(
      toPayload([row({ name: ' A ', carpet: '800.5', saleable: '1,000', rate: '5000' })]),
    ).toEqual([
      {
        name: 'A',
        floors: 10,
        flats_per_floor: 4,
        unit_type_id: 'k1',
        carpet_area: '800.50',
        saleable_area: '1000.00',
        base_rate: '5000.00',
      },
    ])
  })
})

describe('explainGenerateError', () => {
  it('speaks plainly about each failure', () => {
    expect(explainGenerateError(new ApiError(403, 'forbidden', 'No.'))).toMatch(/permission/)
    expect(explainGenerateError(new ApiError(409, 'conflict', 'Tower A exists.'))).toMatch(
      /already exists in this project.*Tower A exists\./,
    )
    expect(
      explainGenerateError(new ApiError(422, 'validation_error', 'Too many', undefined, ['x'])),
    ).toMatch(/numbers entered.*Too many x/)
    expect(explainGenerateError(new ApiError(500, 'boom', 'Server broke.'))).toBe('Server broke.')
    expect(explainGenerateError(new Error('x'))).toMatch(/Something went wrong/)
  })
})

describe('parking set up with a tower', () => {
  it('leaves parking out when none is asked for, and sends the levels and bays when it is', () => {
    expect(toPayload([row()])[0]).not.toHaveProperty('parking_levels')
    expect(toPayload([row({ parkingLevels: '2', baysPerLevel: '30' })])[0]).toMatchObject({
      parking_levels: 2,
      bays_per_level: 30,
    })
  })

  it('checks the levels and the bays against the server limits', () => {
    expect(errorsOf(row({ parkingLevels: '2', baysPerLevel: '30' }))).toEqual({})
    expect(errorsOf(row({ parkingLevels: '11' })).parkingLevels).toMatch(/0 to 10/)
    expect(errorsOf(row({ parkingLevels: '1', baysPerLevel: '501' })).baysPerLevel).toMatch(
      /0 to 500/,
    )
    expect(errorsOf(row({ baysPerLevel: '5' })).parkingLevels).toMatch(/number of parking levels/)
    expect(errorsOf(row({ parkingLevels: '10', baysPerLevel: '300' })).baysPerLevel).toMatch(
      /at most 2,000 bays/,
    )
    expect(errorsOf(row({ parkingLevels: 'x' })).parkingLevels).toBeDefined()
  })
})

describe('a tower that mixes flat types', () => {
  const mixed = (over: Partial<TowerRow> = {}): TowerRow => ({
    ...row({ floors: '4', flatsPerFloor: '', unitTypeId: '', carpet: '', saleable: '', rate: '' }),
    mixed: true,
    groups: [
      { key: 'g1', from: '1', to: '2', flats: ['k1', 'k2', 'k2'] },
      { key: 'g2', from: '3', to: '4', flats: ['k2'] },
    ],
    specs: {
      k1: { carpet: '1200', saleable: '1500', rate: '6500' },
      k2: { carpet: '800', saleable: '1000', rate: '6000' },
    },
    ...over,
  })
  const check = (r: TowerRow) => validateRows([r], [], ['k1', 'k2'])[r.key] ?? {}

  it('counts the flats of every group and names the first and last', () => {
    expect(previewRow(mixed())).toEqual({ flats: 8, first: 'A-0101', last: 'A-0401' })
    expect(totalFlats([mixed(), row()])).toBe(48)
  })

  it('sends one entry per flat position with its type, areas and rate', () => {
    expect(toPayload([mixed()])[0]).toEqual({
      name: 'A',
      floors: 4,
      floor_groups: [
        {
          from_floor: 1,
          to_floor: 2,
          flats: [
            {
              unit_type_id: 'k1',
              carpet_area: '1200.00',
              saleable_area: '1500.00',
              base_rate: '6500.00',
            },
            {
              unit_type_id: 'k2',
              carpet_area: '800.00',
              saleable_area: '1000.00',
              base_rate: '6000.00',
            },
            {
              unit_type_id: 'k2',
              carpet_area: '800.00',
              saleable_area: '1000.00',
              base_rate: '6000.00',
            },
          ],
        },
        {
          from_floor: 3,
          to_floor: 4,
          flats: [
            {
              unit_type_id: 'k2',
              carpet_area: '800.00',
              saleable_area: '1000.00',
              base_rate: '6000.00',
            },
          ],
        },
      ],
    })
  })

  it('accepts a complete pattern and keeps the parking fields', () => {
    expect(check(mixed())).toEqual({})
    expect(toPayload([mixed({ parkingLevels: '2', baysPerLevel: '5' })])[0]).toMatchObject({
      parking_levels: 2,
      bays_per_level: 5,
    })
  })

  it('wants every floor in exactly one group', () => {
    const groups = (...spans: [string, string][]) =>
      spans.map(([from, to], i) => ({ key: `g${i}`, from, to, flats: ['k1'] }))
    expect(check(mixed({ groups: groups(['1', '2']) })).groups).toMatch(/Floor 3 is not in any/)
    expect(check(mixed({ groups: groups(['2', '4']) })).groups).toMatch(/Floor 1 is not in any/)
    expect(check(mixed({ groups: groups(['1', '3'], ['3', '4']) })).groups).toMatch(
      /Floor 3 is in more than one/,
    )
    expect(check(mixed({ groups: groups(['1', '5']) })).groups).toMatch(/1 to 4/)
    expect(check(mixed({ groups: groups(['3', '1']) })).groups).toMatch(/the first not after/)
    expect(check(mixed({ groups: [] })).groups).toMatch(/Add the floors/)
  })

  it('wants a known type for every flat and areas for every type used', () => {
    const open = mixed({ groups: [{ key: 'g', from: '1', to: '4', flats: ['k1', ''] }] })
    expect(check(open).groups).toMatch(/choose a flat type for every flat/)
    expect(check(mixed({ specs: {} }))['spec:k1:carpet']).toMatch(/carpet area/)
    const small = { carpet: '900', saleable: '800', rate: '1' }
    expect(check(mixed({ specs: { k1: small, k2: small } }))['spec:k2:saleable']).toMatch(
      /smaller than the carpet/,
    )
  })

  it('does not ask a mixed tower for the fields it replaces', () => {
    // The single-type fields are empty and hidden for a mixed tower: they must not block it.
    const e = check(
      mixed({ carpet: '', saleable: '', rate: '', unitTypeId: '', flatsPerFloor: '' }),
    )
    expect(e).toEqual({})
    expect(e).not.toHaveProperty('flatsPerFloor')
    expect(e).not.toHaveProperty('unitTypeId')
    expect(e).not.toHaveProperty('carpet')
  })
})

describe('a clubhouse or other building', () => {
  const club = (over: Partial<TowerRow> = {}): TowerRow =>
    ({ ...emptyRow('Clubhouse'), kind: 'clubhouse', floors: '2', ...over }) as TowerRow

  it('needs only a name and floors, and sends only those and its kind', () => {
    expect(errorsOf(club())).toEqual({})
    expect(toPayload([club()])[0]).toEqual({ name: 'Clubhouse', floors: 2, kind: 'clubhouse' })
    expect(errorsOf(club({ floors: '' })).floors).toBeDefined()
    expect(errorsOf(club({ name: ' ' })).name).toBeDefined()
  })

  it('has no flats, so it adds nothing to the flat count', () => {
    expect(previewRow(club())).toBeNull()
    expect(totalFlats([club(), row()])).toBe(40)
  })
})

describe('naming the floors of a clubhouse', () => {
  const club = (facilities: TowerRow['facilities']): TowerRow =>
    ({ ...emptyRow('Clubhouse'), kind: 'clubhouse', floors: '3', facilities }) as TowerRow

  it('sends only the floors that were named, with their floor numbers', () => {
    const payload = toPayload([
      club([
        { name: 'Swimming pool', kind: 'swimming_pool' },
        { name: '  ', kind: 'gym' },
        { name: ' Party hall ', kind: 'party_hall' },
      ]),
    ])[0]
    expect(payload).toEqual({
      name: 'Clubhouse',
      floors: 3,
      kind: 'clubhouse',
      facilities: [
        { floor: 1, name: 'Swimming pool', kind: 'swimming_pool' },
        { floor: 3, name: 'Party hall', kind: 'party_hall' },
      ],
    })
  })

  it('sends none when no floor was named, or when floors were cut after naming them', () => {
    expect(toPayload([club([])])[0]).not.toHaveProperty('facilities')
    const fewer = { ...club([{ name: 'Gym', kind: 'gym' }]), floors: '0' }
    expect(toPayload([fewer])[0]).not.toHaveProperty('facilities')
  })

  it('refuses a floor name that is too long', () => {
    expect(errorsOf(club([{ name: 'x'.repeat(61), kind: 'other' }])).facilities).toMatch(/60/)
    expect(errorsOf(club([{ name: 'x'.repeat(60), kind: 'other' }]))).toEqual({})
  })
})
