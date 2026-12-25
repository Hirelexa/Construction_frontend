import { useEffect, useState } from 'react'
import { errorMessage } from '../api/client'
import { findProjectId } from '../api/projects'
import { useProject, useProjectsLoaded } from '../project/project'

export type SpcfProject =
  | { status: 'loading' }
  | { status: 'no-project' }
  | { status: 'error'; message: string }
  | { status: 'ready'; projectId: string; name: string }

/**
 * The backend project for the selected one. Once the server's project list has arrived the selected project's own id is used,
 * so two projects with the same name stay apart; until then (and when no id is known) it is matched by name, like Finance.
 * Keyed by the project name and id, so switching projects drops the previous result at once.
 */
export function useSpcfProject(): SpcfProject {
  const { id, name } = useProject()
  const loaded = useProjectsLoaded()
  const known = loaded && id !== ''
  const [state, setState] = useState<{ name: string; value: SpcfProject } | null>(null)
  useEffect(() => {
    if (known) return
    let live = true
    findProjectId(name)
      .then((id) => {
        if (live)
          setState({
            name,
            value: id ? { status: 'ready', projectId: id, name } : { status: 'no-project' },
          })
      })
      .catch((e: unknown) => {
        if (live) setState({ name, value: { status: 'error', message: errorMessage(e) } })
      })
    return () => {
      live = false
    }
  }, [name, known])
  if (known) return { status: 'ready', projectId: id, name }
  return state?.name === name ? state.value : { status: 'loading' }
}
