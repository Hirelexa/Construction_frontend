/**
 * Column mapping and local checks for a sales-plan workbook. The server previews and validates
 * authoritatively; these checks only help the person fix a file before uploading it, and find
 * duplicates the server would also reject. Cells arrive as strings (first sheet only).
 */
export const SALES_IMPORT_FIELDS = [
  { id: 'month', label: 'Month', required: true },
  { id: 'tower', label: 'Tower', required: true },
  { id: 'area_per_unit_sqft', label: 'Area per unit (sq ft)', required: true },
  { id: 'rate_per_sqft', label: 'Rate per sq ft', required: true },
  { id: 'quantity', label: 'Units sold', required: false },
  { id: 'premium_per_unit', label: 'Premium per unit', required: false },
  { id: 'discount_per_unit', label: 'Discount per unit', required: false },
  { id: 'payment_plan', label: 'Payment plan', required: false },
] as const
export type ImportField = (typeof SALES_IMPORT_FIELDS)[number]['id']

export type SheetColumn = {
  index: number
  letter: string
  heading: string
  /** What is sent to the server: the heading, or the letter when the column has no heading. */
  binding: string
}

export const columnLetter = (index: number): string => {
  let n = index + 1
  let out = ''
  while (n > 0) {
    out = String.fromCharCode(65 + ((n - 1) % 26)) + out
    n = Math.floor((n - 1) / 26)
  }
  return out
}

const isTextCell = (c: string) => c.trim() !== '' && Number.isNaN(Number(c.replace(/,/g, '')))

/** The header is the first row with at least three text cells. */
export function findHeaderRow(rows: readonly string[][]): number {
  const at = rows.findIndex((r) => r.filter(isTextCell).length >= 3)
  return at
}

export function describeColumns(rows: readonly string[][], headerRow: number): SheetColumn[] {
  const header = rows[headerRow] ?? []
  const width = Math.max(header.length, ...rows.slice(headerRow + 1).map((r) => r.length), 0)
  return Array.from({ length: width }, (_, i) => {
    const heading = (header[i] ?? '').trim()
    const letter = columnLetter(i)
    return { index: i, letter, heading, binding: heading || letter }
  })
}

const GUESS: Record<ImportField, RegExp> = {
  month: /^month|period/i,
  tower: /tower|block|building/i,
  area_per_unit_sqft: /^(size|area|saleable|sq\.?\s?ft)/i,
  rate_per_sqft: /(avg\.?\s*)?(price|rate)/i,
  quantity: /^(qty|quantity|units?|no\.? of)/i,
  premium_per_unit: /premium/i,
  discount_per_unit: /discount/i,
  payment_plan: /plan/i,
}

/** Best-effort binding of fields to columns; the person confirms or changes every one. */
export function suggestBindings(
  cols: readonly SheetColumn[],
): Partial<Record<ImportField, string>> {
  const out: Partial<Record<ImportField, string>> = {}
  const used = new Set<number>()
  for (const f of SALES_IMPORT_FIELDS) {
    const hit = cols.find((c) => !used.has(c.index) && c.heading && GUESS[f.id].test(c.heading))
    if (hit) {
      out[f.id] = hit.binding
      used.add(hit.index)
    }
  }
  // A month column with no heading (month names written once per group) is the first blank column.
  if (!out.month) {
    const blank = cols.find((c) => !c.heading && !used.has(c.index))
    if (blank) out.month = blank.binding
  }
  return out
}

export type RowIssue = { row: number; field: string; message: string }
export type LocalCheck = {
  rowsRead: number
  issues: RowIssue[]
  /** Rows whose month and tower repeat an earlier row. */
  duplicates: { row: number; first: number; key: string }[]
}

const SUMMARY = /^(grand\s+)?(total|sum|subtotal|average|avg)\b/i
const num = (s: string): number | null => {
  const t = s.replace(/,/g, '').trim()
  if (t === '') return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

/** Sheet row numbers are 1-based (as in Excel), matching the server's row numbers. */
export function checkSalesRows(
  rows: readonly string[][],
  headerRow: number,
  cols: readonly SheetColumn[],
  bind: Partial<Record<ImportField, string>>,
): LocalCheck {
  const at = (f: ImportField) => cols.find((c) => c.binding === bind[f])?.index
  const [mI, tI, aI, rI, qI] = (
    ['month', 'tower', 'area_per_unit_sqft', 'rate_per_sqft', 'quantity'] as const
  ).map(at)
  const issues: RowIssue[] = []
  const seen = new Map<string, number>()
  const duplicates: LocalCheck['duplicates'] = []
  let month = ''
  let read = 0
  rows.slice(headerRow + 1).forEach((cells, i) => {
    const row = headerRow + 2 + i
    const tower = tI === undefined ? '' : (cells[tI] ?? '').trim()
    const m = mI === undefined ? '' : (cells[mI] ?? '').trim()
    if (m) month = m
    if (!tower || SUMMARY.test(tower) || SUMMARY.test(month)) return
    read += 1
    for (const [idx, field, label] of [
      [aI, 'area_per_unit_sqft', 'Area'],
      [rI, 'rate_per_sqft', 'Rate'],
    ] as const) {
      const v = idx === undefined ? null : num(cells[idx] ?? '')
      if (v === null) issues.push({ row, field, message: `${label} is missing or not a number.` })
      else if (v <= 0) issues.push({ row, field, message: `${label} must be above zero.` })
    }
    if (qI !== undefined) {
      const q = num(cells[qI] ?? '')
      if (q !== null && (!Number.isInteger(q) || q < 0))
        issues.push({ row, field: 'quantity', message: 'Units sold must be a whole number.' })
    }
    const key = `${month.toLowerCase()}|${tower.toLowerCase()}`
    const first = seen.get(key)
    if (first !== undefined) duplicates.push({ row, first, key: `${month} · ${tower}` })
    else seen.set(key, row)
  })
  return { rowsRead: read, issues, duplicates }
}
