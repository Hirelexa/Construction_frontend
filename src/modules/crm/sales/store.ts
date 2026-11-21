import { useSyncExternalStore } from 'react'
import {
  getProjectId,
  resetProject,
  SEED_PROJECT_ID,
  setProject,
  useProject,
} from '@shared/project/project'
import { createSeed, type Db } from './seed'
import type { Booking, Lead, Opportunity, User } from './types'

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

/**
 * Set while the leads come from the backend: the id of the local project they belong to. Opportunities,
 * bookings and the rest of the demo data still belong to the seeded project only.
 */
let liveFor: string | null = null
export const getLiveFor = (): string | null => liveFor
export function setLiveFor(projectId: string | null): void {
  liveFor = projectId
  scoped = null
  listeners.forEach((l) => l())
}

/** Replace the opportunities and bookings with the server's. */
export function replaceSales(
  opportunities: Opportunity[],
  bookings: Booking[],
  owners: User[] = [],
): void {
  mutate((draft) => {
    const leadIds = new Set(draft.leads.map((l) => l.id))
    // An opportunity whose lead is archived is not listed: the lead is not on screen either.
    draft.opportunities = opportunities.filter((o) => leadIds.has(o.leadId))
    draft.bookings = bookings
    draft.users = [...draft.users.filter((u) => !owners.some((o) => o.id === u.id)), ...owners]
  })
}

/** Replace the leads with the server's. What hangs off a demo lead (opportunities, notes...) goes. */
export function replaceLeads(leads: Lead[], owners: User[]): void {
  mutate((draft) => {
    const ids = new Set(leads.map((l) => l.id))
    draft.leads = leads
    draft.users = [...draft.users.filter((u) => !owners.some((o) => o.id === u.id)), ...owners]
    draft.opportunities = draft.opportunities.filter((o) => ids.has(o.leadId))
    draft.activities = draft.activities.filter((a) => ids.has(a.entityId))
    draft.calls = draft.calls.filter((c) => ids.has(c.entityId))
    draft.tasks = draft.tasks.filter((t) => ids.has(t.entityId))
    draft.notes = draft.notes.filter((n) => ids.has(n.entityId))
    draft.siteVisits = draft.siteVisits.filter((v) => ids.has(v.entityId))
    draft.emails = draft.emails.filter((e) => ids.has(e.entityId))
    draft.costSheets = draft.costSheets.filter((c) => ids.has(c.entityId))
    draft.leadDocuments = draft.leadDocuments.filter((d) => ids.has(d.entityId))
  })
}

let scoped: { source: Db; view: Db } | null = null

/** Data for the selected project: the seeded project sees everything, others see nothing. */
function getScopedDb(): Db {
  if (getProjectId() === SEED_PROJECT_ID || liveFor === getProjectId()) return db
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
