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
