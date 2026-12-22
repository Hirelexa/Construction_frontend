import { authedFetch } from '@shared/auth/authedFetch'
import { fetchEveryPage } from '@shared/api/pagination'
import { createStore } from '@shared/data/createStore'
import { toLocalMinute, type ApiMember, type ApiPage } from './api'

export type UserStatus = 'Active' | 'Invited' | 'Suspended'

export type AdminUser = {
  id: string
  /** A person who has joined, or a pending invitation (its id is the invitation's). */
  kind: 'user' | 'invitation'
  name: string
  email: string
  roleId: string
  /** What the invitation or role is called by the server; shown for an invitation without a role. */
  roleName: string
  /** What an invitation grants when it is for one module or project, not the organization. */
  scopedTo?: 'crm' | 'hrms' | 'project'
  status: UserStatus
  /** `YYYY-MM-DDTHH:mm`, or null when the user has never signed in. */
  lastActive: string | null
  projects: string
}

const STATUS: Record<ApiMember['status'], UserStatus> = {
  active: 'Active',
  suspended: 'Suspended',
  invited: 'Invited',
}

function scopeOf(m: ApiMember): AdminUser['scopedTo'] {
  if (m.kind !== 'invitation') return undefined
  if (m.target_type === 'project') return 'project'
  if (m.target_type === 'module') return m.target_module_id === 'hrms' ? 'hrms' : 'crm'
  // An older shape: the role name carries the module (or `project`) when there is no role.
  return m.role_id ? undefined : (m.role_name as 'crm' | 'hrms' | 'project' | null) || undefined
}

const toUser = (m: ApiMember): AdminUser => ({
  id: m.id,
  kind: m.kind,
  name: m.name || m.email,
  email: m.email,
  roleId: m.role_id ?? '',
  roleName: m.role_name ?? '',
  scopedTo: scopeOf(m),
  status: STATUS[m.status],
  lastActive: m.last_login_at ? toLocalMinute(m.last_login_at) : null,
  projects: 'All projects',
})

export const adminUsers = createStore<AdminUser[]>([])

export async function loadUsers(): Promise<void> {
  const page = await fetchEveryPage<ApiPage<ApiMember>>('/admin/users')
  adminUsers.set(page.items.map(toUser))
}

/** Change a role. The server records it in the audit log and refuses unsafe changes. */
export async function setUserRole(user: AdminUser, roleId: string): Promise<void> {
  await authedFetch(`/admin/users/${user.id}`, { method: 'PATCH', body: { role_id: roleId } })
  await loadUsers()
}

export async function setUserStatus(user: AdminUser, status: UserStatus): Promise<void> {
  await authedFetch(`/admin/users/${user.id}`, {
    method: 'PATCH',
    body: { status: status.toLowerCase() },
  })
  await loadUsers()
}

/** What an invitation grants: an organization role, or access to one module or one project. */
export type InviteGrant =
  | { type: 'organization'; roleId: string }
  /** `contractorId`: the labour contractor an HRMS Contractor-role invitee acts for. */
  | { type: 'module'; module: string; roleId: string; contractorId?: string }
  | { type: 'project'; projectId: string; roleId: string }

function invitationBody(email: string, name: string, grant: InviteGrant) {
  const base = { email: email.trim(), name: name.trim() || undefined }
  if (grant.type === 'organization') return { ...base, role_id: grant.roleId }
  if (grant.type === 'module') {
    return {
      ...base,
      target_type: 'module',
      target_module_id: grant.module,
      module_role_id: grant.roleId,
      ...(grant.contractorId ? { contractor_id: grant.contractorId } : {}),
    }
  }
  return {
    ...base,
    target_type: 'project',
    target_project_id: grant.projectId,
    project_role_id: grant.roleId,
  }
}

export async function inviteUser(email: string, name: string, grant: InviteGrant): Promise<void> {
  await authedFetch('/admin/invitations', {
    method: 'POST',
    body: invitationBody(email, name, grant),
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
