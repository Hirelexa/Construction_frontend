/**
 * Interest rates are exact decimal fractions on the wire ("0.105" means 10.5%). People type percent;
 * this converts both ways with integer arithmetic, so 10.5 never becomes 0.10500000000000001.
 */
export function percentToRate(text: string): string | null {
  const t = text.trim().replace(/%$/, '')
  const m = /^(\d{1,3})(?:\.(\d{1,4}))?$/.exec(t)
  if (!m) return null
  const scaled = BigInt(m[1]) * 10_000n + BigInt((m[2] ?? '').padEnd(4, '0') || '0') // percent × 10^4
  if (scaled > 1_000_000n) return null // above 100%
  const s = String(scaled).padStart(7, '0') // fraction × 10^6
  const whole = s.slice(0, -6)
  const frac = s.slice(-6).replace(/0+$/, '').padEnd(2, '0')
  return `${whole.replace(/^0+(?=\d)/, '')}.${frac}`
}

export function rateToPercent(rate: string): string {
  const m = /^(\d+)\.(\d+)$/.exec(rate)
  if (!m) return rate
  const frac = m[2].padEnd(6, '0')
  const scaled = BigInt(m[1]) * 1_000_000n + BigInt(frac.slice(0, 6)) // fraction × 10^6
  const pct = scaled * 100n // percent × 10^6
  const whole = pct / 1_000_000n
  const dec = String(pct % 1_000_000n)
    .padStart(6, '0')
    .replace(/0+$/, '')
  return dec ? `${whole}.${dec}%` : `${whole}%`
}
