import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '@shared/api/client'
import { forgetAsync, useAsync } from '@shared/api/useAsync'
import { isPending } from '@shared/api/planning'
import { useSession } from '@shared/auth/session'

/**
 * A procurement read's state. A 404 without the server's error envelope is a route this server does not serve yet
 * (`unavailable`), never an empty register; a 404 with it is a record that is gone or outside the person's scope (`notfound`,
 * worded neutrally); a 403 is `denied`. 429 and 503 are `unavailable` with the server's Retry-After.
 */
export type P5State<T> =
  | { status: 'idle' | 'loading'; data: T | undefined; reload: () => void }
  | { status: 'pending'; data: undefined; reload: () => void }
  | { status: 'unavailable'; data: undefined; error: ApiError | null; retryAfter?: number; reload: () => void }
  | { status: 'denied'; data: undefined; error: ApiError; reload: () => void }
  | { status: 'notfound'; data: undefined; error: ApiError; reload: () => void }
  | { status: 'error'; data: T | undefined; error: unknown; reload: () => void }
  | { status: 'ready'; data: T; reload: () => void }

/** The prefix every procurement cache key starts with; cleared on access change, sign-out and confirmed transitions. */
export const P5_CACHE = 'p5:'

/** Identity and organization lead every key, so one person's procurement data never shows for the next. */
export function useScopeKey(): string {
  const user = useSession()
  return user ? `${user.id}@${user.organizationId ?? user.organization}` : 'anon'
}

/**
 * One RC5 read. `key` carries everything the answer depends on (project, filters, cutoff, cursor); identity and the
 * person's current permissions are added here, so a changed grant never shows an answer read under the old one. The previous
 * request is aborted when the key changes (a project switch cancels its reads).
 */
export function useP5Query<T>(
  key: string,
  load: (signal: AbortSignal) => Promise<T>,
  enabled = true,
): P5State<T> {
  const scope = useScopeKey()
  const user = useSession()
  const grants = (user?.modulePermissions?.crm ?? user?.permissions ?? [])
    .filter((p) => p.startsWith('procurement') || p.startsWith('fpna'))
    .sort()
    .join(',')
  const [rev, setRev] = useState(0)
  const reload = useCallback(() => setRev((n) => n + 1), [])
  const ctrl = useRef<AbortController | null>(null)
  // A grant added or removed changes the key: nothing read under the old access is shown under the new one.
  const fullKey = `${P5_CACHE}${scope}:${grants}:${key}:${rev}`
  useEffect(
    () => () => {
      ctrl.current?.abort()
    },
    [fullKey],
  )
  const result = useAsync<T | 'pending'>(
    fullKey,
    () => {
      ctrl.current?.abort()
      const c = new AbortController()
      ctrl.current = c
      return load(c.signal).catch((e: unknown) =>
        isPending(e) ? ('pending' as const) : Promise.reject(e),
      )
    },
    { enabled, freshFor: 0 },
  )
  if (!enabled) return { status: 'idle', data: undefined, reload }
  if (result.error) {
    const e = result.error
    if (e instanceof ApiError) {
      if (e.status === 403) return { status: 'denied', data: undefined, error: e, reload }
      if (e.status === 404)
        return e.code === 'http_error'
          ? { status: 'unavailable', data: undefined, error: e, reload }
          : { status: 'notfound', data: undefined, error: e, reload }
      if (e.status === 429 || e.status === 503 || e.status === 501)
        return { status: 'unavailable', data: undefined, error: e, retryAfter: e.retryAfter, reload }
    }
    return { status: 'error', data: undefined, error: e, reload }
  }
  if (result.loading)
    return { status: 'loading', data: result.data === 'pending' ? undefined : result.data, reload }
  if (result.data === 'pending') return { status: 'pending', data: undefined, reload }
  if (result.data === undefined) return { status: 'loading', data: undefined, reload }
  return { status: 'ready', data: result.data, reload }
}

/**
 * After a confirmed transition: forget procurement, AP, stock and cash reads (and the FP&A ones that depend on them), so every
 * screen asks again. Never an optimistic update.
 */
export function invalidateProcurement(): void {
  forgetAsync(P5_CACHE)
  forgetAsync('rc2:fpna')
  forgetAsync('rc2:release')
}

/** Cursor pages, appended in order; `more` reads the next page. Filters reset the list (they are part of `key`). */
export function useP5Pages<T>(
  key: string,
  loadPage: (cursor: string | null, signal: AbortSignal) => Promise<{ items: T[]; next_cursor: string | null }>,
  enabled = true,
) {
  const first = useP5Query(`${key}:page`, (s) => loadPage(null, s), enabled)
  type Extra = { key: string; loaded: boolean; items: T[]; next: string | null; busy: boolean; error: unknown }
  const blank: Extra = { key, loaded: false, items: [], next: null, busy: false, error: null }
  const [extra, setExtra] = useState<Extra>(blank)
  // A new key (filters, project, cutoff) starts again from the first page.
  const own = extra.key === key ? extra : blank
  const items = first.data ? [...first.data.items, ...own.items] : []
  const next = own.loaded ? own.next : (first.data?.next_cursor ?? null)
  const more = async () => {
    if (!next || own.busy) return
    setExtra({ ...own, busy: true, error: null })
    try {
      const page = await loadPage(next, new AbortController().signal)
      setExtra({ key, loaded: true, items: [...own.items, ...page.items], next: page.next_cursor, busy: false, error: null })
    } catch (e) {
      setExtra({ ...own, busy: false, error: e })
    }
  }
  return { query: first, items, hasMore: Boolean(next), more, busy: own.busy, moreError: own.error }
}
export type P5Pages<T> = ReturnType<typeof useP5Pages<T>>

/** Every page of a scoped set, for an aggregate that must not be computed from page one. Bounded; says when it stopped early. */
export async function allPages<T>(
  loadPage: (cursor: string | null) => Promise<{ items: T[]; next_cursor: string | null }>,
  max = 5000,
): Promise<{ items: T[]; complete: boolean }> {
  const items: T[] = []
  let cursor: string | null = null
  do {
    const page = await loadPage(cursor)
    items.push(...page.items)
    cursor = page.next_cursor
  } while (cursor && items.length < max)
  return { items, complete: cursor === null }
}
