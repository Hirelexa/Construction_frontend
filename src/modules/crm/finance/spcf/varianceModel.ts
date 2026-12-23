import { toPaise } from '@shared/api/planning'

/** Variance as a percentage of the forecast, to one decimal, or null when the forecast is zero (not defined). */
export function variancePercent(forecast: string, difference: string): string | null {
  const f = toPaise(forecast)
  if (f === 0n) return null
  const bp = (toPaise(difference) * 1000n) / f // tenths of a percent
  const sign = bp < 0n ? '−' : bp > 0n ? '+' : ''
  const a = bp < 0n ? -bp : bp
  return `${sign}${a / 10n}.${a % 10n}%`
}
