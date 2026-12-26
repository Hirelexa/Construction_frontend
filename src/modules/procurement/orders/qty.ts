/**
 * Exact decimal text helpers for quantities (three places) and money (two places), for guidance only. Values stay strings;
 * arithmetic is done on scaled bigints so nothing passes through a float. The server decides every remaining quantity and total.
 */

/** Contract patterns (Bonsai_RC5_OpenAPI.json): quantity, unit rate, signed money and fractional tax rate. */
export const QTY_RE = /^(0|[1-9][0-9]{0,11})\.[0-9]{3}$/
export const RATE_RE = /^(0|[1-9][0-9]{0,13})\.[0-9]{4}$/
export const MONEY_RE = /^-?(0|[1-9][0-9]{0,15})\.[0-9]{2}$/
export const FRACTION_RE = /^(0|1|0\.[0-9]{1,8}|1\.0{1,8})$/

const NUM = /^-?\d+(\.\d+)?$/

function scaled(s: string, places: number): bigint {
  const t = s.trim()
  const neg = t.startsWith('-')
  const [w, f = ''] = (neg ? t.slice(1) : t).split('.')
  const v = BigInt(w || '0') * 10n ** BigInt(places) + BigInt((f + '0'.repeat(places)).slice(0, places) || '0')
  return neg ? -v : v
}
function unscaled(v: bigint, places: number): string {
  const neg = v < 0n
  const a = neg ? -v : v
  const p = 10n ** BigInt(places)
  return `${neg ? '-' : ''}${a / p}.${String(a % p).padStart(places, '0')}`
}

/** Sum of quantities, exactly. Null when any value is missing or not a number, so a partial sum never looks complete. */
export function sumQty(values: readonly (string | null | undefined)[]): string | null {
  let t = 0n
  for (const v of values) {
    if (v === null || v === undefined || !NUM.test(v.trim())) return null
    t += scaled(v, 3)
  }
  return unscaled(t, 3)
}
/** a − b for quantities; null when either is not a number. May be negative (an over-entry, shown as an error). */
export function subQty(a: string | null | undefined, b: string | null | undefined): string | null {
  if (!a || !b || !NUM.test(a.trim()) || !NUM.test(b.trim())) return null
  return unscaled(scaled(a, 3) - scaled(b, 3), 3)
}
export const isNegative = (s: string | null | undefined): boolean => Boolean(s && s.trim().startsWith('-') && /[1-9]/.test(s))
export const isPositive = (s: string | null | undefined): boolean => Boolean(s && NUM.test(s.trim()) && !s.trim().startsWith('-') && /[1-9]/.test(s))

/**
 * Pad a typed number to the contract's places ("5" → "5.000"), without changing its digits. Anything else (too many places,
 * a sign where none is allowed, letters) is left exactly as typed so the inline message can point at it.
 */
export function pad(s: string, places: number): string {
  const t = s.trim()
  const m = /^(-?\d+)(?:\.(\d*))?$/.exec(t)
  if (!m) return s
  const frac = m[2] ?? ''
  if (frac.length > places) return s
  return `${m[1]}.${frac.padEnd(places, '0')}`
}

/** The inline message for one decimal field, or undefined when it matches the contract pattern. */
export function decimalError(v: string | undefined, kind: 'qty' | 'rate' | 'money' | 'fraction'): string | undefined {
  if (v === undefined || v === '') return 'Required'
  const ok = { qty: QTY_RE, rate: RATE_RE, money: MONEY_RE, fraction: FRACTION_RE }[kind].test(v)
  if (ok) return undefined
  return {
    qty: 'A non-negative quantity with three decimals, e.g. 12.500',
    rate: 'A non-negative rate with four decimals, e.g. 410.0000',
    money: 'An amount with two decimals, e.g. 1500.00',
    fraction: 'A fraction between 0 and 1, e.g. 0.18 for 18%',
  }[kind]
}
