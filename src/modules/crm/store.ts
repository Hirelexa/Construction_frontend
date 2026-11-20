import { useSyncExternalStore } from 'react'
import {
  getProjectId,
  resetProject,
  SEED_PROJECT_ID,
  setProject,
  useProject,
} from '@shared/project/project'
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
  resetProject()
  listeners.forEach((l) => l())
}

export { setProject, useProject }

let scoped: { source: Db; view: Db } | null = null

/** Data for the selected project: the seeded project sees everything, others see an empty CRM. */
function getScopedDb(): Db {
  if (getProjectId() === SEED_PROJECT_ID) return db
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
  useProject()
  return useSyncExternalStore(subscribe, getScopedDb)
}

export function uid(draft: Db, prefix: string): string {
  draft.nextId += 1
  return `${prefix}${draft.nextId}`
}
