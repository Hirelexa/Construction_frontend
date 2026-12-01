/**
 * The towers form without the screen: what a row holds, the live preview, the checks that mirror
 * the server's limits, and the exact request body. Everything is plain functions, so it is tested
 * without rendering.
 */
import { ApiError, errorMessage } from '@shared/api/client'
import { LIMITS, type GenerateTower } from './setupApi'
import { towerLabel } from '@shared/utils/format'

/** One row of the form. Every field is what the person typed; `key` only identifies the row. */
export type TowerRow = {
  key: string
  name: string
  floors: string
  flatsPerFloor: string
  unitTypeId: string
  carpet: string
  saleable: string
  rate: string
}

export type RowField =
  'name' | 'floors' | 'flatsPerFloor' | 'unitTypeId' | 'carpet' | 'saleable' | 'rate'
export type RowErrors = Partial<Record<RowField, string>>

export type Preview = { flats: number; first: string; last: string }

let counter = 0
export const newRowKey = (): string => `row-${++counter}`

export const emptyRow = (name = ''): TowerRow => ({
  key: newRowKey(),
  name,
  floors: '',
  flatsPerFloor: '',
  unitTypeId: '',
  carpet: '',
  saleable: '',
  rate: '',
})

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

/** "A", "B", ... the first letter no existing tower and no other row uses; "T27" after Z. */
export function suggestName(taken: readonly string[]): string {
  const used = new Set(taken.map((n) => n.trim().toLowerCase()))
  for (const letter of LETTERS) if (!used.has(letter.toLowerCase())) return letter
  for (let n = LETTERS.length + 1; ; n++) if (!used.has(`t${n}`)) return `T${n}`
}

const WHOLE = /^\d+$/

/** A whole number from what was typed, or null when it is empty, fractional or negative. */
export function wholeNumber(text: string): number | null {
  const t = text.trim()
  return WHOLE.test(t) ? Number(t) : null
}

const two = (n: number): string => String(n).padStart(2, '0')

/** The flat count and the first and last flat numbers; null until floors and flats are valid. */
export function previewRow(row: TowerRow): Preview | null {
  const floors = wholeNumber(row.floors)
  const per = wholeNumber(row.flatsPerFloor)
  const name = row.name.trim()
  if (!name || floors === null || per === null) return null
  if (floors < 1 || floors > LIMITS.floors || per < 1 || per > LIMITS.flatsPerFloor) return null
  return {
    flats: floors * per,
    first: `${name}-${two(1)}${two(1)}`,
    last: `${name}-${two(floors)}${two(per)}`,
  }
}

/** The flats in all rows whose floors and flats per floor are filled in (even over the limit). */
export function totalFlats(rows: readonly TowerRow[]): number {
  return rows.reduce((sum, r) => {
    const floors = wholeNumber(r.floors)
    const per = wholeNumber(r.flatsPerFloor)
    return floors === null || per === null ? sum : sum + floors * per
  }, 0)
}

const MONEY = /^\d+(\.\d{1,2})?$/

/**
 * "1,000", "800" or "800.5" as "1000.00", "800.00" or "800.50", or null when it is not a plain
 * number with at most two decimals. Done on the text, so nothing passes through a float.
 */
export function toTwoDecimals(text: string): string | null {
  const t = text.replace(/[,\s]/g, '')
  if (!MONEY.test(t)) return null
  const [whole, fraction = ''] = t.split('.')
  return `${whole.replace(/^0+(?=\d)/, '')}.${fraction.padEnd(2, '0')}`
}

const AREA_MAX_DIGITS = 8 // the server stores areas with 10 digits, 2 of them decimals
const RATE_MAX_DIGITS = 12 // and money with 14

const intDigits = (value: string): number => value.split('.')[0].length

const isZero = (value: string): boolean => /^0+\.00$/.test(value)

/** Compare two normalised "n.nn" strings numerically without floats. */
function compare(a: string, b: string): number {
  const [aw, af] = a.split('.')
  const [bw, bf] = b.split('.')
  if (aw.length !== bw.length) return aw.length - bw.length
  return (aw + af).localeCompare(bw + bf)
}

/** Everything wrong with the rows, by row key. An empty object means the form can be sent. */
export function validateRows(
  rows: readonly TowerRow[],
  existingNames: readonly string[],
  knownTypeIds: readonly string[],
): Record<string, RowErrors> {
  const result: Record<string, RowErrors> = {}
  const existing = new Set(existingNames.map((n) => n.trim().toLowerCase()))
  const seen = new Map<string, number>()
  for (const r of rows) {
    const n = r.name.trim().toLowerCase()
    if (n) seen.set(n, (seen.get(n) ?? 0) + 1)
  }

  for (const r of rows) {
    const e: RowErrors = {}
    const name = r.name.trim()
    if (!name) e.name = 'Give the tower a name, for example A.'
    else if (name.length > LIMITS.nameLength)
      e.name = `Use at most ${LIMITS.nameLength} characters.`
    else if (existing.has(name.toLowerCase())) e.name = `${towerLabel(name)} already exists.`
    else if ((seen.get(name.toLowerCase()) ?? 0) > 1) e.name = 'Two towers cannot share a name.'

    const floors = wholeNumber(r.floors)
    if (floors === null || floors < 1 || floors > LIMITS.floors)
      e.floors = `Enter a whole number from 1 to ${LIMITS.floors}.`
    const per = wholeNumber(r.flatsPerFloor)
    if (per === null || per < 1 || per > LIMITS.flatsPerFloor)
      e.flatsPerFloor = `Enter a whole number from 1 to ${LIMITS.flatsPerFloor}.`

    if (!r.unitTypeId || !knownTypeIds.includes(r.unitTypeId)) e.unitTypeId = 'Choose a flat type.'

    const carpet = toTwoDecimals(r.carpet)
    const saleable = toTwoDecimals(r.saleable)
    const rate = toTwoDecimals(r.rate)
    if (carpet === null || isZero(carpet) || intDigits(carpet) > AREA_MAX_DIGITS)
      e.carpet = 'Enter the carpet area in sq ft, more than 0.'
    if (saleable === null || isZero(saleable) || intDigits(saleable) > AREA_MAX_DIGITS)
      e.saleable = 'Enter the saleable area in sq ft, more than 0.'
    else if (carpet !== null && !e.carpet && compare(saleable, carpet) < 0)
      e.saleable = 'Saleable area cannot be smaller than the carpet area.'
    if (rate === null || intDigits(rate) > RATE_MAX_DIGITS)
      e.rate = 'Enter the rate per sq ft, 0 or more.'

    if (Object.keys(e).length > 0) result[r.key] = e
  }
  return result
}

/** A problem with the whole form rather than one row, or null. */
export function formProblem(rows: readonly TowerRow[]): string | null {
  if (rows.length === 0) return 'Add at least one tower.'
  if (rows.length > LIMITS.towers)
    return `You can create at most ${LIMITS.towers} towers at a time.`
  const total = totalFlats(rows)
  if (total > LIMITS.flats)
    return `That is ${total.toLocaleString('en-IN')} flats. You can create at most ${LIMITS.flats.toLocaleString('en-IN')} at a time; create the rest in a second round.`
  return null
}

/** The request body. Call only when `validateRows` found nothing. */
export function toPayload(rows: readonly TowerRow[]): GenerateTower[] {
  return rows.map((r) => ({
    name: r.name.trim(),
    floors: Number(r.floors.trim()),
    flats_per_floor: Number(r.flatsPerFloor.trim()),
    unit_type_id: r.unitTypeId,
    carpet_area: toTwoDecimals(r.carpet) ?? '',
    saleable_area: toTwoDecimals(r.saleable) ?? '',
    base_rate: toTwoDecimals(r.rate) ?? '',
  }))
}

export const plural = (n: number, one: string, many = `${one}s`): string =>
  `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`

/** Words for what the server said when creating towers failed. */
export function explainGenerateError(error: unknown): string {
  if (!(error instanceof ApiError)) return errorMessage(error)
  const detail = [error.message, ...error.details].filter(Boolean)
  const why = detail.length > 0 ? ` ${[...new Set(detail)].join(' ')}` : ''
  if (error.status === 403)
    return 'You do not have permission to create towers and flats. Ask an Administrator who manages inventory.'
  if (error.status === 409)
    return `A tower with one of these names already exists in this project. Change the name and try again.${why}`
  if (error.status === 422)
    return `The towers could not be created because of the numbers entered.${why}`
  return error.message
}
