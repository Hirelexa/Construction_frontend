import { useEffect, useState } from 'react'
import { errorMessage } from '../api/client'
import { findProjectId } from '../api/projects'
import { useProject } from '../project/project'

export type SpcfProject =
  | { status: 'loading' }
  | { status: 'no-project' }
  | { status: 'error'; message: string }
  | { status: 'ready'; projectId: string; name: string }

/**
 * The backend project for the selected one (matched by name, like Finance). Keyed by the project
 * name, so switching projects drops the previous result at once.
 */
export function useSpcfProject(): SpcfProject {
  const { name } = useProject()
  const [state, setState] = useState<{ name: string; value: SpcfProject } | null>(null)
  useEffect(() => {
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
  }, [name])
  return state?.name === name ? state.value : { status: 'loading' }
}
