/**
 * What a buyer is looking for: property types, when they mean to buy, the city they live in and
 * whether they are a non-resident Indian. The values match the server's (migration 0028), and the
 * readers below accept import cells the way the server does, so a file that passes here is not
 * refused there.
 */

export const PROPERTY_TYPES = [
  '1 BHK',
  '2 BHK',
  '3 BHK',
  '4 BHK',
  '5+ BHK',
  'Villa',
  'Plot',
  'Commercial',
] as const
export type PropertyType = (typeof PROPERTY_TYPES)[number]

export const PURCHASE_TIMELINES = [
  { id: 'immediate', label: 'Immediately' },
  { id: '30_days', label: 'Within 30 days' },
  { id: '90_days', label: 'Within 90 days' },
  { id: '6_months', label: 'Within 6 months' },
  { id: 'later', label: 'Later / just looking' },
] as const
export type PurchaseTimeline = (typeof PURCHASE_TIMELINES)[number]['id']

export const timelineLabel = (id: string | null | undefined): string =>
  PURCHASE_TIMELINES.find((t) => t.id === id)?.label ?? ''

export const timelineOf = (label: string): PurchaseTimeline | undefined =>
  PURCHASE_TIMELINES.find((t) => t.label === label)?.id

/** Each type once, in the usual order (1 BHK first, Commercial last). */
export const sortTypes = (types: readonly string[]): PropertyType[] =>
  PROPERTY_TYPES.filter((t) => types.includes(t))

const clean = (text: string) => text.replace(/\u00a0/g, ' ').trim()

const TYPE_SPLIT = /\s*(?:[,;/&|]|\band\b|\bor\b)\s*/i
const BHK =
  /^(\d{1,2})\s*\+?\s*(?:bhk|bed|beds|bedroom|bedrooms|br)?(?:\s*(?:flat|flats|apartment|apartments|apt))?$/i
const WORD_TYPES: Record<string, PropertyType> = {
  villa: 'Villa',
  villas: 'Villa',
  plot: 'Plot',
  plots: 'Plot',
  commercial: 'Commercial',
}

/**
 * The property types in a cell ("3BHK", "2/3 BHK", "2 & 3 BHK", "villa"): `[]` when it is empty,
 * `undefined` when a part cannot be read.
 */
export function parsePropertyTypes(text: string): PropertyType[] | undefined {
  const t = clean(text)
  if (!t) return []
  const found: string[] = []
  for (const raw of t.split(TYPE_SPLIT)) {
    const part = raw.replace(/\s+/g, ' ').trim()
    if (!part) continue
    const m = BHK.exec(part)
    const rooms = m ? Number(m[1]) : 0
    if (rooms > 0) found.push(rooms >= 5 ? '5+ BHK' : `${rooms} BHK`)
    else if (WORD_TYPES[part.toLowerCase()]) found.push(WORD_TYPES[part.toLowerCase()]!)
    else return undefined
  }
  return sortTypes(found)
}

const NOW = new Set([
  'immediate',
  'immediately',
  'now',
  'asap',
  'urgent',
  'right away',
  'ready to buy',
])
const LATER = new Set([
  'later',
  'later / just looking',
  'just looking',
  'looking',
  'not sure',
  'undecided',
  'no hurry',
  'exploring',
  'someday',
  'next year',
])
const NUMBER_WORDS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  six: 6,
  twelve: 12,
}
const PERIOD =
  /^(?:within the next|within|in the next|in|next)?\s*(\d{1,3}|[a-z]+)\s*(day|days|week|weeks|wk|wks|month|months|mo|mos|mon|year|years|yr|yrs)$/
const DAYS_PER: Record<string, number> = { d: 1, w: 7, m: 30, y: 365 }
const CODES = PURCHASE_TIMELINES.map((p) => p.id as string)

/**
 * When the buyer means to buy, from a cell ("immediately", "1 month", "3 months", "within 90 days",
 * "6 months", "later"): `null` when it is empty, `undefined` when it cannot be read. "1 month" is
 * within 30 days, "3 months" within 90 and anything past 6 months is later.
 */
export function parseTimeline(text: string): PurchaseTimeline | null | undefined {
  const t = clean(text)
    .replace(/[\s_]+/g, ' ')
    .toLowerCase()
  if (!t) return null
  const code = t.replace(/ /g, '_')
  if (CODES.includes(code)) return code as PurchaseTimeline
  const labelled = PURCHASE_TIMELINES.find((p) => p.label.toLowerCase() === t)
  if (labelled) return labelled.id
  if (NOW.has(t)) return 'immediate'
  if (LATER.has(t)) return 'later'
  const m = PERIOD.exec(t)
  if (!m) return undefined
  const number = /^\d+$/.test(m[1]!) ? Number(m[1]) : NUMBER_WORDS[m[1]!]
  if (number === undefined) return undefined
  const days = number * DAYS_PER[m[2]![0]!]!
  if (days <= 0) return 'immediate'
  if (days <= 30) return '30_days'
  if (days <= 90) return '90_days'
  if (days <= 180) return '6_months'
  return 'later'
}

/** Yes or no from a cell (yes/no/y/n/true/false): `null` when empty, `undefined` when unreadable. */
export function parseYesNo(text: string): boolean | null | undefined {
  const t = clean(text).toLowerCase()
  if (!t) return null
  if (['yes', 'y', 'true', '1'].includes(t)) return true
  if (['no', 'n', 'false', '0'].includes(t)) return false
  return undefined
}

/** The longest city the server keeps. */
export const MAX_CITY = 80
