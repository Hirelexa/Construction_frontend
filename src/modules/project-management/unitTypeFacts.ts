import type { Inventory } from '@modules/crm/inventory/api'
import type { Row } from '@modules/admin/foundation/foundationApi'

export type TypeFacts = {
  id: string
  name: string
  bedrooms: number | null
  flats: number
  open: number
  minSqft: number | null
  maxSqft: number | null
  avgSqft: number | null
}

/** The flat types of the project with the flats of each, counted from the inventory. */
export function typeFacts(inventory: Inventory): TypeFacts[] {
  return [...inventory.structure.unit_types]
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
    .map((t) => {
      const flats = inventory.units.filter((u) => u.typeId === t.id)
      const areas = flats.map((u) => u.saleable).filter((a) => a > 0)
      return {
        id: t.id,
        name: t.name,
        bedrooms: t.bedrooms,
        flats: flats.length,
        open: flats.filter((u) => u.status === 'open').length,
        minSqft: areas.length ? Math.min(...areas) : null,
        maxSqft: areas.length ? Math.max(...areas) : null,
        avgSqft: areas.length ? areas.reduce((s, a) => s + a, 0) / areas.length : null,
      }
    })
}

/** The flat types as the drop-downs of a register want them. */
export const typeRows = (facts: readonly TypeFacts[]): Row[] =>
  facts.map((t) => ({ id: t.id, name: t.name }))

const round = (n: number): string => Math.round(n).toLocaleString('en-IN')

/** `1,150 – 1,320`, or one figure when they are equal, or a dash with none. */
export function areaRange(t: TypeFacts): string {
  if (t.minSqft === null || t.maxSqft === null) return '—'
  return round(t.minSqft) === round(t.maxSqft)
    ? round(t.minSqft)
    : `${round(t.minSqft)} – ${round(t.maxSqft)}`
}

export const avgArea = (t: TypeFacts): string => (t.avgSqft === null ? '—' : round(t.avgSqft))
