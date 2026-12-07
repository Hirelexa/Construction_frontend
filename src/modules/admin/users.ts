import { authedFetch } from '@shared/auth/authedFetch'
import { createStore } from '@shared/data/createStore'
import {
  toLocalMinute,
  type AccessCatalogue,
  type ApiCustomRole,
  type ApiMember,
  type ApiPage,
  type ModuleId,
  type ModuleRoles,
} from './api'

export type UserStatus = 'Active' | 'Invited' | 'Suspended'

export type AdminUser = {
  id: string
  /** A person who has joined, or a pending invitation (its id is the invitation's). */
  kind: 'user' | 'invitation'
  name: string
  email: string
  status: UserStatus
  isOrgAdmin: boolean
  /** The role key held in each module; a module left out means no access. */
  moduleRoles: ModuleRoles
  /** `YYYY-MM-DDTHH:mm`, or null when the user has never signed in. */
  lastActive: string | null
}

/** A change to a user. In `moduleRoles`, `null` takes the module away and a missing key keeps it. */
export type UserChange = {
  status?: 'active' | 'suspended'
  isOrgAdmin?: boolean
  moduleRoles?: Partial<Record<ModuleId, string | null>>
}

export type Invitation = {
  email: string
  name: string
  isOrgAdmin: boolean
  moduleRoles: ModuleRoles
}

const STATUS: Record<ApiMember['status'], UserStatus> = {
  active: 'Active',
  suspended: 'Suspended',
  invited: 'Invited',
}

const toUser = (m: ApiMember): AdminUser => ({
  id: m.id,
  kind: m.kind,
  name: m.name || m.email,
  email: m.email,
  status: STATUS[m.status],
  isOrgAdmin: m.is_org_admin,
  moduleRoles: m.module_roles ?? {},
  lastActive: m.last_login_at ? toLocalMinute(m.last_login_at) : null,
})

export const adminUsers = createStore<AdminUser[]>([])

/** The roles (pre-defined and custom) of each module enabled for the company. */
export const accessCatalogue = createStore<AccessCatalogue>({ modules: [] })

export async function loadUsers(): Promise<void> {
  const page = await authedFetch<ApiPage<ApiMember>>('/admin/users?limit=100')
  adminUsers.set(page.items.map(toUser))
}

export async function loadCatalogue(): Promise<void> {
  accessCatalogue.set(await authedFetch<AccessCatalogue>('/admin/access/catalogue'))
}

/** Change a user. The server records it in the audit log and refuses unsafe changes. */
export async function updateUser(user: AdminUser, change: UserChange): Promise<void> {
  await authedFetch(`/admin/users/${user.id}`, {
    method: 'PATCH',
    body: {
      ...(change.status ? { status: change.status } : {}),
      ...(change.isOrgAdmin !== undefined ? { is_org_admin: change.isOrgAdmin } : {}),
      ...(change.moduleRoles ? { module_roles: change.moduleRoles } : {}),
    },
  })
  await loadUsers()
}

/** Remove the person from the organization for good. Their audit log entries are kept. */
export async function deleteUser(id: string): Promise<void> {
  await authedFetch(`/admin/users/${id}`, { method: 'DELETE' })
  await loadUsers()
}

export async function inviteUser(invitation: Invitation): Promise<void> {
  await authedFetch('/admin/invitations', {
    method: 'POST',
    body: {
      email: invitation.email.trim(),
      name: invitation.name.trim() || undefined,
      is_org_admin: invitation.isOrgAdmin,
      module_roles: invitation.moduleRoles,
    },
  })
  await loadUsers()
}

export async function resendInvitation(id: string): Promise<void> {
  await authedFetch(`/admin/invitations/${id}/resend`, { method: 'POST' })
  await loadUsers()
}

export async function revokeInvitation(id: string): Promise<void> {
  await authedFetch(`/admin/invitations/${id}`, { method: 'DELETE' })
  await loadUsers()
}

/** A custom role to make or change; on a change, a field left out stays as it is. */
export type CustomRoleInput = { label: string; description: string; permissions: string[] }

/** Make a custom role in a module. 409 on a name already in use, 422 on unknown permissions. */
export async function createCustomRole(
  moduleId: ModuleId,
  input: CustomRoleInput,
): Promise<ApiCustomRole> {
  const role = await authedFetch<ApiCustomRole>('/admin/custom-roles', {
    method: 'POST',
    body: {
      module_id: moduleId,
      label: input.label.trim(),
      ...(input.description.trim() ? { description: input.description.trim() } : {}),
      permissions: input.permissions,
    },
  })
  await loadCatalogue()
  return role
}

export async function updateCustomRole(
  id: string,
  change: Partial<CustomRoleInput>,
): Promise<ApiCustomRole> {
  const role = await authedFetch<ApiCustomRole>(`/admin/custom-roles/${id}`, {
    method: 'PATCH',
    body: change,
  })
  await loadCatalogue()
  return role
}

/** Delete a custom role. 409 `role_in_use` while people or invitations still hold it. */
export async function deleteCustomRole(id: string): Promise<void> {
  await authedFetch(`/admin/custom-roles/${id}`, { method: 'DELETE' })
  await loadCatalogue()
}
