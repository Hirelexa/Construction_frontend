import type { UnitBay } from '../inventory/extension'

/** What the chosen bays add to the price, as a decimal string with two places. */
export function baysTotal(bays: readonly UnitBay[], ids: readonly string[]): string {
  const cents = bays
    .filter((b) => ids.includes(b.id))
    .reduce((sum, b) => sum + Math.round(Number(b.charge) * 100), 0)
  return (cents / 100).toFixed(2)
}
