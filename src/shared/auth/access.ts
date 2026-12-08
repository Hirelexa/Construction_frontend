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

export function isModuleEnabled(user: SessionUser | null, module: ModuleId): boolean {
  if (!user) return false
  if (Array.isArray(user.modules)) return user.modules.includes(module)
  return user.isSystemRole === true || user.roleLabel.toLowerCase() === 'administrator'
}

export const useModuleEnabled = (module: ModuleId): boolean => isModuleEnabled(useSession(), module)

export function portalFor(user: SessionUser | null): string {
  if (!user) return '/access-denied'
  if (user.isSystemRole || user.roleLabel.toLowerCase() === 'administrator') return '/overview'

  const permissions = new Set(
    user.modulePermissions?.hrms ??
      user.permissions.filter((permission) => permission.startsWith('hrms:')),
  )
  if (
    ['hrms:manage', 'hrms:worker_verify', 'hrms:muster_verify', 'hrms:wage_manage'].some((key) =>
      permissions.has(key),
    )
  ) {
    return '/hrms/dashboard'
  }
  if (permissions.has('hrms:invoice_submit') || permissions.has('hrms:worker_submit')) {
    return '/hrms/contractor/home'
  }
  if (permissions.has('hrms:attendance_record')) return '/hrms/site/home'
  if (permissions.has('hrms:view')) return '/hrms/dashboard'
  return '/hrms/me/home'
}

export function defaultLandingPath(user: SessionUser | null): string {
  if (!user) return '/access-denied'
  if (user.isSystemRole || user.roleLabel.toLowerCase() === 'administrator') {
    return '/overview'
  }

  const crm = isModuleEnabled(user, 'crm')
  const hrms = isModuleEnabled(user, 'hrms')
  const hrmsPermissions =
    user.modulePermissions?.hrms ??
    user.permissions.filter((permission) => permission.startsWith('hrms:'))
  if (crm && hrms && hrmsPermissions.every((permission) => permission === 'hrms:view'))
    return '/overview'
  if (hrms) return portalFor(user)
  if (crm) return '/crm/dashboard'
  return '/access-denied'
}

/** Preserve a requested in-app destination only when it does not contradict module access. */
export function resolveLandingPath(user: SessionUser | null, requested?: string): string {
  const fallback = defaultLandingPath(user)
  if (!requested || requested === '/' || requested === '/overview') return fallback
  if (requested === '/crm' || requested.startsWith('/crm/')) {
    return isModuleEnabled(user, 'crm') ? requested : fallback
  }
  if (requested === '/hrms' || requested.startsWith('/hrms/')) {
    return isModuleEnabled(user, 'hrms') ? requested : fallback
  }
  return requested
}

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
