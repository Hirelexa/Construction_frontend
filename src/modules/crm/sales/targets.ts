import type { TargetCell, TargetSave } from './targetsApi'

/**
 * The target grid's edits and the request they become. Pure, so the rules can be tested alone.
 * A cell is keyed `towerId|YYYY-MM` and holds the text typed for units and for the price.
 */

export type Draft = Record<string, { units: string; price: string }>

export const cellKey = (towerId: string, month: string) => `${towerId}|${month}`

/** The month a page starts on: the current one, as YYYY-MM. */
export const thisMonth = (now = new Date()): string =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`

/** `2026-12` as `Dec 2026`. */
export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleString('en-IN', { month: 'short', year: 'numeric' })
}

export function draftFrom(cells: TargetCell[]): Draft {
  const out: Draft = {}
  for (const c of cells) {
    out[cellKey(c.tower_id, c.month)] = {
      units: String(c.target_units),
      price: c.avg_price ? String(Number(c.avg_price)) : '',
    }
  }
  return out
}

const UNITS = /^\d{1,4}$/
const PRICE = /^\d{1,10}(\.\d{1,2})?$/

/** The cells with something the server would refuse, keyed like the draft. */
export function draftProblems(d: Draft): string[] {
  return Object.entries(d)
    .filter(
      ([, v]) =>
        (v.units.trim() !== '' && !UNITS.test(v.units.trim())) ||
        (v.price.trim() !== '' && !PRICE.test(v.price.trim())),
    )
    .map(([k]) => k)
}

/** Only the cells that changed since they were loaded; an emptied cell clears its target. */
export function changes(saved: Draft, now: Draft): TargetSave[] {
  const out: TargetSave[] = []
  for (const [key, v] of Object.entries(now)) {
    const before = saved[key] ?? { units: '', price: '' }
    const units = v.units.trim()
    const price = v.price.trim()
    if (units === before.units.trim() && price === before.price.trim()) continue
    const [towerId, month] = key.split('|')
    out.push({
      tower_id: towerId,
      month,
      target_units: units === '' ? 0 : Number(units),
      avg_price: price === '' ? null : Number(price).toFixed(2),
    })
  }
  return out
}
