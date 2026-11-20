import { useSyncExternalStore } from 'react'

/** The signed-in person. Never holds a password or token; the backend will issue those later. */
export type SessionUser = {
  id: string
  name: string
  email: string
  /** Display label, for example "Administrator". */
  roleLabel: string
  projects: string
}

const KEY = 'auth:session'
const listeners = new Set<() => void>()

function parse(raw: string | null): SessionUser | null {
  if (!raw) return null
  try {
    const v: unknown = JSON.parse(raw)
    if (typeof v !== 'object' || v === null) return null
    const u = v as Record<string, unknown>
    const fields = ['id', 'name', 'email', 'roleLabel', 'projects'] as const
    if (!fields.every((f) => typeof u[f] === 'string' && u[f])) return null
    return {
      id: u.id as string,
      name: u.name as string,
      email: u.email as string,
      roleLabel: u.roleLabel as string,
      projects: u.projects as string,
    }
  } catch {
    return null
  }
}

function read(): SessionUser | null {
  try {
    return parse(window.localStorage.getItem(KEY)) ?? parse(window.sessionStorage.getItem(KEY))
  } catch {
    return null
  }
}

let current: SessionUser | null = read()

const emit = () => listeners.forEach((l) => l())

const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

/**
 * Starts a session. `remember` keeps it across browser restarts (localStorage); otherwise it lasts
 * for the tab only (sessionStorage).
 */
export function startSession(user: SessionUser, remember: boolean): void {
  current = user
  try {
    const keep = remember ? window.localStorage : window.sessionStorage
    const drop = remember ? window.sessionStorage : window.localStorage
    drop.removeItem(KEY)
    keep.setItem(KEY, JSON.stringify(user))
  } catch {
    /* storage unavailable: the session lasts until the page is reloaded */
  }
  emit()
}

export function endSession(): void {
  current = null
  try {
    window.localStorage.removeItem(KEY)
    window.sessionStorage.removeItem(KEY)
  } catch {
    /* storage unavailable */
  }
  emit()
}

export const getSession = (): SessionUser | null => current

export const useSession = (): SessionUser | null => useSyncExternalStore(subscribe, getSession)

/** Keep every open tab in step: signing out in one tab signs out the others. */
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === KEY || e.key === null) {
      current = read()
      emit()
    }
  })
}
