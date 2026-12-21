import { useCallback, useState } from 'react'
import { ApiError } from '../api/client'
import { useAsync } from '../api/useAsync'
import { isPending } from '../api/planning'

export type QueryState<T> =
  | { status: 'idle' | 'loading'; data: T | undefined; reload: () => void }
  | { status: 'pending'; data: undefined; reload: () => void }
  | { status: 'denied'; data: undefined; error: ApiError; reload: () => void }
  | { status: 'error'; data: T | undefined; error: unknown; reload: () => void }
  | { status: 'ready'; data: T; reload: () => void }

/**
 * Runs an RC2 read. `key` carries everything the answer depends on (tenant via session, project,
 * period, scenario, filters) so a changed key never shows the previous answer as current.
 * Unverified operations resolve to `pending`, a 403/404 to `denied`.
 */
export function useRc2Query<T>(key: string, load: () => Promise<T>, enabled = true): QueryState<T> {
  const [rev, setRev] = useState(0)
  const reload = useCallback(() => setRev((n) => n + 1), [])
  const result = useAsync<T | 'pending'>(
    `rc2:${key}:${rev}`,
    () => load().catch((e: unknown) => (isPending(e) ? ('pending' as const) : Promise.reject(e))),
    { enabled },
  )
  if (!enabled) return { status: 'idle', data: undefined, reload }
  if (result.error) {
    const e = result.error
    if (e instanceof ApiError && (e.status === 403 || e.status === 404))
      return { status: 'denied', data: undefined, error: e, reload }
    return { status: 'error', data: undefined, error: e, reload }
  }
  if (result.loading)
    return { status: 'loading', data: result.data === 'pending' ? undefined : result.data, reload }
  if (result.data === 'pending') return { status: 'pending', data: undefined, reload }
  if (result.data === undefined) return { status: 'loading', data: undefined, reload }
  return { status: 'ready', data: result.data, reload }
}
