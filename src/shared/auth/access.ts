import { apiFetch } from '../api/client'
import {
  getAccessToken,
  getSessionUser,
  toSessionUser,
  updateSessionUser,
  useSession,
  type ApiSession,
  type ModuleId,
  type SessionUser,
} from './session'

/**
 * Whether a module is open to this person. Unknown (`modules` missing) counts as open, so a server
 * that does not report modules behaves as before; the server still refuses what is not allowed.
 */
export function isModuleEnabled(user: SessionUser | null, module: ModuleId): boolean {
  if (!user) return false
  return user.modules == null || user.modules.includes(module)
}

export const useModuleEnabled = (module: ModuleId): boolean => isModuleEnabled(useSession(), module)

type ApiMe = ApiSession['user']

const listeners = new Set<() => void>()

/**
 * Call `listener` each time the person's access was re-read from the server (after a refused
 * request), so lists built on it, such as the projects they can open, can be loaded again.
 * Returns the unsubscribe function.
 */
export function onAccessReloaded(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const MIN_GAP_MS = 5_000
let lastReload = 0
let reloading: Promise<void> | null = null

/**
 * Ask the server what this person can open right now and update the session. Called when a request
 * is refused with 403, which is what a revoked membership looks like: if the module is gone from
 * the answer, its screens turn into "no access" instead of failing one request at a time. At most
 * one request every few seconds, and a failure changes nothing.
 */
export function reloadAccess(options: { force?: boolean } = {}): Promise<void> {
  if (reloading) return reloading
  const now = Date.now()
  if (!options.force && now - lastReload < MIN_GAP_MS) return Promise.resolve()
  lastReload = now
  const started = getSessionUser()
  reloading = (async () => {
    try {
      const me = await apiFetch<ApiMe>('/auth/me', { token: getAccessToken() })
      const current = getSessionUser()
      // Ignore the answer if the person signed out or switched organization meanwhile.
      if (
        !current ||
        current.id !== started?.id ||
        current.organizationId !== started?.organizationId
      ) {
        return
      }
      updateSessionUser({ ...toSessionUser(me), organizationId: current.organizationId })
      listeners.forEach((l) => l())
    } catch {
      /* keep what we know; the next refused request tries again */
    } finally {
      reloading = null
    }
  })()
  return reloading
}

/** For tests: forget the throttle. */
export function resetAccessReload(): void {
  lastReload = 0
  reloading = null
}
