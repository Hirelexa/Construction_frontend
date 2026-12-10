/**
 * One person's notifications for one project, for the bell.
 *
 * - The unread count is polled every minute (paused while the tab is hidden, refreshed when it is
 *   shown again). A failed poll is silent: the bell keeps the last count.
 * - The list is loaded by `refresh()` (the panel calls it when it opens) and extended by `loadMore()`.
 * - Reading and clearing are optimistic: the list and the count change at once and are put back,
 *   with an error message, when the server refuses.
 * - A server that does not have the endpoints yet (404) gives an empty list and no error.
 * - Answers that arrive after the component is gone, or for another project, are ignored.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'
import {
  clearAll as clearAllCall,
  clearOne,
  getUnreadCount,
  listNotifications,
  markAllRead as markAllReadCall,
  markRead as markReadCall,
  type NotificationItem,
} from './notificationsApi'

export const POLL_MS = 60_000

export type UseNotifications = {
  items: NotificationItem[]
  unread: number
  /** True until the first page has arrived (or failed), so the panel can say "Loading…" once. */
  loading: boolean
  /** A message for the last thing that failed, or null. Cleared by the next successful load. */
  error: string | null
  hasMore: boolean
  refresh: () => Promise<void>
  loadMore: () => Promise<void>
  markRead: (id: string) => Promise<boolean>
  markAllRead: () => Promise<void>
  clear: (id: string) => Promise<void>
  clearAll: () => Promise<void>
}

type State = {
  projectId: string
  items: NotificationItem[]
  nextCursor: string | null
  unread: number
  loaded: boolean
  error: string | null
}

const empty = (projectId: string): State => ({
  projectId,
  items: [],
  nextCursor: null,
  unread: 0,
  loaded: false,
  error: null,
})

const LOAD_FAILED = 'Could not load notifications.'
const MORE_FAILED = 'Could not load more notifications.'
const UPDATE_FAILED = 'Could not update that notification. Try again.'
const UPDATE_ALL_FAILED = 'Could not update the notifications. Try again.'
const UNREAD_CHANGE_EVENT = 'construction:notifications-unread-change'

type UnreadChange = { projectId: string } & ({ delta: number } | { count: number })

let unreadRevision = 0
let writeRevision = 0
let activeWrites = 0

function publishUnreadChange(change: UnreadChange): void {
  unreadRevision += 1
  window.dispatchEvent(new CustomEvent(UNREAD_CHANGE_EVENT, { detail: change }))
}

/** The server answers 404 when it has no notifications API (yet). */
const isMissing = (error: unknown): boolean => error instanceof ApiError && error.status === 404

export function useNotifications(projectId: string): UseNotifications {
  const [raw, setRaw] = useState(() => empty(projectId))
  // Another project: start from nothing (React re-renders at once, before anything is shown).
  if (raw.projectId !== projectId) setRaw(empty(projectId))
  const state = raw.projectId === projectId ? raw : empty(projectId)

  const alive = useRef(true)
  /** The project a "load more" is running for, so a second click does not fetch the page twice. */
  const loadingMoreFor = useRef<string | null>(null)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  /** Change the state, unless the component is gone or the project is no longer this one. */
  const update = useCallback(
    (change: (s: State) => State) => {
      if (!alive.current) return
      setRaw((prev) => (prev.projectId === projectId ? change(prev) : prev))
    },
    [projectId],
  )

  useEffect(() => {
    const onUnreadChange = (event: Event) => {
      const { projectId: changedProject, ...change } = (event as CustomEvent<UnreadChange>).detail
      if (changedProject !== projectId) return
      update((s) => ({
        ...s,
        unread: 'count' in change ? change.count : Math.max(0, s.unread + change.delta),
      }))
    }
    window.addEventListener(UNREAD_CHANGE_EVENT, onUnreadChange)
    return () => window.removeEventListener(UNREAD_CHANGE_EVENT, onUnreadChange)
  }, [projectId, update])

  useEffect(() => {
    const poll = () => {
      if (document.visibilityState === 'hidden') return
      const revision = unreadRevision
      getUnreadCount(projectId).then(
        (unread) => {
          if (activeWrites === 0 && revision === unreadRevision) {
            publishUnreadChange({ projectId, count: unread })
          }
        },
        () => undefined,
      )
    }
    poll()
    const timer = setInterval(poll, POLL_MS)
    document.addEventListener('visibilitychange', poll)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', poll)
    }
  }, [projectId])

  const refresh = useCallback(async () => {
    update((s) => (s.error ? { ...s, error: null } : s))
    const revision = writeRevision
    try {
      const page = await listNotifications(projectId)
      update((s) => ({
        ...s,
        items: page.items,
        nextCursor: page.next_cursor,
        loaded: true,
        error: null,
      }))
      if (revision === writeRevision) {
        publishUnreadChange({ projectId, count: page.unread_count })
      }
    } catch (error) {
      if (isMissing(error)) {
        update((s) => ({ ...s, items: [], nextCursor: null, loaded: true, error: null }))
        publishUnreadChange({ projectId, count: 0 })
      } else {
        update((s) => ({ ...s, error: LOAD_FAILED }))
      }
    }
  }, [projectId, update])

  const cursor = state.nextCursor
  const loadMore = useCallback(async () => {
    if (!cursor || loadingMoreFor.current === projectId) return
    loadingMoreFor.current = projectId
    const revision = writeRevision
    try {
      const page = await listNotifications(projectId, { cursor })
      update((s) => {
        const known = new Set(s.items.map((i) => i.id))
        return {
          ...s,
          items: [...s.items, ...page.items.filter((i) => !known.has(i.id))],
          nextCursor: page.next_cursor,
          error: null,
        }
      })
      if (revision === writeRevision) {
        publishUnreadChange({ projectId, count: page.unread_count })
      }
    } catch {
      update((s) => ({ ...s, error: MORE_FAILED }))
    } finally {
      if (loadingMoreFor.current === projectId) loadingMoreFor.current = null
    }
  }, [cursor, projectId, update])

  /** Run an optimistic change: apply it now, call the server, and undo it with a message on failure. */
  const optimistic = useCallback(
    async (
      apply: (s: State) => State,
      call: () => Promise<unknown>,
      undo: (s: State) => State,
      message: string,
      unreadChange: { apply: UnreadChange; undo: UnreadChange },
    ): Promise<boolean> => {
      update((s) => ({ ...apply(s), error: null }))
      activeWrites += 1
      writeRevision += 1
      publishUnreadChange(unreadChange.apply)
      try {
        await call()
        unreadRevision += 1
        return true
      } catch {
        update((s) => ({ ...undo(s), error: message }))
        publishUnreadChange(unreadChange.undo)
        return false
      } finally {
        activeWrites -= 1
      }
    },
    [update],
  )

  const markRead = useCallback(
    async (id: string) => {
      if (!state.items.some((i) => i.id === id && i.read_at === null)) return true
      const readAt = new Date().toISOString()
      return optimistic(
        (s) => ({
          ...s,
          items: s.items.map((i) => (i.id === id ? { ...i, read_at: readAt } : i)),
        }),
        () => markReadCall(id),
        (s) => ({
          ...s,
          items: s.items.map((i) => (i.id === id ? { ...i, read_at: null } : i)),
        }),
        UPDATE_FAILED,
        {
          apply: { projectId, delta: -1 },
          undo: { projectId, delta: 1 },
        },
      )
    },
    [state.items, optimistic, projectId],
  )

  const markAllRead = useCallback(async () => {
    const wasUnread = new Set(state.items.filter((i) => i.read_at === null).map((i) => i.id))
    const wasCount = state.unread
    const readAt = new Date().toISOString()
    await optimistic(
      (s) => ({
        ...s,
        items: s.items.map((i) => (i.read_at === null ? { ...i, read_at: readAt } : i)),
      }),
      () => markAllReadCall(projectId),
      (s) => ({
        ...s,
        items: s.items.map((i) => (wasUnread.has(i.id) ? { ...i, read_at: null } : i)),
      }),
      UPDATE_ALL_FAILED,
      {
        apply: { projectId, delta: -wasCount },
        undo: { projectId, delta: wasCount },
      },
    )
  }, [state.items, state.unread, projectId, optimistic])

  const clear = useCallback(
    async (id: string) => {
      const index = state.items.findIndex((i) => i.id === id)
      if (index < 0) return
      const gone = state.items[index]
      const wasUnread = gone.read_at === null
      await optimistic(
        (s) => ({
          ...s,
          items: s.items.filter((i) => i.id !== id),
        }),
        () => clearOne(id),
        (s) => {
          if (s.items.some((i) => i.id === id)) return s
          const items = [...s.items]
          items.splice(Math.min(index, items.length), 0, gone)
          return { ...s, items }
        },
        UPDATE_FAILED,
        {
          apply: { projectId, delta: wasUnread ? -1 : 0 },
          undo: { projectId, delta: wasUnread ? 1 : 0 },
        },
      )
    },
    [state.items, optimistic, projectId],
  )

  const clearAll = useCallback(async () => {
    const { items: was, nextCursor: wasCursor, unread: wasCount } = state
    await optimistic(
      (s) => ({ ...s, items: [], nextCursor: null }),
      () => clearAllCall(projectId),
      (s) => ({ ...s, items: was, nextCursor: wasCursor }),
      UPDATE_ALL_FAILED,
      {
        apply: { projectId, delta: -wasCount },
        undo: { projectId, delta: wasCount },
      },
    )
  }, [state, projectId, optimistic])

  return {
    items: state.items,
    unread: state.unread,
    loading: !state.loaded && state.error === null,
    error: state.error,
    hasMore: state.nextCursor !== null,
    refresh,
    loadMore,
    markRead,
    markAllRead,
    clear,
    clearAll,
  }
}
