import { useState } from 'react'
import { errorMessage } from '../api/client'
import { reloadApp, switchOrganization } from './organizations'
import { useSession } from './session'

/**
 * The "switch organization" action for a menu or a page: `pick(id)` starts a session in that
 * organization and reloads the app; `busy` is the id being switched to, and `problem` the server's
 * reason when it refuses.
 */
export function useSwitchOrganization(onDone?: () => void) {
  const session = useSession()
  const [busy, setBusy] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  const pick = async (id: string) => {
    if (busy || id === session?.organizationId) return
    setBusy(id)
    setProblem(null)
    try {
      await switchOrganization(id)
      onDone?.()
      reloadApp('/overview')
    } catch (error) {
      setBusy(null)
      setProblem(errorMessage(error))
    }
  }

  return { pick, busy, problem, currentId: session?.organizationId }
}
