import { authedFetch } from '@shared/auth/authedFetch'
import { createStore } from '@shared/data/createStore'
import { toLocalMinute, type ApiAuditEntry, type ApiPage } from './api'

export type AuditCategory =
  'Roles' | 'Users' | 'Security' | 'Inventory' | 'Marketing' | 'Organization'

export type AuditEntry = {
  id: string
  /** Local date and time as `YYYY-MM-DDTHH:mm`. */
  at: string
  actor: string
  category: AuditCategory
  action: string
  detail: string
  ip: string
}

/** The organization's audit log, newest first. Entries are written by the server, never here. */
export const auditLog = createStore<AuditEntry[]>([])

export async function loadAuditLog(): Promise<void> {
  const page = await authedFetch<ApiPage<ApiAuditEntry>>('/admin/audit-log?limit=100')
  auditLog.set(
    page.items.map((e) => ({
      id: e.id,
      at: toLocalMinute(e.created_at),
      actor: e.actor_label,
      category: e.category,
      action: e.action,
      detail: e.detail,
      ip: e.ip ?? '',
    })),
  )
}
