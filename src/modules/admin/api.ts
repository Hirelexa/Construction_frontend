/** Wire types for the backend's /admin endpoints, and small helpers shared by the admin stores. */

import type { ModuleId, ModuleRoles } from '@shared/auth/session'

export type { ModuleId, ModuleRoles }

/** A pre-defined role, fixed in the backend's code. */
export type CatalogueRole = {
  key: string
  label: string
  description: string
  permissions: string[]
}

/** GET /admin/access/catalogue: only the modules enabled for the company. */
export type AccessCatalogue = {
  modules: { id: ModuleId; label: string; roles: CatalogueRole[] }[]
}

export type ApiMember = {
  kind: 'user' | 'invitation'
  id: string
  name: string
  email: string
  status: 'active' | 'suspended' | 'invited'
  is_org_admin: boolean
  module_roles: ModuleRoles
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
