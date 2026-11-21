import { useCallback, useEffect, useState } from 'react'
import { ApiError } from '@shared/api/client'
import { findProjectId } from '@shared/api/projects'
import { loadInventory, type Inventory } from './api'

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'no-project' }
  /** `rev` goes up after every reload, so panels that fetch their own detail know to refresh. */
  | { status: 'ready'; data: Inventory; rev: number }

export const errorMessage = (error: unknown): string =>
  error instanceof ApiError ? error.message : 'Something went wrong. Try again.'

/** Loads the inventory of the backend project that matches `projectName`. */
export function useInventory(projectName: string) {
  const [state, setState] = useState<State>({ status: 'loading' })

  useEffect(() => {
    let live = true
    void (async () => {
      try {
        const projectId = await findProjectId(projectName)
        const next: State = projectId
          ? { status: 'ready', data: await loadInventory(projectId), rev: 0 }
          : { status: 'no-project' }
        if (live) setState(next)
      } catch (error) {
        if (live) setState({ status: 'error', message: errorMessage(error) })
      }
    })()
    return () => {
      live = false
    }
  }, [projectName])

  /** Fetch everything again after a change. Keeps what is on screen if the request fails. */
  const reload = useCallback(async (projectId: string) => {
    const data = await loadInventory(projectId)
    setState((prev) => ({ status: 'ready', data, rev: prev.status === 'ready' ? prev.rev + 1 : 0 }))
  }, [])

  return { state, reload }
}
