/**
 * The towers form without the screen: what a row holds, the live preview, the checks that mirror
 * the server's limits, and the exact request body. Everything is plain functions, so it is tested
 * without rendering.
 */
import { ApiError, errorMessage } from '@shared/api/client'
import { LIMITS, type BuildingKind, type GenerateTower } from './setupApi'
import { towerLabel } from '@shared/utils/format'

/** Floors `from` to `to` that share a pattern: the flat type at position 1, 2, 3 ... ('' = unset). */
export type GroupRow = { key: string; from: string; to: string; flats: string[] }

/** The areas and rate of one flat type in a tower that mixes types. */
export type SpecRow = { carpet: string; saleable: string; rate: string }

/** One row of the form. Every field is what the person typed; `key` only identifies the row. */
export type TowerRow = {
  key: string
  /** What each floor of a clubhouse or other building is, floor 1 first; left empty or short is
   *  fine, an unnamed floor is simply not named. */
  facilities: { name: string; kind: string }[]
  /** A tower of flats, or a clubhouse or other building that has floors and no flats. */
  kind: BuildingKind
  /** A tower that mixes flat types: the floor groups and each type's areas replace the fields
   *  `flatsPerFloor`, `unitTypeId`, `carpet`, `saleable` and `rate`. */
  mixed: boolean
  groups: GroupRow[]
  specs: Record<string, SpecRow>
  name: string
  floors: string
  flatsPerFloor: string
  unitTypeId: string
  carpet: string
  saleable: string
  rate: string
  /** Basement levels B1 .. Bn under the tower, and the car bays on each (both optional). */
  parkingLevels: string
  baysPerLevel: string
}

export type RowField =
  | 'name'
  | 'floors'
  | 'flatsPerFloor'
  | 'unitTypeId'
  | 'carpet'
  | 'saleable'
  | 'rate'
  | 'parkingLevels'
  | 'baysPerLevel'
  | 'groups'
  | 'facilities'
export type RowErrors = Partial<Record<RowField, string>> & {
  /** The areas of one flat type of a mixed tower: `spec:<type id>:carpet` and so on. */
  [field: `spec:${string}`]: string | undefined
}

export type Preview = { flats: number; first: string; last: string }

let counter = 0
export const newRowKey = (): string => `row-${++counter}`

export const emptyRow = (name = ''): TowerRow => ({
  key: newRowKey(),
  facilities: [],
  kind: 'tower',
  mixed: false,
  groups: [],
  specs: {},
  name,
  floors: '',
  flatsPerFloor: '',
  unitTypeId: '',
  carpet: '',
  saleable: '',
  rate: '',
  parkingLevels: '',
  baysPerLevel: '',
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

/** Each group as numbers, when every group's floors and flats are filled in; else null. */
function parsedGroups(row: TowerRow): { from: number; to: number; flats: string[] }[] | null {
  const out: { from: number; to: number; flats: string[] }[] = []
  for (const g of row.groups) {
    const from = wholeNumber(g.from)
    const to = wholeNumber(g.to)
    if (from === null || to === null || to < from) return null
    out.push({ from, to, flats: g.flats })
  }
  return out
}

/** The flat count and the first and last flat numbers; null until floors and flats are valid. */
export function previewRow(row: TowerRow): Preview | null {
  const floors = wholeNumber(row.floors)
  const name = row.name.trim()
  if (row.kind !== 'tower' || !name || floors === null) return null
  if (row.mixed) {
    const groups = parsedGroups(row)
    if (!groups || groups.length === 0 || floors < 1 || floors > LIMITS.floors) return null
    const flats = groups.reduce((sum, g) => sum + (g.to - g.from + 1) * g.flats.length, 0)
    const top = groups.reduce((a, b) => (b.to > a.to ? b : a))
    if (flats === 0 || top.flats.length === 0) return null
    return {
      flats,
      first: `${name}-${two(1)}${two(1)}`,
      last: `${name}-${two(top.to)}${two(top.flats.length)}`,
    }
  }
  const per = wholeNumber(row.flatsPerFloor)
  if (per === null) return null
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
    if (r.kind !== 'tower') return sum
    if (r.mixed) {
      const groups = parsedGroups(r)
      return groups
        ? sum + groups.reduce((n, g) => n + (g.to - g.from + 1) * g.flats.length, 0)
        : sum
    }
    const floors = wholeNumber(r.floors)
    const per = wholeNumber(r.flatsPerFloor)
    return floors === null || per === null ? sum : sum + floors * per
  }, 0)
}

/** The flat types a mixed tower uses, in the order they first appear. */
export function usedTypeIds(row: TowerRow): string[] {
  return [...new Set(row.groups.flatMap((g) => g.flats).filter((id) => id !== ''))]
}

/** A row switched to "mixed": one group over all its floors, filled from what was typed. */
export function toMixed(row: TowerRow): TowerRow {
  const floors = wholeNumber(row.floors)
  const per = wholeNumber(row.flatsPerFloor)
  const count = per !== null && per >= 1 && per <= LIMITS.flatsPerFloor ? per : 2
  const filled = row.carpet || row.saleable || row.rate
  return {
    ...row,
    mixed: true,
    groups: [
      {
        key: newRowKey(),
        from: '1',
        to: floors !== null && floors >= 1 ? String(floors) : '1',
        flats: Array.from({ length: count }, () => row.unitTypeId),
      },
    ],
    specs:
      row.unitTypeId && filled
        ? { [row.unitTypeId]: { carpet: row.carpet, saleable: row.saleable, rate: row.rate } }
        : {},
  }
}

/** Why the floor groups of a mixed tower cannot be sent, or null when they cover every floor. */
export function groupProblem(row: TowerRow, knownTypeIds: readonly string[]): string | null {
  const floors = wholeNumber(row.floors)
  if (row.groups.length === 0) return 'Add the floors and which flat is on each.'
  const covered = new Map<number, number>()
  for (const g of row.groups) {
    const from = wholeNumber(g.from)
    const to = wholeNumber(g.to)
    if (from === null || to === null || from < 1 || to < from || (floors !== null && to > floors))
      return `Floors ${g.from || '?'} to ${g.to || '?'}: use whole floor numbers from 1${floors !== null ? ` to ${floors}` : ''}, the first not after the last.`
    if (g.flats.length < 1 || g.flats.length > LIMITS.flatsPerFloor)
      return `Floors ${from} to ${to}: from 1 to ${LIMITS.flatsPerFloor} flats on each floor.`
    if (g.flats.some((id) => !knownTypeIds.includes(id)))
      return `Floors ${from} to ${to}: choose a flat type for every flat.`
    for (let f = from; f <= to; f++) covered.set(f, (covered.get(f) ?? 0) + 1)
  }
  if (floors === null) return null
  for (let f = 1; f <= floors; f++) {
    const n = covered.get(f) ?? 0
    if (n === 0) return `Floor ${f} is not in any group. Every floor needs one.`
    if (n > 1) return `Floor ${f} is in more than one group.`
  }
  return null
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

/** What is wrong with one carpet area, saleable area and rate, as the form shows it. */
function amountErrors(
  carpetText: string,
  saleableText: string,
  rateText: string,
): { carpet?: string; saleable?: string; rate?: string } {
  const e: { carpet?: string; saleable?: string; rate?: string } = {}
  const carpet = toTwoDecimals(carpetText)
  const saleable = toTwoDecimals(saleableText)
  const rate = toTwoDecimals(rateText)
  if (carpet === null || isZero(carpet) || intDigits(carpet) > AREA_MAX_DIGITS)
    e.carpet = 'Enter the carpet area in sq ft, more than 0.'
  if (saleable === null || isZero(saleable) || intDigits(saleable) > AREA_MAX_DIGITS)
    e.saleable = 'Enter the saleable area in sq ft, more than 0.'
  else if (carpet !== null && !e.carpet && compare(saleable, carpet) < 0)
    e.saleable = 'Saleable area cannot be smaller than the carpet area.'
  if (rate === null || intDigits(rate) > RATE_MAX_DIGITS)
    e.rate = 'Enter the rate per sq ft, 0 or more.'
  return e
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
    if (r.kind !== 'tower') {
      if (r.facilities.some((f) => f.name.trim().length > 60))
        e.facilities = 'A floor name can have at most 60 characters.'
      if (Object.keys(e).length > 0) result[r.key] = e
      continue
    }
    if (r.mixed) {
      const why = groupProblem(r, knownTypeIds)
      if (why) e.groups = why
      for (const id of usedTypeIds(r)) {
        const spec = r.specs[id] ?? { carpet: '', saleable: '', rate: '' }
        for (const [field, message] of Object.entries(
          amountErrors(spec.carpet, spec.saleable, spec.rate),
        ))
          e[`spec:${id}:${field}`] = message
      }
    } else {
      const per = wholeNumber(r.flatsPerFloor)
      if (per === null || per < 1 || per > LIMITS.flatsPerFloor)
        e.flatsPerFloor = `Enter a whole number from 1 to ${LIMITS.flatsPerFloor}.`

      if (!r.unitTypeId || !knownTypeIds.includes(r.unitTypeId))
        e.unitTypeId = 'Choose a flat type.'
      Object.assign(e, amountErrors(r.carpet, r.saleable, r.rate))
    }

    const levels = r.parkingLevels.trim() === '' ? 0 : wholeNumber(r.parkingLevels)
    if (levels === null || levels > LIMITS.parkingLevels)
      e.parkingLevels = `Enter a whole number from 0 to ${LIMITS.parkingLevels}.`
    const bays = r.baysPerLevel.trim() === '' ? 0 : wholeNumber(r.baysPerLevel)
    if (bays === null || bays > LIMITS.baysPerLevel)
      e.baysPerLevel = `Enter a whole number from 0 to ${LIMITS.baysPerLevel}.`
    else if (bays > 0 && !levels && !e.parkingLevels)
      e.parkingLevels = 'Give the number of parking levels to put the bays on.'
    else if (levels !== null && levels * bays > LIMITS.baysPerTower)
      e.baysPerLevel = `A tower can have at most ${LIMITS.baysPerTower.toLocaleString('en-IN')} bays.`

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
  return rows.map((r) => {
    if (r.kind !== 'tower') {
      const floors = Number(r.floors.trim())
      const facilities = r.facilities
        .slice(0, floors)
        .map((f, i) => ({ floor: i + 1, name: f.name.trim(), kind: f.kind || 'other' }))
        .filter((f) => f.name !== '')
      return {
        name: r.name.trim(),
        floors,
        kind: r.kind,
        ...(facilities.length > 0 ? { facilities } : {}),
      }
    }
    const levels = Number(r.parkingLevels.trim() || '0')
    const bays = Number(r.baysPerLevel.trim() || '0')
    const parking = {
      ...(levels > 0 ? { parking_levels: levels } : {}),
      ...(bays > 0 ? { bays_per_level: bays } : {}),
    }
    if (r.mixed)
      return {
        name: r.name.trim(),
        floors: Number(r.floors.trim()),
        floor_groups: r.groups.map((g) => ({
          from_floor: Number(g.from.trim()),
          to_floor: Number(g.to.trim()),
          flats: g.flats.map((typeId) => {
            const spec = r.specs[typeId]
            return {
              unit_type_id: typeId,
              carpet_area: toTwoDecimals(spec?.carpet ?? '') ?? '',
              saleable_area: toTwoDecimals(spec?.saleable ?? '') ?? '',
              base_rate: toTwoDecimals(spec?.rate ?? '') ?? '',
            }
          }),
        })),
        ...parking,
      }
    return {
      name: r.name.trim(),
      floors: Number(r.floors.trim()),
      flats_per_floor: Number(r.flatsPerFloor.trim()),
      unit_type_id: r.unitTypeId,
      carpet_area: toTwoDecimals(r.carpet) ?? '',
      saleable_area: toTwoDecimals(r.saleable) ?? '',
      base_rate: toTwoDecimals(r.rate) ?? '',
      ...(levels > 0 ? { parking_levels: levels } : {}),
      ...(bays > 0 ? { bays_per_level: bays } : {}),
    }
  })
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
