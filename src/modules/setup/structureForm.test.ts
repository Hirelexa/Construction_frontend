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
