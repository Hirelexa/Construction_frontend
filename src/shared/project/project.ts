import { useSyncExternalStore } from 'react'

export type Project = { id: string; name: string; subtitle: string }

/** Shown while the server has no project (or the list has not arrived yet). */
const NONE: Project = { id: '', name: 'No project', subtitle: 'Create one to get started' }

const KEY = 'project:selected'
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

let state: State = build([], remembered(), false)

const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
const publish = (next: State) => {
  state = next
  listeners.forEach((l) => l())
}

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

/** True when the server has answered and the organization has no project at all. */
export function useNoProjects(): boolean {
  const s = useSyncExternalStore(subscribe, snapshot)
  return s.loaded && s.projects.length === 0
}

/** The pages still built on the sample dataset only have data for Cedar. */
export const isSeedProject = (project: Project): boolean => project.name.toLowerCase() === 'cedar'
