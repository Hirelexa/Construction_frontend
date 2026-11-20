const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const parts = (iso: string) => {
  const date = new Date(iso)
  return {
    d: String(date.getDate()).padStart(2, '0'),
    m: MONTHS[date.getMonth()],
    y: date.getFullYear(),
    date,
  }
}

/** Current local time as `YYYY-MM-DDTHH:mm:ss` (the format used across the mock data). */
export function nowIso(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

/** 31 Oct, 2026 */
export function fmtDate(iso?: string): string {
  if (!iso) return '—'
  const { d, m, y } = parts(iso)
  return `${d} ${m}, ${y}`
}

/** 31 Oct 2026, 1:07 am */
export function fmtDateTime(iso?: string): string {
  if (!iso) return '—'
  const { d, m, y, date } = parts(iso)
  const h = date.getHours()
  const hh = h % 12 === 0 ? 12 : h % 12
  return `${d} ${m} ${y}, ${hh}:${String(date.getMinutes()).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`
}

export const fmtRupees = (n: number): string =>
  n >= 100000 ? `₹ ${+(n / 100000).toFixed(1)} L` : `₹ ${n.toLocaleString('en-IN')}`

export const initialsOf = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('')

export const daysBetween = (fromIso: string, toIso: string): number =>
  Math.floor((new Date(toIso).getTime() - new Date(fromIso).getTime()) / 86400000)

export function timeLeft(nextIso: string | undefined, nowIso: string): string {
  if (!nextIso) return '—'
  const diff = new Date(nextIso).getTime() - new Date(nowIso).getTime()
  const days = Math.round(Math.abs(diff) / 86400000)
  return diff < 0 ? `Overdue by ${days}d` : `${days}d left`
}
