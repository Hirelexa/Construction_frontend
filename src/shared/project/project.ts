import { useSyncExternalStore } from 'react'
import { getSessionUser, subscribeSession } from '../auth/session'

export type Project = { id: string; name: string; subtitle: string }

/** Shown while the server has no project (or the list has not arrived yet). */
const NONE: Project = { id: '', name: 'No project', subtitle: 'Create one to get started' }

const KEY = 'project:selected'
/** The selected project as last seen, so a refresh can name it before the server's list arrives. */
const LAST_KEY = 'project:last'
const listeners = new Set<() => void>()

type State = {
  projects: readonly Project[]
  selected: string
  project: Project
  /** True once the server's list has arrived, so "no projects" can be told from "not loaded yet". */
  loaded: boolean
}

function remembered(): string {
  try {
    return window.localStorage.getItem(KEY) ?? ''
  } catch {
    return ''
  }
}

function build(projects: readonly Project[], wanted: string, loaded: boolean): State {
  const project = projects.find((p) => p.id === wanted) ?? projects[0] ?? NONE
  return { projects, selected: project.id, project, loaded }
}

function lastSeen(): Project | null {
  try {
    const raw = window.localStorage.getItem(LAST_KEY)
    const p = raw ? (JSON.parse(raw) as Partial<Project>) : null
    return p && typeof p.id === 'string' && p.id && typeof p.name === 'string'
      ? { id: p.id, name: p.name, subtitle: typeof p.subtitle === 'string' ? p.subtitle : '' }
      : null
  } catch {
    return null
  }
}

function rememberLastSeen(project: Project): void {
  try {
    if (project.id) window.localStorage.setItem(LAST_KEY, JSON.stringify(project))
  } catch {
    /* storage unavailable */
  }
}

function forgetLastSeen(): void {
  try {
    window.localStorage.removeItem(LAST_KEY)
  } catch {
    /* storage unavailable */
  }
}

// Until the server answers, show the project this browser had selected last time (not "No
// project"). `loaded` stays false, so nothing treats it as the server's answer.
const last = lastSeen()
let state: State = build(last ? [last] : [], last?.id ?? remembered(), false)

const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
const publish = (next: State) => {
  state = next
  if (next.loaded) rememberLastSeen(next.project)
  listeners.forEach((l) => l())
}

// Signing out forgets it, so the next person never sees the last one's project name.
let signedIn = getSessionUser() !== null
subscribeSession(() => {
  const now = getSessionUser() !== null
  if (signedIn && !now) forgetLastSeen()
  signedIn = now
})

/** The organization's projects, as the server lists them. The remembered choice is kept if it still exists. */
export function setProjects(projects: readonly Project[]): void {
  publish(build(projects, state.selected || remembered(), true))
}

export function setProject(id: string): void {
  try {
    window.localStorage.setItem(KEY, id)
  } catch {
    /* storage unavailable */
  }
  publish(build(state.projects, id, state.loaded))
}

/**
 * Forget the selected project and every remembered one. Used when the person switches
 * organization: another organization's project ids and names mean nothing here.
 */
export function forgetProjectChoice(): void {
  try {
    window.localStorage.removeItem(KEY)
    window.localStorage.removeItem(LAST_KEY)
  } catch {
    /* storage unavailable */
  }
  state = build([], '', false)
  listeners.forEach((l) => l())
}

/** Back to the first project (used by tests). */
export function resetProject(): void {
  publish(build(state.projects, '', state.loaded))
}

export const getProjectId = (): string => state.selected
const snapshot = (): State => state

export function useProject(): Project {
  return useSyncExternalStore(subscribe, snapshot).project
}

export function useProjects(): readonly Project[] {
  return useSyncExternalStore(subscribe, snapshot).projects
}

/** True once the server's list has arrived (before that the project is only the last one seen). */
export function useProjectsLoaded(): boolean {
  return useSyncExternalStore(subscribe, snapshot).loaded
}

/** True when the server has answered and the organization has no project at all. */
export function useNoProjects(): boolean {
  const s = useSyncExternalStore(subscribe, snapshot)
  return s.loaded && s.projects.length === 0
}

/** The pages still built on the sample dataset only have data for Cedar. */
export const isSeedProject = (project: Project): boolean => project.name.toLowerCase() === 'cedar'
