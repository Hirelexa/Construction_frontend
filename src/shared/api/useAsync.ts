import { useEffect, useState } from 'react'
import { getSessionUser, subscribeSession } from '../auth/session'

export type Async<T> = {
  /** The last result that arrived. Kept while the next one loads, so a refresh does not flash. */
  data: T | undefined
  /** The failure of the current request, if it failed. */
  error: unknown
  /** True until the request for the current `key` has answered. */
  loading: boolean
}

/**
 * Results shared by every component on the page, keyed like `useAsync`.
 *
 * - One request per key at a time: two components (or React's development double render) asking
 *   for the same key share the request that is already on its way.
 * - The last answer per key is kept, so coming back to a page shows it at once while a fresh
 *   request runs (stale while revalidate). Every mount still asks the server again.
 * - Bounded (oldest entries go first) and emptied when the session changes, so nothing grows
 *   without limit and one person's data never shows for the next.
 */
type Entry = { data?: unknown; hasData: boolean; pending?: Promise<unknown>; at?: number }

const MAX_ENTRIES = 200
const cache = new Map<string, Entry>()
let epoch = 0

/** How long an answer is used as it is, unless a call says otherwise with `freshFor`. */
export const DEFAULT_FRESH_MS = 30_000
/** When the last write (a POST, PUT, PATCH or DELETE) finished. Nothing asked before it is fresh. */
let lastWrite = 0

/**
 * Something was changed on the server, so no answer asked before now may be used without asking
 * again. `authedFetch` calls this after every write; a page never has to.
 */
export function noteWrite(path = ''): void {
  lastWrite = Date.now()
  for (const listen of writeListeners) listen(path)
}

const writeListeners = new Set<(path: string) => void>()
/** Be told (with the request path) after every write; returns the way to stop listening. */
export function subscribeWrites(listen: (path: string) => void): () => void {
  writeListeners.add(listen)
  return () => {
    writeListeners.delete(listen)
  }
}

function remember(key: string, entry: Entry): void {
  cache.delete(key) // re-insert so the Map's order is "least recently stored first"
  cache.set(key, entry)
  while (cache.size > MAX_ENTRIES) {
    const oldest = cache.keys().next().value
    if (oldest === undefined) break
    cache.delete(oldest)
  }
}

function fetchShared(key: string, load: () => Promise<unknown>): Promise<unknown> {
  const existing = cache.get(key)
  if (existing?.pending) return existing.pending
  const started = epoch
  // An answer is as old as the moment it was asked for, so one that was on its way while something
  // was saved is never taken for fresh.
  const askedAt = Date.now()
  const pending = load().then(
    (data) => {
      if (epoch === started) remember(key, { data, hasData: true, at: askedAt })
      return data
    },
    (error: unknown) => {
      const current = cache.get(key)
      if (epoch === started && current?.pending === pending) {
        if (current.hasData) remember(key, { data: current.data, hasData: true, at: current.at })
        else cache.delete(key)
      }
      throw error
    },
  )
  remember(key, {
    data: existing?.data,
    hasData: existing?.hasData ?? false,
    pending,
    at: existing?.at,
  })
  return pending
}

/** Forget the shared results whose key starts with `prefix`, so the next mount asks again. */
export function forgetAsync(prefix: string): void {
  for (const key of [...cache.keys()]) if (key.startsWith(prefix)) cache.delete(key)
}

/** Forget every shared result (on sign-in, sign-out and between tests). */
export function clearAsyncCache(): void {
  epoch += 1
  cache.clear()
}

// A different person (or nobody) is signed in: nothing loaded for the last one may show.
const whoIsSignedIn = () => {
  const user = getSessionUser()
  return user ? `${user.id}@${user.organization}` : ''
}
let signedIn = whoIsSignedIn()
subscribeSession(() => {
  const now = whoIsSignedIn()
  if (now !== signedIn) {
    signedIn = now
    clearAsyncCache()
  }
})

/**
 * Run `load` whenever `key` changes. The caller puts everything `load` depends on into `key`, and
 * bumps a counter in it to ask for a refresh. A slow answer to an old key is ignored.
 *
 * With `enabled: false` nothing is requested: what the key answered before (if anything) is shown,
 * and the request goes out once `enabled` turns true.
 *
 * With `freshFor` (milliseconds; `DEFAULT_FRESH_MS` unless given), an answer younger than that is
 * used as it is, without asking again, so leaving a page and coming back soon sends no request.
 * Anything saved in between (any write through `authedFetch`) ends that: the next mount asks again.
 * Pass `freshFor: 0` for what other people change while this page is open (queues, live
 * attendance, call logs): it is shown from the cache and asked for again on every mount.
 */
export function useAsync<T>(
  key: string,
  load: () => Promise<T>,
  { enabled = true, freshFor = DEFAULT_FRESH_MS }: { enabled?: boolean; freshFor?: number } = {},
): Async<T> {
  const [done, setDone] = useState<{ key: string; data?: T; error?: unknown } | null>(null)
  // Judged once per key, when the key first shows: an answer that arrives later, or a save made
  // while the page is open, must not turn `fresh` on or off and send the request again.
  const isFresh = () => {
    const entry = cache.get(key)
    return (
      freshFor > 0 &&
      entry?.hasData === true &&
      entry.at !== undefined &&
      entry.at > lastWrite &&
      Date.now() - entry.at < freshFor
    )
  }
  const [judged, setJudged] = useState(() => ({ key, fresh: isFresh() }))
  if (judged.key !== key) setJudged({ key, fresh: isFresh() })
  const fresh = judged.key === key ? judged.fresh : isFresh()
  const cachedNow = cache.get(key)

  useEffect(() => {
    if (!enabled || fresh) return
    let live = true
    fetchShared(key, load).then(
      (data) => {
        if (live) setDone({ key, data: data as T })
      },
      (error: unknown) => {
        if (live) setDone({ key, error })
      },
    )
    return () => {
      live = false
    }
    // `key` stands for everything `load` closes over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled, fresh])

  if (done?.key === key) return { data: done.data, error: done.error, loading: false }
  if (fresh) return { data: cachedNow?.data as T, error: undefined, loading: false }
  // Still loading: show what this key answered last time, else what the previous key answered.
  const cached = cache.get(key)
  return {
    data: cached?.hasData ? (cached.data as T) : done?.data,
    error: undefined,
    loading: true,
  }
}
