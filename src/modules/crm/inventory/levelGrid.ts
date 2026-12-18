import type { ApiArea, ApiTower, LevelLayout, Slot } from './api'

const levelNumber = (code: string) => Number(code.slice(1)) || 0

/** The basement levels of a parking area, B1 first: those with bays, and the tower's own levels. */
export function levelsOf(
  area: ApiArea | undefined,
  slots: readonly Slot[],
  towers: readonly ApiTower[],
): string[] {
  if (!area) return []
  const found = new Set(slots.filter((s) => s.areaId === area.id).map((s) => s.level))
  const tower = towers.find((t) => t.id === area.tower_id)
  for (let n = 1; n <= (tower?.parking_levels ?? 0); n += 1) found.add(`B${n}`)
  return [...found].sort((a, b) => levelNumber(a) - levelNumber(b))
}

/** A level nobody has laid out yet: two rows with the driveway between, as the card always drew. */
export const defaultLayout = (bays: number): LevelLayout => ({
  bays_per_row: Math.max(1, Math.ceil(bays / 2)),
  driveway_after: 1,
})

export const layoutOf = (area: ApiArea, level: string, bays: number): LevelLayout =>
  area.layout?.[level] ?? defaultLayout(bays)

/** "B1-003": the bay's place on its own level, counted from 1 in bay-number order. */
export const bayLabel = (level: string, index: number) =>
  `${level}-${String(index + 1).padStart(3, '0')}`

/** The bays cut into rows of ``bays_per_row``, with the string 'driveway' after every Nth row. */
export function gridRows<T>(bays: readonly T[], layout: LevelLayout): (T[] | 'driveway')[] {
  const perRow = Math.max(1, layout.bays_per_row)
  const rows: (T[] | 'driveway')[] = []
  let count = 0
  for (let i = 0; i < bays.length; i += perRow) {
    if (layout.driveway_after > 0 && count > 0 && count % layout.driveway_after === 0) {
      rows.push('driveway')
    }
    rows.push(bays.slice(i, i + perRow))
    count += 1
  }
  return rows
}

const WHOLE = /^\d+$/

/** The two layout fields as typed: the numbers, or what is wrong. */
export function parseLayout(
  perRow: string,
  driveway: string,
): { layout: LevelLayout } | { error: string } {
  if (!WHOLE.test(perRow.trim()) || Number(perRow) < 1 || Number(perRow) > 50)
    return { error: 'Bays per row: a whole number from 1 to 50.' }
  if (!WHOLE.test(driveway.trim()) || Number(driveway) > 50)
    return { error: 'Driveway: after how many rows, from 0 (none) to 50.' }
  return { layout: { bays_per_row: Number(perRow), driveway_after: Number(driveway) } }
}
