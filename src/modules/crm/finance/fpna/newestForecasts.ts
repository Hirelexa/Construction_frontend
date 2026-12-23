import { fpna, type rc4 } from '@shared/api/planning'

/**
 * The newest forecasts first. The server lists forecasts newest first (RC4.2, with stable cursors), so one
 * page is enough: nothing is paged through or re-sorted to find the latest. `take` is how many the caller
 * wants (at most 100, the page size).
 */
export async function newestForecasts(
  projectId: string,
  q: { scope: string; scenario_id?: string },
  take: number,
): Promise<{ items: rc4.Rc4Forecast[]; next_cursor: string | null }> {
  const page = await fpna.forecasts.list(projectId, { ...q, limit: 100 })
  return { items: page.items.slice(0, take), next_cursor: page.next_cursor }
}

/** The parameters a forecast was asked for, as one comparable string (key order does not matter). */
export const paramsKey = (f: Pick<rc4.Rc4Forecast, 'data'>): string =>
  JSON.stringify(Object.entries(f.data).sort(([a], [b]) => a.localeCompare(b)))

/**
 * The forecast to show once a person has run one: the newest calculation asked for with the same
 * parameters (the server refreshes it on its own when sources change), not a newer one asked for
 * with other parameters (for example the server's own default forecast), which would silently
 * replace what they just calculated. Falls back to their own run until the list has caught up.
 */
export function newestOfRun(
  items: readonly rc4.Rc4Forecast[],
  own: Pick<rc4.Rc4Forecast, 'id' | 'data'> | null,
): string | null {
  if (!own) return null
  const key = paramsKey(own)
  const newest = [...items]
    .filter((f) => paramsKey(f) === key)
    .sort((a, b) => Date.parse(b.generated_at) - Date.parse(a.generated_at))[0]
  return newest?.id ?? own.id
}
