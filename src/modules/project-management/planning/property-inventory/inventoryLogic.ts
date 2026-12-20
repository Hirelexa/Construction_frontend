/** The rules of the Property Inventory page, kept apart from its components. */
import {
  countMortgaged,
  loadAllocationStats,
  loadOwnershipAllocations,
  type Batch,
  type GridUnit,
  type Tower,
} from './inventoryApi'

export const PAGE = 10

export type CellKind = 'booked' | 'mortgage' | 'landowner' | 'developer'

/** Booked (or registered) wins over a mortgage, a mortgage over landowner, landowner over developer. */
export function cellKind(unit: Pick<GridUnit, 'status' | 'is_mortgaged' | 'allocation'>): CellKind {
  if (unit.status === 'booked' || unit.status === 'registered') return 'booked'
  if (unit.is_mortgaged) return 'mortgage'
  if (unit.allocation === 'landowner') return 'landowner'
  return 'developer'
}

export const floorLabel = (floor: number): string => `Floor ${String(floor).padStart(2, '0')}`

/** Units grouped by floor, top floor first, each floor in position order. */
export function floorsOf(units: readonly GridUnit[]): [number, GridUnit[]][] {
  const byFloor = new Map<number, GridUnit[]>()
  for (const unit of units) byFloor.set(unit.floor, [...(byFloor.get(unit.floor) ?? []), unit])
  return [...byFloor.entries()]
    .sort(([a], [b]) => b - a)
    .map(([floor, list]) => [floor, [...list].sort((a, b) => a.position - b.position)])
}

/** "Validated", "2 checks pending", or "Not validated" before the first run. */
export function validationText(b: Pick<Batch, 'validated_at' | 'pending_checks'>): string {
  if (!b.validated_at) return 'Not validated'
  if (b.pending_checks === 0) return 'Validated'
  return `${b.pending_checks} ${b.pending_checks === 1 ? 'check' : 'checks'} pending`
}

/** A CSV cell: quoted, with quotes doubled. */
export const csvCell = (text: string): string => `"${text.replaceAll('"', '""')}"`

export function downloadCsv(name: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export type Figures = {
  units: number
  developer: number
  landowner: number
  mortgaged: number
  developerPercent: number | null
  landownerPercent: number | null
}

export const fmt = (n: number): string => n.toLocaleString('en-IN')
export const pct = (n: number | null): string =>
  n === null
    ? 'Indicative share not set'
    : `${n.toLocaleString('en-IN', { maximumFractionDigits: 1 })}% indicative`

/**
 * The shares come from the approved ownership allocations; without any, from the unit counts.
 */
export async function loadFigures(projectId: string, towers: readonly Tower[]): Promise<Figures> {
  const ids = towers.map((t) => t.id)
  if (ids.length === 0)
    return {
      units: 0,
      developer: 0,
      landowner: 0,
      mortgaged: 0,
      developerPercent: null,
      landownerPercent: null,
    }
  const [stats, mortgaged, allocations] = await Promise.all([
    loadAllocationStats(projectId, ids),
    countMortgaged(projectId, ids),
    loadOwnershipAllocations(projectId).catch(() => ({ items: [] })),
  ])
  const count = (key: string) => stats.rows.find((r) => r.key === key)?.count ?? 0
  const approved = allocations.items.filter((a) => a.status === 'approved')
  const share = (type: string): number | null => {
    if (approved.length > 0)
      return approved
        .filter((a) => a.owner_type === type)
        .reduce((sum, a) => sum + Number(a.share_percent), 0)
    return stats.total > 0 ? (count(type) / stats.total) * 100 : null
  }
  return {
    units: stats.total,
    developer: count('developer'),
    landowner: count('landowner'),
    mortgaged,
    developerPercent: share('developer'),
    landownerPercent: share('landowner'),
  }
}
