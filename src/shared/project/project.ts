import { useSyncExternalStore } from 'react'

export type Project = { id: string; name: string; subtitle: string }

export const PROJECTS: readonly Project[] = [
  { id: 'p1', name: 'Cedar', subtitle: '3 towers · 240 flats' },
  { id: 'p2', name: 'Maple', subtitle: '2 towers · 120 flats' },
  { id: 'p3', name: 'Birch', subtitle: '1 tower · 60 flats' },
]

/** All seeded data belongs to this project; the others start empty. */
export const SEED_PROJECT_ID = 'p1'

const KEY = 'project:selected'
const listeners = new Set<() => void>()

let selected: string = (() => {
  try {
    const saved = window.localStorage.getItem(KEY) ?? window.localStorage.getItem('crm:project')
    return PROJECTS.some((p) => p.id === saved) ? (saved as string) : SEED_PROJECT_ID
  } catch {
    return SEED_PROJECT_ID
  }
})()

const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function setProject(id: string): void {
  selected = id
  try {
    window.localStorage.setItem(KEY, id)
    window.localStorage.setItem('crm:project', id)
  } catch {
    /* storage unavailable */
  }
  listeners.forEach((l) => l())
}

export function resetProject(): void {
  selected = SEED_PROJECT_ID
  listeners.forEach((l) => l())
}

export const getProjectId = (): string => selected

export function useProject(): Project {
  const id = useSyncExternalStore(subscribe, getProjectId)
  return PROJECTS.find((p) => p.id === id) ?? PROJECTS[0]
}
