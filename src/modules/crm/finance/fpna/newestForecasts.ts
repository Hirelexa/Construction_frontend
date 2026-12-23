import { fpna, type rc4 } from '@shared/api/planning'

/** Pages read at most (100 forecasts each) when looking for the newest ones. */
export const MAX_PAGES = 10

/**
 * The newest forecasts first, whatever order the server returns them in. The contract says the list
 * is newest first, but the runtime has been seen answering oldest first (so `limit=1` returned the
 * oldest forecast), and the server now also calculates forecasts on its own, so the list grows. Every
 * page is read (up to MAX_PAGES) and sorted by the time each was calculated; `truncated` says when
 * more pages existed than were read, so a caller never presents a partial search as complete.
 */
export async function newestForecasts(
  projectId: string,
  q: { scope: string; scenario_id?: string },
  take: number,
): Promise<{ items: rc4.Rc4Forecast[]; next_cursor: null; truncated: boolean }> {
  const all: rc4.Rc4Forecast[] = []
  let cursor: string | undefined
  let truncated = false
  for (let i = 0; i < MAX_PAGES; i += 1) {
    const page = await fpna.forecasts.list(projectId, {
      ...q,
      limit: 100,
      ...(cursor ? { cursor } : {}),
    })
    all.push(...page.items)
    if (!page.next_cursor) break
    cursor = page.next_cursor
    if (i === MAX_PAGES - 1) truncated = true
  }
  all.sort((a, b) => Date.parse(b.generated_at) - Date.parse(a.generated_at))
  return { items: all.slice(0, take), next_cursor: null, truncated }
}
