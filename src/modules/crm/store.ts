import { useSyncExternalStore } from 'react'
import { PROJECTS, SEED_PROJECT_ID } from './constants'
import { createSeed, type Db } from './seed'

/**
 * In-memory "database" for the mock service layer. Services read/write it through
 * `getDb` / `mutate`; components subscribe through `useDb`. Replace the services
 * (not the components) when a real API is available.
 */
let db: Db = createSeed()
const listeners = new Set<() => void>()

export const getDb = (): Db => db

export function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Apply a change and notify subscribers (a new top-level reference is published). */
export function mutate<T>(fn: (draft: Db) => T): T {
  const result = fn(db)
  db = { ...db }
  listeners.forEach((l) => l())
  return result
}

export function resetDb(): void {
  db = createSeed()
  projectId = SEED_PROJECT_ID
  listeners.forEach((l) => l())
}

const PROJECT_KEY = 'crm:project'
let projectId: string = (() => {
  try {
    const saved = window.localStorage.getItem(PROJECT_KEY)
    return PROJECTS.some((p) => p.id === saved) ? (saved as string) : SEED_PROJECT_ID
  } catch {
    return SEED_PROJECT_ID
  }
})()

export function setProject(id: string): void {
  projectId = id
  try {
    window.localStorage.setItem(PROJECT_KEY, id)
  } catch {
    /* storage unavailable */
  }
  listeners.forEach((l) => l())
}

export const useProject = () => {
  const id = useSyncExternalStore(subscribe, () => projectId)
  return PROJECTS.find((p) => p.id === id) ?? PROJECTS[0]
}

let scoped: { source: Db; view: Db } | null = null

/** Data for the selected project: the seeded project sees everything, others see an empty CRM. */
function getScopedDb(): Db {
  if (projectId === SEED_PROJECT_ID) return db
  if (scoped?.source !== db) {
    scoped = {
      source: db,
      view: {
        ...db,
        leads: [],
        opportunities: [],
        activities: [],
        calls: [],
        tasks: [],
        notes: [],
        siteVisits: [],
        emails: [],
        costSheets: [],
        leadDocuments: [],
        bookings: [],
        documents: [],
      },
    }
  }
  return scoped.view
}

export const useDb = (): Db => {
  useSyncExternalStore(subscribe, () => projectId)
  return useSyncExternalStore(subscribe, getScopedDb)
}

export function uid(draft: Db, prefix: string): string {
  draft.nextId += 1
  return `${prefix}${draft.nextId}`
}
