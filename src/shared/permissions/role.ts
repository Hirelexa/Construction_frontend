import { useSyncExternalStore } from 'react'

export type Role = 'admin' | 'sales'

export const ROLE_LABEL: Record<Role, string> = {
  admin: 'Project admin',
  sales: 'Sales executive',
}

const KEY = 'role:preview'
const listeners = new Set<() => void>()
let role: Role = (() => {
  try {
    return window.localStorage.getItem(KEY) === 'sales' ? 'sales' : 'admin'
  } catch {
    return 'admin'
  }
})()

const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function setRole(next: Role): void {
  role = next
  try {
    window.localStorage.setItem(KEY, next)
  } catch {
    /* storage unavailable */
  }
  listeners.forEach((l) => l())
}

/** "Preview as" role. Only Project admin may see permission-controlled fields. */
export const useRole = (): Role => useSyncExternalStore(subscribe, () => role)

export const canSeeExtendedFields = (r: Role): boolean => r === 'admin'
