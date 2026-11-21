/** Wire types for the backend's /admin endpoints, and small helpers shared by the admin stores. */

export type ApiRole = {
  id: string
  name: string
  description: string
  is_system: boolean
  permissions: string[]
  user_count: number
}

export type ApiMember = {
  kind: 'user' | 'invitation'
  id: string
  name: string
  email: string
  role_id: string
  role_name: string
  status: 'active' | 'suspended' | 'invited'
  last_login_at: string | null
  expires_at: string | null
}

export type ApiAuditEntry = {
  id: string
  created_at: string
  actor_label: string
  category: 'Roles' | 'Users' | 'Security'
  action: string
  detail: string
  ip: string | null
}

export type ApiPage<T> = { items: T[]; total: number; limit: number; offset: number }

/** `2026-11-20T09:15:00Z` -> local `2026-11-20T14:45`, the format `fmtDayTime` expects. */
export function toLocalMinute(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** The UI keys permissions `module.action`; the API uses `module:action`. */
export const toApiKey = (uiKey: string) => uiKey.replace('.', ':')
export const toUiKey = (apiKey: string) => apiKey.replace(':', '.')
