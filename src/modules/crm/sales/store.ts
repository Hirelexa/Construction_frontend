import { useSyncExternalStore } from 'react'
import { resetProject, setProject, useProject } from '@shared/project/project'
import { emptyDb, type Db } from './db'
import type { Booking, Lead, Opportunity, User } from './types'

/**
 * In-memory "database" for the mock service layer. Services read/write it through
 * `getDb` / `mutate`; components subscribe through `useDb`. Replace the services
 * (not the components) when a real API is available.
 */
let db: Db = emptyDb()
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

export function resetDb(next: Db = emptyDb()): void {
  db = next
  resetProject()
  listeners.forEach((l) => l())
}

export { setProject, useProject }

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

export const useDb = (): Db => {
  useProject()
  return useSyncExternalStore(subscribe, getDb)
}

export function uid(draft: Db, prefix: string): string {
  draft.nextId += 1
  return `${prefix}${draft.nextId}`
}
