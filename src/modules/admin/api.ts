/** Wire types for the backend's /admin endpoints, and small helpers shared by the admin stores. */

import type { ModuleId, ModuleRoles } from '@shared/auth/session'

export type { ModuleId, ModuleRoles }

/**
 * A role in a module: pre-defined (fixed in the backend's code, locked) or custom (made by an org
 * admin; its key is `custom:<uuid>`). Both are given to people the same way, by key.
 */
export type CatalogueRole = {
  key: string
  label: string
  description: string
  permissions: string[]
  /** Made by an org admin, so it can be edited and deleted. Missing means pre-defined. */
  custom?: boolean
  /** The custom role's id, for editing; null for a pre-defined role. */
  id?: string | null
  /** How many people hold it. */
  user_count?: number
}

/** GET /admin/access/catalogue: only the modules enabled for the company. */
export type AccessCatalogue = {
  modules: {
    id: ModuleId
    label: string
    /** Every permission key of the module, offered when making a custom role. */
    permissions?: string[]
    roles: CatalogueRole[]
  }[]
}

/** A role as offered in a dropdown: custom ones say so, as two roles may share a name otherwise. */
export const roleOptionLabel = (role: Pick<CatalogueRole, 'label' | 'custom'>): string =>
  role.custom ? `${role.label} (custom)` : role.label

/** What POST and PATCH /admin/custom-roles answer. */
export type ApiCustomRole = {
  id: string
  key: string
  module_id: ModuleId
  label: string
  description: string | null
  permissions: string[]
  user_count: number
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
  /** For an invitation to one module or one project: what it is for. Absent otherwise. */
  target_type?: 'organization' | 'module' | 'project' | null
  target_module_id?: string | null
  /** Older servers name such an invitation's target in its role fields instead. */
  role_id?: string | null
  role_name?: string | null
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
