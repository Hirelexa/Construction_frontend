import { useSyncExternalStore } from 'react'

export type Project = { id: string; name: string; subtitle: string }

/** Shown while the server has no project (or the list has not arrived yet). */
const NONE: Project = { id: '', name: 'No project', subtitle: 'Create one to get started' }

const KEY = 'project:selected'
const listeners = new Set<() => void>()

type State = { projects: readonly Project[]; selected: string; project: Project }

function remembered(): string {
  try {
    return window.localStorage.getItem(KEY) ?? ''
  } catch {
    return ''
  }
}

function build(projects: readonly Project[], wanted: string): State {
  const project = projects.find((p) => p.id === wanted) ?? projects[0] ?? NONE
  return { projects, selected: project.id, project }
}

let state: State = build([], remembered())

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
  publish(build(projects, state.selected || remembered()))
}

export function setProject(id: string): void {
  try {
    window.localStorage.setItem(KEY, id)
  } catch {
    /* storage unavailable */
  }
  publish(build(state.projects, id))
}

/** Back to the first project (used by tests). */
export function resetProject(): void {
  publish(build(state.projects, ''))
}

export const getProjectId = (): string => state.selected
const snapshot = (): State => state

export function useProject(): Project {
  return useSyncExternalStore(subscribe, snapshot).project
}

export function useProjects(): readonly Project[] {
  return useSyncExternalStore(subscribe, snapshot).projects
}

/** The pages still built on the sample dataset only have data for Cedar. */
export const isSeedProject = (project: Project): boolean => project.name.toLowerCase() === 'cedar'
