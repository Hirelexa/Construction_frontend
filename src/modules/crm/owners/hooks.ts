import { useCallback, useEffect, useState } from 'react'
import { findProjectId } from '@shared/api/projects'
import { useCan } from '@shared/auth/useCan'
import { errorMessage, listDocuments, loadTowers, type DocOwner, type Keyset } from './api'

export type LoadState<T> =
  { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: T }

/**
 * Runs `load` whenever it changes (memoise it on its inputs) and on `reload()`. A reload keeps what
 * is on screen until the new answer arrives; a new `load` shows the loading state.
 */
export function useLoad<T>(load: () => Promise<T>) {
  const [loaded, setLoaded] = useState<{ source: () => Promise<T>; state: LoadState<T> } | null>(
    null,
  )
  const [rev, setRev] = useState(0)
  useEffect(() => {
    let live = true
    load().then(
      (data) => live && setLoaded({ source: load, state: { status: 'ready', data } }),
      (error: unknown) =>
        live &&
        setLoaded({ source: load, state: { status: 'error', message: errorMessage(error) } }),
    )
    return () => {
      live = false
    }
  }, [load, rev])
  const state: LoadState<T> = loaded?.source === load ? loaded.state : { status: 'loading' }
  const reload = useCallback(() => setRev((r) => r + 1), [])
  /** Replace the data with what a write returned, without asking the server again. */
  const set = useCallback(
    (data: T) => setLoaded({ source: load, state: { status: 'ready', data } }),
    [load],
  )
  return { state, reload, set }
}

/** A keyset-paginated list: the first page on load, then `more()` appends the next one. */
export function useKeyset<T>(load: (cursor: string | null) => Promise<Keyset<T>>) {
  const first = useCallback(() => load(null), [load])
  const { state, reload, set } = useLoad(first)
  const [busy, setBusy] = useState(false)
  const more = useCallback(async () => {
    if (state.status !== 'ready' || !state.data.next_cursor) return
    setBusy(true)
    try {
      const page = await load(state.data.next_cursor)
      set({ items: [...state.data.items, ...page.items], next_cursor: page.next_cursor })
    } finally {
      setBusy(false)
    }
  }, [state, load, set])
  /** Change items in place after a write (for example a new KYC status). */
  const patch = useCallback(
    (change: (items: T[]) => T[]) => {
      if (state.status === 'ready') set({ ...state.data, items: change(state.data.items) })
    },
    [state, set],
  )
  return { state, reload, more, busy, patch }
}

type ProjectState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'no-project' }
  | { status: 'ready'; projectId: string }

/** The backend project that matches the selected project's name. */
export function useBackendProject(name: string): ProjectState {
  const [state, setState] = useState<ProjectState>({ status: 'loading' })
  useEffect(() => {
    let live = true
    findProjectId(name)
      .then((id) => {
        if (live) setState(id ? { status: 'ready', projectId: id } : { status: 'no-project' })
      })
      .catch((error: unknown) => {
        if (live) setState({ status: 'error', message: errorMessage(error) })
      })
    return () => {
      live = false
    }
  }, [name])
  return state
}

export type Tower = { id: string; name: string }

/**
 * The project's towers, for the tower filter. They come from Inventory, so people without
 * `inventory:view` get none and the filter is not offered.
 */
export function useTowers(projectId: string): Tower[] {
  const canRead = useCan('inventory:view')
  const [towers, setTowers] = useState<Tower[]>([])
  useEffect(() => {
    if (!canRead) return
    let live = true
    loadTowers(projectId)
      .then((list) => {
        if (live) setTowers([...list].sort((a, b) => a.sort_order - b.sort_order))
      })
      .catch(() => undefined) // the filter is optional
    return () => {
      live = false
    }
  }, [projectId, canRead])
  return canRead ? towers : []
}

/** `value`, once it has stopped changing for `ms`. For search boxes that query the server. */
export function useDebounced<T>(value: T, ms = 300): T {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms)
    return () => clearTimeout(timer)
  }, [value, ms])
  return settled
}

const DOCUMENT_PAGE = 50

/** The documents of a customer or a booking, newest first, with "Load more". */
export function useDocuments(owner: DocOwner) {
  const customerId = 'customerId' in owner ? owner.customerId : null
  const bookingId = 'bookingId' in owner ? owner.bookingId : null
  return useKeyset(
    useCallback(
      (cursor: string | null) =>
        listDocuments(
          customerId ? { customerId } : { bookingId: bookingId ?? '' },
          cursor,
          DOCUMENT_PAGE,
        ),
      [customerId, bookingId],
    ),
  )
}

export type DocumentList = ReturnType<typeof useDocuments>
