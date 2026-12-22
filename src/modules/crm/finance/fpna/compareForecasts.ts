import { fromPaise, toPaise, type rc4 } from '@shared/api/planning'

export type Aligned = {
  start: string
  end: string
  base: rc4.Rc4Period
  alt: rc4.Rc4Period
  closing: string | null
  available: string | null
  gap: string | null
  collected: string
  financing: string
}
const d = (a: string | null, b: string | null): string | null =>
  a === null || b === null ? null : fromPaise(toPaise(a) - toPaise(b))

/**
 * Like-for-like comparison: only periods with the same start and end are compared, in date order.
 * A period present in one run only is reported as not compared, never padded with zeros. A delta is
 * unknown ("—") when either side is unknown.
 */
export function alignForecasts(
  base: rc4.Rc4Forecast,
  alt: rc4.Rc4Forecast,
): { aligned: Aligned[]; unmatched: string[] } {
  const key = (p: rc4.Rc4Period) => `${p.start}|${p.end}`
  const b = new Map(base.periods.map((p) => [key(p), p]))
  const a = new Map(alt.periods.map((p) => [key(p), p]))
  const aligned: Aligned[] = []
  for (const [k, bp] of b) {
    const ap = a.get(k)
    if (!ap) continue
    aligned.push({
      start: bp.start,
      end: bp.end,
      base: bp,
      alt: ap,
      closing: d(ap.closing, bp.closing),
      available: d(ap.available, bp.available),
      gap: d(ap.gap, bp.gap),
      collected: fromPaise(toPaise(ap.collected) - toPaise(bp.collected)),
      financing: fromPaise(toPaise(ap.financing_in) - toPaise(bp.financing_in)),
    })
  }
  aligned.sort((x, y) => x.start.localeCompare(y.start))
  const unmatched = [...b.keys(), ...a.keys()]
    .filter((k) => !(b.has(k) && a.has(k)))
    .map((k) => k.split('|')[0])
  return { aligned, unmatched: [...new Set(unmatched)].sort() }
}

/** Total new funding a run relies on, to show how dependent the result is on borrowing. */
export const financingTotal = (f: rc4.Rc4Forecast): string =>
  fromPaise(f.periods.reduce((a, p) => a + toPaise(p.financing_in), 0n))
