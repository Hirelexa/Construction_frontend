/**
 * How the app reads lists from the server: a page at a time, `PAGE_SIZE` rows per request.
 * A screen that shows every row asks for page after page until it has them all.
 */
import { authedFetch } from '../auth/authedFetch'

/** Rows per request. The server allows up to 100; 20 keeps each answer small and quick. */
export const PAGE_SIZE = 20

type Listing<T> = { items: T[]; total: number; limit: number; offset: number }

/**
 * True when an offset-paginated list has given every row. Also true for an answer with no `total`:
 * that is a cursor list (use `everyPage`), which ignores `offset` and would answer forever.
 */
const isLastPage = (page: { items: unknown[]; total: number }, soFar: number): boolean =>
  page.items.length === 0 || !(soFar < page.total)

/** Every row of an offset-paginated list endpoint, in order. */
export async function allPages<T>(path: string, limit: number = PAGE_SIZE): Promise<T[]> {
  const items: T[] = []
  for (;;) {
    const joiner = path.includes('?') ? '&' : '?'
    const page = await authedFetch<Listing<T>>(
      `${path}${joiner}limit=${limit}&offset=${items.length}`,
    )
    items.push(...page.items)
    if (isLastPage(page, items.length)) return items
  }
}

/**
 * The same walk for a request built some other way: `fetchPage` is given the page size and offset.
 * Returns the first page's own fields (counts, summaries) with every row in `items`, so the caller
 * reads it as before.
 */
export async function walkPages<P extends { items: unknown[]; total: number }>(
  fetchPage: (limit: number, offset: number) => Promise<P>,
): Promise<P> {
  const items: P['items'] = []
  let first: P | null = null
  for (;;) {
    const page = await fetchPage(PAGE_SIZE, items.length)
    first ??= page
    items.push(...page.items)
    if (isLastPage(page, items.length)) {
      return { ...first, items, total: page.total }
    }
  }
}

/** `walkPages` for a path: `limit` and `offset` are added to it. */
export const fetchEveryPage = <P extends { items: unknown[]; total: number }>(
  path: string,
): Promise<P> =>
  walkPages<P>((limit, offset) =>
    authedFetch<P>(`${path}${path.includes('?') ? '&' : '?'}limit=${limit}&offset=${offset}`),
  )

/**
 * Every row of a cursor-paginated list, `PAGE_SIZE` rows per request: pages are followed until the
 * server has no more (or `max` rows). The first page's own fields come back with every row in
 * `items`, so the caller reads it as it read a single page. An empty page, or the same cursor twice,
 * ends the walk: the server has nothing new to give.
 */
export async function everyPage<P extends { items: unknown[]; next_cursor: string | null }>(
  fetchPage: (cursor: string | null, limit: number) => Promise<P>,
  max = 1000,
): Promise<P> {
  const items: P['items'] = []
  let first: P | null = null
  let cursor: string | null = null
  do {
    const page: P = await fetchPage(cursor, PAGE_SIZE)
    first ??= page
    items.push(...page.items)
    if (page.items.length === 0 || page.next_cursor === cursor) break
    cursor = page.next_cursor
  } while (cursor && items.length < max)
  return { ...first, items, next_cursor: null }
}
