/**
 * The feasibility scenario arithmetic, the same as the server's: revenue is saleable area times the
 * expected rate, profit is revenue less the estimated cost, and the margin is profit over revenue.
 * The server stores rupees; the page reads and types crores (1 Cr = 1,00,00,000 ₹).
 */

export const CRORE = 1e7

export type ScenarioFigures = {
  revenueCr: number
  costCr: number
  profitCr: number
  /** Null when there is no revenue to divide by. */
  marginPercent: number | null
}

/** A typed or served number; anything that is not a finite number counts as nought. */
export const toNumber = (value: unknown): number => {
  const parsed = typeof value === 'number' ? value : Number(String(value ?? '').trim())
  return Number.isFinite(parsed) ? parsed : 0
}

/** Area (sq ft) × rate (₹ / sq ft) less the cost (₹ Cr), all in crores. */
export function scenarioFigures(area: unknown, rate: unknown, costCr: unknown): ScenarioFigures {
  const revenueCr = (toNumber(area) * toNumber(rate)) / CRORE
  const cost = toNumber(costCr)
  const profitCr = revenueCr - cost
  return {
    revenueCr,
    costCr: cost,
    profitCr,
    marginPercent: revenueCr ? (profitCr / revenueCr) * 100 : null,
  }
}

export const rupeesToCrore = (rupees: unknown): number => toNumber(rupees) / CRORE

/** Crores as the rupees the server stores, with two decimals at most: `220` → `"2200000000.00"`. */
export const croreToRupees = (crore: unknown): string => (toNumber(crore) * CRORE).toFixed(2)

/** `220` as `₹220 Cr`, `-12.5` as `-₹12.5 Cr`; two decimals at most, grouped the Indian way. */
export function fmtCr(crore: number): string {
  const text = Math.abs(crore).toLocaleString('en-IN', { maximumFractionDigits: 2 })
  return `${crore < 0 ? '-' : ''}₹${text} Cr`
}

/** A rupee amount from the server as crores, or a dash when there is none. */
export const fmtRupeesAsCr = (rupees: unknown): string =>
  rupees === null || rupees === undefined || rupees === '' ? '—' : fmtCr(rupeesToCrore(rupees))

/** `26.666` as `26.7%`, no margin as a dash. */
export const fmtMargin = (percent: number | null): string =>
  percent === null ? '—' : `${percent.toLocaleString('en-IN', { maximumFractionDigits: 1 })}%`
