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

export async function loadAuditLog({
  limit,
  offset,
  category,
  query,
}: {
  limit: number
  offset: number
  category?: AuditCategory
  query?: string
}): Promise<{ total: number; entries: AuditEntry[] }> {
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) })
  if (category) params.set('category', category)
  if (query) params.set('q', query)
  const page = await authedFetch<ApiPage<ApiAuditEntry>>(`/admin/audit-log?${params}`)
  return {
    total: page.total,
    entries: page.items.map((e) => ({
      id: e.id,
      at: toLocalMinute(e.created_at),
      actor: e.actor_label,
      category: e.category,
      action: e.action,
      detail: e.detail,
      ip: e.ip ?? '',
    })),
  }
}

export async function exportAuditLog({
  category,
  query,
}: {
  category?: AuditCategory
  query?: string
}): Promise<Blob> {
  const params = new URLSearchParams()
  if (category) params.set('category', category)
  if (query) params.set('q', query)
  const suffix = params.toString()
  return authedFetch<Blob>(`/admin/audit-log/export${suffix ? `?${suffix}` : ''}`, {
    responseAs: 'blob',
  })
}
