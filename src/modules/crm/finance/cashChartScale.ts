/** One scale for the whole cash-flow chart, so a bar above the line and a bar below it compare. */
export function chartMax(
  groups: readonly { investment: number; moneyIn: number; moneyOut: number }[],
): number {
  return Math.max(1, ...groups.flatMap((g) => [g.investment, g.moneyIn, g.moneyOut]))
}

/** A short label over a bar: crore from 1 Cr up, lakh from 1 L up, rupees below that. */
export function barLabel(value: number): string {
  const v = Math.abs(value)
  if (v >= 1e7) return (v / 1e7).toFixed(1)
  if (v >= 1e5) return `${(v / 1e5).toFixed(1)} L`
  return Math.round(v).toLocaleString('en-IN')
}
