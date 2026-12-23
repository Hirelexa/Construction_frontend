const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Parse `YYYY-MM-DD` (or a full ISO string) without timezone surprises. */
function parse(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return { y, m: m - 1, d }
}

/** 17 Nov */
export const fmtDay = (iso: string): string => {
  const { m, d } = parse(iso)
  return `${d} ${MONTHS[m]}`
}

/** 17 Nov 2026 */
export const fmtDayYear = (iso: string): string => `${fmtDay(iso)} ${parse(iso).y}`

/** 17 Nov, 6:52 PM (time part optional) */
export function fmtDayTime(iso: string): string {
  const time = iso.slice(11, 16)
  if (!time) return fmtDay(iso)
  const [h, mi] = time.split(':').map(Number)
  const hh = h % 12 === 0 ? 12 : h % 12
  return `${fmtDay(iso)}, ${hh}:${String(mi).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

/** `2026-11-20T09:15:00Z` -> local `2026-11-20T14:45`, the format `fmtDayTime` expects. */
export function toLocalMinute(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** A date as YYYY-MM-DD in the person's own time zone (toISOString gives the UTC day instead). */
export const localIso = (d: Date = new Date()): string => {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Today's date, in the person's own time zone. */
export const todayIso = (): string => localIso()

/** Tomorrow's date: the end of a range that excludes its last day, so today is included. */
export const tomorrowIso = (): string => {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  return localIso(d)
}

export const monthKey = (iso: string): string => iso.slice(0, 7)
export const monthLabel = (key: string): string => MONTHS[Number(key.slice(5, 7)) - 1]

export const addDays = (iso: string, days: number): string => {
  const { y, m, d } = parse(iso)
  const date = new Date(Date.UTC(y, m, d + days))
  return date.toISOString().slice(0, 10)
}

export const daysBetween = (fromIso: string, toIso: string): number => {
  const a = parse(fromIso)
  const b = parse(toIso)
  return Math.round((Date.UTC(b.y, b.m, b.d) - Date.UTC(a.y, a.m, a.d)) / 86400000)
}

/** ₹1,12,00,000 */
export const inr = (n: number): string =>
  `${n < 0 ? '−' : ''}₹${Math.abs(Math.round(n)).toLocaleString('en-IN')}`

/** Signed amount for ledgers: +₹1,00,000 / −₹1,180 */
export const inrSigned = (n: number): string => `${n < 0 ? '−' : '+'}${inr(Math.abs(n))}`

/** ₹10.47 Cr, ₹38.4 L, ₹4,500 */
export function inrShort(n: number, digits = 2): string {
  const abs = Math.abs(n)
  const sign = n < 0 ? '−' : ''
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(digits)} Cr`
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(1)} L`
  return `${sign}₹${Math.round(abs).toLocaleString('en-IN')}`
}

/** Crore value only, no symbol: 4.1 */
export const toCr = (n: number, digits = 2): string => (n / 1e7).toFixed(digits)

export const pct = (part: number, whole: number, digits = 0): number =>
  whole === 0 ? 0 : Number(((part / whole) * 100).toFixed(digits))

/** 1.2 MB / 340 KB */
export const fileSize = (bytes: number): string =>
  bytes >= 1048576
    ? `${(bytes / 1048576).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`

/** The highest budget a lead may have: ₹1,000 Cr. */
export const MAX_BUDGET = 1e10

const AMOUNT =
  /^(?:₹|rs\.?|inr)?\s*([0-9][0-9,]*(?:\.[0-9]+)?)\s*(cr|crs|crore|crores|l|lac|lacs|lakh|lakhs|k|thousand)?\.?$/i
const UNIT: Record<string, number> = {
  cr: 1e7,
  crs: 1e7,
  crore: 1e7,
  crores: 1e7,
  k: 1e3,
  thousand: 1e3,
}

/**
 * Rupees from an amount written the way people write it: 9500000, 95 L, 95 lakh, 1.4 Cr,
 * 1,40,00,000, ₹1.2 crore. `null` when empty, `NaN` when it cannot be read or is outside ₹1 to
 * ₹1,000 Cr. The server reads import files with the same rules.
 */
export function parseRupees(text: string): number | null {
  const t = text.replace(/\u00a0/g, ' ').trim()
  if (!t) return null
  const m = AMOUNT.exec(t)
  if (!m) return NaN
  const unit = (m[2] ?? '').toLowerCase()
  const factor = unit ? (UNIT[unit] ?? 1e5) : 1 // every other unit is a form of lakh
  const value = Math.round(Number(m[1]!.replace(/,/g, '')) * factor * 100) / 100
  return value > 0 && value <= MAX_BUDGET ? value : NaN
}

/**
 * A tower's display name with "Tower" in front, unless the name already says it: "A" -> "Tower A",
 * "Tower A" stays "Tower A" (towers are named either way when a project is set up).
 */
export const towerLabel = (name: string): string => {
  const trimmed = name.trim()
  return /^tower\b/i.test(trimmed) ? trimmed : `Tower ${trimmed}`
}
