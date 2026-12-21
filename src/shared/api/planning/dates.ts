/** Month / money helpers for the SP-CF contract. All string based: no Date, so no timezone drift. */

/** Legacy targets use `YYYY-MM`; RC2 uses the first of the month. */
export const monthToRc2 = (ym: string): string => {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ym)) throw new Error(`Not a YYYY-MM month: ${ym}`)
  return `${ym}-01`
}
export const monthFromRc2 = (date: string): string => {
  if (!/^\d{4}-(0[1-9]|1[0-2])-01$/.test(date))
    throw new Error(`Not a first-of-month date: ${date}`)
  return date.slice(0, 7)
}
/** Normalises either form to `YYYY-MM-01`. */
export const normalizeMonth = (value: string): string =>
  value.length === 7 ? monthToRc2(value) : (monthFromRc2(value), value)

/** The month `n` months after `ym` (YYYY-MM), crossing year ends. */
export const addMonths = (ym: string, n: number): string => {
  const [y, m] = ym.split('-').map(Number)
  const idx = y * 12 + (m - 1) + n
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, '0')}`
}
/** Inclusive list of `YYYY-MM-01` months from `from` up to (excluding) `toExclusive`. */
export const monthsBetween = (from: string, toExclusive: string): string[] => {
  const out: string[] = []
  let cur = from.slice(0, 7)
  const end = toExclusive.slice(0, 7)
  while (cur < end && out.length < 600) {
    out.push(`${cur}-01`)
    cur = addMonths(cur, 1)
  }
  return out
}

/** Exact decimal strings: parse to integer paise so sums never go through floating point. */
const MONEY = /^(-?)(\d+)(?:\.(\d{1,2}))?$/
export function toPaise(amount: string): bigint {
  const m = MONEY.exec(amount.trim())
  if (!m) throw new Error(`Not a money amount: ${amount}`)
  const paise = BigInt(m[2]) * 100n + BigInt((m[3] ?? '').padEnd(2, '0') || '0')
  return m[1] ? -paise : paise
}
export function fromPaise(paise: bigint): string {
  const neg = paise < 0n
  const abs = neg ? -paise : paise
  return `${neg ? '-' : ''}${abs / 100n}.${String(abs % 100n).padStart(2, '0')}`
}
export const sumMoney = (values: readonly string[]): string =>
  fromPaise(values.reduce((a, v) => a + toPaise(v), 0n))
/** Normalises user input like "1,50,000" or "1500000.5" to the wire shape `1500000.50`. */
export function moneyInput(text: string): string | null {
  const t = text.replace(/[,\s₹]/g, '')
  if (!MONEY.test(t)) return null
  return fromPaise(toPaise(t))
}
