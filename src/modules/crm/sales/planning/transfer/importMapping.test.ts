import { describe, expect, it } from 'vitest'
import {
  checkSalesRows,
  columnLetter,
  describeColumns,
  findHeaderRow,
  suggestBindings,
} from './importMapping'

/** The shape of "Marketing Projections for 6 Months.xlsx" (Sales sheet): months in column A. */
const sheet: string[][] = [
  ['', '', '', '', 'Current Status'],
  ['', '', '', '', 'Tower-A', '0.45'],
  ['', 'Tower', 'Size', 'Avg Price', 'Flat Cost', 'Nov', 'Dec', 'Jan'],
  ['November', 'A', '2450', '7900', '19355000', '1935500'],
  ['', 'B', '2285', '7950', '18165750', '1816575'],
  ['', 'C', '1875', '8000', '15000000'],
  ['December', 'A', '2070', '8000', '16560000'],
  ['', 'A', '2070', '8000', '16560000'],
  ['', '', '37800', '', '302628000'],
]

describe('sales import mapping', () => {
  it('names columns with letters beyond Z', () => {
    expect([0, 25, 26, 27].map(columnLetter)).toEqual(['A', 'Z', 'AA', 'AB'])
  })
  it('finds the header row and uses the letter for a column with no heading', () => {
    const at = findHeaderRow(sheet)
    expect(at).toBe(2)
    const cols = describeColumns(sheet, at)
    expect(cols[0]).toMatchObject({ letter: 'A', heading: '', binding: 'A' })
    expect(cols[1].binding).toBe('Tower')
  })
  it('suggests the workbook mapping, with the blank month column', () => {
    const cols = describeColumns(sheet, 2)
    expect(suggestBindings(cols)).toMatchObject({
      month: 'A',
      tower: 'Tower',
      area_per_unit_sqft: 'Size',
      rate_per_sqft: 'Avg Price',
    })
  })
  it('reads rows, ignores the summary row, and reports duplicates by row', () => {
    const cols = describeColumns(sheet, 2)
    const r = checkSalesRows(sheet, 2, cols, suggestBindings(cols))
    expect(r.rowsRead).toBe(5)
    expect(r.issues).toEqual([])
    expect(r.duplicates).toEqual([{ row: 8, first: 7, key: 'December · A' }])
  })
  it('flags a missing rate and a fractional unit count with the sheet row number', () => {
    const rows = [
      ['Month', 'Tower', 'Size', 'Rate', 'Qty'],
      ['Nov', 'A', '2450', '', '2'],
      ['Nov', 'B', '2285', '7950', '1.5'],
    ]
    const cols = describeColumns(rows, 0)
    const r = checkSalesRows(rows, 0, cols, suggestBindings(cols))
    expect(r.issues).toEqual([
      { row: 2, field: 'rate_per_sqft', message: 'Rate is missing or not a number.' },
      { row: 3, field: 'quantity', message: 'Units sold must be a whole number.' },
    ])
  })
})
