import { toPaise } from '../api/planning'

/** Money on the wire is an exact string; format only for display. Missing is "—", never 0. */
export const MISSING = '—'
export function displayMoney(value: string | null | undefined, currency = 'INR'): string {
  if (value === null || value === undefined) return MISSING
  const paise = toPaise(value)
  const neg = paise < 0n
  const abs = neg ? -paise : paise
  const whole = abs / 100n
  const frac = abs % 100n
  const grouped = new Intl.NumberFormat('en-IN').format(whole)
  const symbol = currency === 'INR' ? '₹' : `${currency} `
  return `${neg ? '−' : ''}${symbol}${grouped}${frac === 0n ? '' : `.${String(frac).padStart(2, '0')}`}`
}
export const displayCount = (n: number | null | undefined): string =>
  n === null || n === undefined ? MISSING : new Intl.NumberFormat('en-IN').format(n)
export const monthLabel = (date: string): string => {
  const [y, m] = date.split('-').map(Number)
  return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`
}
