import { ApiError } from '@shared/api/client'
import { allPages } from '@shared/api/projects'
import { authedFetch } from '@shared/auth/authedFetch'
import { fromPaise, sumMoney, toPaise } from '@shared/api/planning'
import type { MilestoneLike } from './kpi'

/**
 * Existing (legacy) reads the management dashboard combines with the RC2 ones. A part the person
 * may not see (403/404) comes back as null so one missing permission never blanks the page.
 */
async function soft<T>(work: Promise<T>): Promise<T | null> {
  try {
    return await work
  } catch (e) {
    if (e instanceof ApiError && [401, 403, 404].includes(e.status)) return null
    throw e
  }
}
const base = (p: string) => `/projects/${p}`

export type Inventory = { total: number; counts: Record<string, number>; value: string | null }

export const loadInventory = (projectId: string): Promise<Inventory | null> =>
  soft(
    (async () => {
      const [stats, grid] = await Promise.all([
        authedFetch<{ total: number; rows: { key: string; count: number }[] }>(
          `${base(projectId)}/units/stats?group_by=status`,
        ),
        soft(allPages<{ price: string }>(`${base(projectId)}/units?view=grid`, 1000)),
      ])
      return {
        total: stats.total,
        counts: Object.fromEntries(stats.rows.map((r) => [r.key, r.count])),
        value: grid ? sumMoney(grid.map((u) => u.price)) : null,
      }
    })(),
  )

export type BookingStats = { total: number; cancelled: number; value: string }
export const loadBookingStats = (projectId: string): Promise<BookingStats | null> =>
  soft(
    authedFetch<{
      total: number
      total_value: string
      rows: { key: string; count: number }[]
    }>(`${base(projectId)}/bookings/stats?group_by=status`).then((r) => ({
      total: r.total,
      cancelled: r.rows.find((x) => x.key === 'cancelled')?.count ?? 0,
      value: r.total_value,
    })),
  )

export type Construction = {
  items: (MilestoneLike & { seq: number })[]
  progress: { percent: number; completed: number; total: number }
}
/** The milestones endpoint needs a tower, so every tower's schedule is read and combined. */
export const loadConstruction = (projectId: string): Promise<Construction | null> =>
  soft(
    (async () => {
      const { towers } = await authedFetch<{ towers: { id: string }[] }>(
        `${base(projectId)}/structure`,
      )
      const reports = await Promise.all(
        towers.map((t) =>
          authedFetch<Construction>(`${base(projectId)}/milestones?tower_id=${t.id}`),
        ),
      )
      const items = reports.flatMap((r) => r.items)
      const completed = items.filter((m) => m.status === 'completed').length
      return {
        items,
        progress: {
          completed,
          total: items.length,
          percent: items.length ? Math.round((completed * 100) / items.length) : 0,
        },
      }
    })(),
  )

/** Sum of money strings as paise-exact text, null-safe. */
export const total = (values: readonly (string | null)[]): string | null =>
  values.some((v) => v === null) ? null : sumMoney(values as string[])
export const minus = (a: string, b: string): string => fromPaise(toPaise(a) - toPaise(b))
