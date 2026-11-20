import { nowIso } from '../format'
import type { Db } from '../seed'
import { uid } from '../store'
import type { Activity, ActivityType } from '../types'

type LogInput = {
  entityId: string
  type: ActivityType
  actor: string
  title: string
  body?: string
  chips?: string[]
}

/** Single source of truth for timeline entries; every mutation calls this. */
export function logActivity(db: Db, input: LogInput): Activity {
  const activity: Activity = { id: uid(db, 'a'), createdAt: nowIso(), ...input }
  db.activities.push(activity)
  return activity
}

export function listActivities(
  db: Db,
  entityId: string,
  types: readonly string[] = [],
): Activity[] {
  return db.activities
    .filter((a) => a.entityId === entityId && (types.length === 0 || types.includes(a.type)))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))
}

export const userName = (db: Db, id: string | undefined): string =>
  id === 'System' ? 'System' : (db.users.find((u) => u.id === id)?.name ?? '—')
