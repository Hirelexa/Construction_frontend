import { fromPaise, toPaise } from '@shared/api/planning'

/**
 * Money for the FP&A screens. Everything is integer paise (bigint): no floating point anywhere.
 * `splitEven` mirrors the server's equal distribution (each share half up to the paisa, the
 * remainder in the last month) so the grid can show the same figures the server's preview will; the
 * server's preview stays the authority.
 */
export function splitEven(total: string, n: number): string[] {
  if (!Number.isInteger(n) || n < 1) throw new Error('n must be a positive whole number')
  const t = toPaise(total)
  const base = (t * 2n + BigInt(n)) / (BigInt(n) * 2n) // round half up for non-negative totals
  const shares = Array.from({ length: n - 1 }, () => base)
  const last = t - base * BigInt(n - 1)
  return [...shares, last].map(fromPaise)
}

/** Weights ("0.25") summing to exactly 1 → shares of `total`, residue in the last month. */
export function splitByWeights(total: string, weights: readonly string[]): string[] | null {
  const w = weights.map((x) => (/^\d+(\.\d+)?$/.test(x) ? x : null))
  if (w.some((x) => x === null) || w.length === 0) return null
  const SCALE = 10n ** 8n
  const toScaled = (x: string) => {
    const [i, f = ''] = x.split('.')
    return BigInt(i) * SCALE + BigInt(f.slice(0, 8).padEnd(8, '0'))
  }
  const scaled = (w as string[]).map(toScaled)
  if (scaled.reduce((a, b) => a + b, 0n) !== SCALE) return null
  const t = toPaise(total)
  const out = scaled.slice(0, -1).map((s) => (t * s * 2n + SCALE) / (SCALE * 2n))
  const last = t - out.reduce((a, b) => a + b, 0n)
  return [...out, last].map(fromPaise)
}

/** Sum of shares must equal the total exactly (conservation of paise). */
export const conserves = (total: string, shares: readonly string[]): boolean =>
  shares.reduce((a, s) => a + toPaise(s), 0n) === toPaise(total)

const group = (n: bigint): string => new Intl.NumberFormat('en-IN').format(n)

/** Compact lakh/crore view with two decimals ("₹1.20 Cr"). The exact rupee value stays in a tooltip. */
export function compactInr(value: string | null | undefined): string {
  if (value === null || value === undefined) return '—'
  const p = toPaise(value)
  const neg = p < 0n
  const abs = neg ? -p : p // paise
  const sign = neg ? '−' : ''
  const rupees = abs / 100n
  // abs paise ÷ (unit rupees × 100 paise), rounded half up to two decimals (hundredths of the unit).
  const scaled = (unitRupees: bigint, name: string) => {
    const hundredths = (abs * 100n + unitRupees * 50n) / (unitRupees * 100n)
    return `${sign}₹${hundredths / 100n}.${String(hundredths % 100n).padStart(2, '0')} ${name}`
  }
  if (rupees >= 10_000_000n) return scaled(10_000_000n, 'Cr')
  if (rupees >= 100_000n) return scaled(100_000n, 'L')
  return `${sign}₹${group(rupees)}`
}
