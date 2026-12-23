import { useCallback, useEffect, useRef, useState } from 'react'
import { errorMessage } from '@shared/api/client'
import { type QueryState } from '@shared/planning'
import { useRc2Query } from './fpnaQuery'

type Page<T> = { items: T[]; next_cursor: string | null }

export type PagedList<T> = {
  /** The state of the FIRST page (pending / denied / error / ready); later pages append to `items`. */
  query: QueryState<Page<T>>
  items: T[]
  hasMore: boolean
  loadingMore: boolean
  moreError: string | null
  loadMore: () => void
  reload: () => void
}

/**
 * Cursor-paginated list. The first page goes through the shared query (so "waiting for the server",
 * "not allowed" and errors look the same everywhere); "Load more" follows the opaque cursor until the
 * server returns none. `key` must carry every filter: a changed key starts again from the first page
 * and drops pages that belong to the previous filter.
 */
export function usePagedList<T>(
  key: string,
  fetchPage: (cursor: string | undefined) => Promise<Page<T>>,
  enabled = true,
): PagedList<T> {
  const query = useRc2Query(key, () => fetchPage(undefined), enabled)
  const [extra, setExtra] = useState<{ key: string; pages: Page<T>[] }>({ key, pages: [] })
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreError, setMoreError] = useState<string | null>(null)
  const latest = useRef(fetchPage)
  useEffect(() => {
    latest.current = fetchPage
  })
  const pages = extra.key === key ? extra.pages : []
  const first = query.status === 'ready' ? query.data : undefined
  const lastCursor = pages.length
    ? pages[pages.length - 1].next_cursor
    : (first?.next_cursor ?? null)
  const loadMore = useCallback(() => {
    if (!lastCursor || loadingMore) return
    setLoadingMore(true)
    setMoreError(null)
    latest
      .current(lastCursor)
      .then((p) => setExtra((e) => ({ key, pages: [...(e.key === key ? e.pages : []), p] })))
      .catch((e: unknown) => setMoreError(errorMessage(e)))
      .finally(() => setLoadingMore(false))
  }, [lastCursor, loadingMore, key])
  const reload = useCallback(() => {
    setExtra({ key, pages: [] })
    query.reload()
  }, [key, query])
  return {
    query,
    items: [...(first?.items ?? []), ...pages.flatMap((p) => p.items)],
    hasMore: Boolean(lastCursor),
    loadingMore,
    moreError,
    loadMore,
    reload,
  }
}
