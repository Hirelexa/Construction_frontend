import type { FilterState } from '../types'
import type { FilterDef } from './listTypes'

const toArray = (v: string | readonly string[] | undefined): string[] =>
  v === undefined ? [] : typeof v === 'string' ? [v] : [...v]

function matches<T>(def: FilterDef<T>, row: T, values: string[]): boolean {
  const have = toArray(def.get(row))
  switch (def.type) {
    case 'text':
      return have.some((h) => h.toLowerCase().includes(values[0].toLowerCase()))
    case 'number': {
      const days = Number(values[0])
      return have.length > 0 && Number(have[0]) >= days
    }
    case 'date': {
      const [from, to] = values
      return have.some((h) => (!from || h.slice(0, 10) >= from) && (!to || h.slice(0, 10) <= to))
    }
    default:
      return have.some((h) => values.includes(h))
  }
}

/** Active filters = those with at least one non-empty value. */
export const activeFilters = (state: FilterState): [string, FilterState[string]][] =>
  Object.entries(state).filter(([, f]) => f.values.some((v) => v !== ''))

export function applyFilters<T>(
  rows: readonly T[],
  defs: readonly FilterDef<T>[],
  state: FilterState,
): T[] {
  const active = activeFilters(state)
  if (active.length === 0) return [...rows]
  return rows.filter((row) =>
    active.every(([id, f]) => {
      const def = defs.find((d) => d.id === id)
      if (!def) return true
      const hit = matches(def, row, f.values)
      return f.condition === 'Is' ? hit : !hit
    }),
  )
}

const hasValue = (v: string | readonly string[] | undefined): boolean =>
  v !== undefined && (typeof v === 'string' ? v !== '' : v.some((x) => x !== ''))

/**
 * The filters worth offering for these rows: a filter is left out when no row has a value for it,
 * and a list of choices (Source, Status, Assigned To...) holds the values really found in the
 * rows, in the order the filter lists them, then any others A to Z. So nothing can be chosen that
 * matches no row, and nothing is offered that the data cannot answer.
 */
export function withData<T>(defs: readonly FilterDef<T>[], rows: readonly T[]): FilterDef<T>[] {
  const offered: FilterDef<T>[] = []
  for (const def of defs) {
    const seen = new Set<string>()
    for (const row of rows) {
      for (const v of toArray(def.get(row))) if (v !== '') seen.add(v)
    }
    if (seen.size === 0 && !rows.some((r) => hasValue(def.get(r)))) continue
    if (def.type !== 'enum') {
      offered.push(def)
      continue
    }
    const known = def.options ?? []
    const options = [
      ...known.filter((o) => seen.has(o)),
      ...[...seen].filter((v) => !known.includes(v)).sort((a, b) => a.localeCompare(b)),
    ]
    offered.push({ ...def, options })
  }
  return offered
}
