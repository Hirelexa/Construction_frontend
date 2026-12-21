import type { LineDraft, PlanDraft } from '@shared/api/planning'
import { addMonths, moneyInput } from '@shared/api/planning'

/**
 * The editable plan draft. Everything is text while editing (money stays an exact string); the
 * server preview, not this file, computes every total. Pure functions so they can be tested.
 */
export type GridLine = {
  key: string
  month: string // YYYY-MM-01
  tower_id: string
  quantity: string
  area_per_unit_sqft: string
  rate_per_sqft: string
  premium_per_unit: string
  discount_per_unit: string
  payment_plan_id: string
  unit_id?: string
  assignee_id?: string
  channel_id?: string
}
export type GeneralSettings = {
  name: string
  date_from: string
  date_to: string
  currency: string
  owner_id: string
  method: PlanDraft['method']
  scenario_id: string
}
export type Draft = { general: GeneralSettings; lines: GridLine[]; reason: string }

export const emptyDraft = (month: string): Draft => ({
  general: {
    name: '',
    date_from: month,
    date_to: `${addMonths(month.slice(0, 7), 6)}-01`,
    currency: 'INR',
    owner_id: '',
    method: 'tower',
    scenario_id: '',
  },
  lines: [],
  reason: '',
})

let seq = 0
export const newLineKey = (): string => `l${Date.now().toString(36)}${(seq++).toString(36)}`

export type LineProblem = { key: string; field: keyof GridLine | 'line'; message: string }

const DECIMAL = /^(0|[1-9]\d*)(\.\d{1,8})?$/
export function lineProblems(l: GridLine): LineProblem[] {
  const out: LineProblem[] = []
  const bad = (field: keyof GridLine, message: string) => out.push({ key: l.key, field, message })
  if (!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(l.month)) bad('month', 'Pick a month.')
  if (!l.tower_id) bad('tower_id', 'Pick a tower.')
  if (!/^[1-9]\d{0,5}$/.test(l.quantity)) bad('quantity', 'Quantity is a whole number from 1.')
  else if (l.unit_id && l.quantity !== '1') bad('quantity', 'A specific unit is quantity 1.')
  if (!DECIMAL.test(l.area_per_unit_sqft) || Number(l.area_per_unit_sqft) <= 0)
    bad('area_per_unit_sqft', 'Area must be above zero.')
  if (!DECIMAL.test(l.rate_per_sqft) || Number(l.rate_per_sqft) <= 0)
    bad('rate_per_sqft', 'Rate must be above zero.')
  for (const f of ['premium_per_unit', 'discount_per_unit'] as const)
    if (moneyInput(l[f]) === null) bad(f, 'Use an amount with up to two decimals.')
  if (!l.payment_plan_id) bad('payment_plan_id', 'Pick a payment plan.')
  return out
}
export function draftProblems(d: Draft): { general: string[]; lines: LineProblem[] } {
  const g: string[] = []
  const s = d.general
  if (!s.name.trim()) g.push('Name the plan.')
  if (!s.date_from || !s.date_to || s.date_to <= s.date_from)
    g.push('The end month must be after the start month (end is exclusive).')
  if (!s.owner_id) g.push('Choose an owner.')
  if (d.lines.length === 0) g.push('Add at least one line.')
  return { general: g, lines: d.lines.flatMap(lineProblems) }
}

/** The wire body. Money fields are normalised to two decimals; areas and rates stay as typed. */
export function toPlanDraft(d: Draft): PlanDraft {
  const lines: LineDraft[] = d.lines.map((l) => ({
    month: l.month,
    tower_id: l.tower_id,
    quantity: Number(l.quantity),
    area_per_unit_sqft: l.area_per_unit_sqft,
    rate_per_sqft: l.rate_per_sqft,
    premium_per_unit: moneyInput(l.premium_per_unit) ?? '0.00',
    discount_per_unit: moneyInput(l.discount_per_unit) ?? '0.00',
    payment_plan_id: l.payment_plan_id,
    ...(l.unit_id ? { unit_id: l.unit_id } : {}),
    ...(l.assignee_id ? { assignee_id: l.assignee_id } : {}),
    ...(l.channel_id ? { channel_id: l.channel_id } : {}),
  }))
  return {
    name: d.general.name.trim(),
    date_from: d.general.date_from,
    date_to: d.general.date_to,
    currency: d.general.currency,
    owner_id: d.general.owner_id,
    method: d.general.method,
    ...(d.general.scenario_id ? { scenario_id: d.general.scenario_id } : {}),
    lines,
  }
}

/** Copy every line of `from` into `to`, without disturbing existing lines of `to`. */
export function copyMonth(lines: GridLine[], from: string, to: string): GridLine[] {
  if (from === to) return lines
  const copies = lines
    .filter((l) => l.month === from)
    .map((l) => ({ ...l, month: to, key: newLineKey() }))
  return [...lines, ...copies]
}
/** Set one field on the lines `keys` (bulk edit). */
export function bulkSet(
  lines: GridLine[],
  keys: ReadonlySet<string>,
  field: keyof GridLine,
  value: string,
): GridLine[] {
  return lines.map((l) => (keys.has(l.key) ? { ...l, [field]: value } : l))
}
export const removeLines = (lines: GridLine[], keys: ReadonlySet<string>): GridLine[] =>
  lines.filter((l) => !keys.has(l.key))

/** Undo history: snapshots of the lines, kept only until the plan is submitted. */
export class History<T> {
  private past: T[] = []
  constructor(private readonly limit = 100) {}
  push(state: T): void {
    this.past.push(state)
    if (this.past.length > this.limit) this.past.shift()
  }
  undo(): T | undefined {
    return this.past.pop()
  }
  get canUndo(): boolean {
    return this.past.length > 0
  }
  clear(): void {
    this.past = []
  }
}

export const PASTE_COLUMNS = [
  'quantity',
  'area_per_unit_sqft',
  'rate_per_sqft',
  'premium_per_unit',
  'discount_per_unit',
] as const
export type PasteResult = {
  updates: { index: number; field: (typeof PASTE_COLUMNS)[number]; value: string }[]
  errors: { row: number; message: string }[]
}
/** Tab/newline text from a spreadsheet, pasted into the grid starting at `startRow`/`startCol`. */
export function parsePaste(
  text: string,
  startRow: number,
  startCol: number,
  lineCount: number,
): PasteResult {
  const updates: PasteResult['updates'] = []
  const errors: PasteResult['errors'] = []
  const rows = text.replace(/\r/g, '').replace(/\n$/, '').split('\n')
  rows.forEach((row, r) => {
    const index = startRow + r
    if (index >= lineCount) {
      errors.push({ row: index + 1, message: 'Beyond the last line; add lines first.' })
      return
    }
    row.split('\t').forEach((cell, c) => {
      const field = PASTE_COLUMNS[startCol + c]
      if (!field) {
        errors.push({ row: index + 1, message: 'More columns than the grid has.' })
        return
      }
      const value = cell.replace(/[,\s₹]/g, '')
      const ok =
        field === 'quantity'
          ? /^[1-9]\d{0,5}$/.test(value)
          : field === 'premium_per_unit' || field === 'discount_per_unit'
            ? moneyInput(value) !== null
            : DECIMAL.test(value) && Number(value) > 0
      if (ok) updates.push({ index, field, value })
      else
        errors.push({
          row: index + 1,
          message: `"${cell}" is not valid for ${field.replace(/_/g, ' ')}.`,
        })
    })
  })
  return { updates, errors }
}
