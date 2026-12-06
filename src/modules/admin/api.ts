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
  /** Null for an invitation to one module or project, which carries no organization role. */
  role_id: string | null
  /** For such an invitation: the module id (`crm`, `hrms`) or `project`. */
  role_name: string | null
  status: 'active' | 'suspended' | 'invited'
  /** For an invitation: what it grants. Absent from servers that only know organization invites. */
  target_type?: 'organization' | 'module' | 'project' | null
  target_module_id?: string | null
  last_login_at: string | null
  expires_at: string | null
}

export type ApiAuditEntry = {
  id: string
  created_at: string
  actor_label: string
  category: 'Roles' | 'Users' | 'Security' | 'Inventory' | 'Marketing' | 'Organization'
  action: string
  detail: string
  ip: string | null
}

export type ApiPage<T> = { items: T[]; total: number; limit: number; offset: number }

export { toLocalMinute } from '@shared/utils/format'

/** The UI keys permissions `module.action`; the API uses `module:action`. */
export const toApiKey = (uiKey: string) => uiKey.replace('.', ':')
export const toUiKey = (apiKey: string) => apiKey.replace(':', '.')
