/**
 * Module and project access: who may open a business module, who belongs to a project, and the
 * roles each of those grants.
 *
 * These are the endpoints of the backend branch `feature/scoped-access-backend` (admin_router.py).
 * Invitations carry `target_type`, `target_module_id`, `target_project_id`, `module_role_id` and
 * `project_role_id`. A PATCH changes exactly one of `role_id` or `status`. Everything the server
 * decides (who may change what, last administrator, ...) stays on the server; if an endpoint is
 * missing (an older server) the screens say so instead of failing silently.
 *
 *   GET    /admin/module-roles?module_id=crm|hrms            -> roles a module membership can hold
 *   GET    /admin/projects/{project_id}/roles                -> roles a project membership can hold
 *   GET    /admin/modules/{module_id}/members                -> people with access to the module
 *   PUT    /admin/modules/{module_id}/members/{user_id}      { role_id }   add or change
 *   PATCH  /admin/modules/{module_id}/members/{user_id}      { role_id?, status? }
 *   DELETE /admin/modules/{module_id}/members/{user_id}      revoke
 *   GET    /admin/projects/{project_id}/members              -> people on the project
 *   PUT    /admin/projects/{project_id}/members/{user_id}    { role_id }   add or change
 *   PATCH  /admin/projects/{project_id}/members/{user_id}    { role_id?, status? }
 *   DELETE /admin/projects/{project_id}/members/{user_id}    remove
 */
import { ApiError } from '@shared/api/client'
import { fetchEveryPage } from '@shared/api/pagination'
import { authedFetch } from '@shared/auth/authedFetch'
import type { ModuleId } from '@shared/auth/session'
import type { ApiPage } from '../api'

export type AccessRole = {
  id: string
  name: string
  description: string
  permissions: string[]
  /** One of the product's built-in roles (cannot be removed). */
  isDefault: boolean
}

export type AccessStatus = 'active' | 'suspended' | 'revoked'

export type AccessMember = {
  userId: string
  name: string
  email: string
  roleId: string
  roleName: string
  status: AccessStatus
}

type ApiAccessRole = {
  id: string
  name: string
  description?: string | null
  permissions?: string[]
  is_default?: boolean
}

type ApiAccessMember = {
  user_id: string
  name?: string | null
  email: string
  role_id: string | null
  role_name?: string | null
  status: string
}

/** A list endpoint may answer a bare array or the usual page; both are read. */
const rowsOf = <T>(body: T[] | ApiPage<T> | null | undefined): T[] =>
  Array.isArray(body) ? body : (body?.items ?? [])

const toRole = (r: ApiAccessRole): AccessRole => ({
  id: r.id,
  name: r.name,
  description: r.description ?? '',
  permissions: r.permissions ?? [],
  isDefault: r.is_default === true,
})

const STATUSES: readonly AccessStatus[] = ['active', 'suspended', 'revoked']

const toMember = (m: ApiAccessMember): AccessMember => ({
  userId: m.user_id,
  name: m.name || m.email,
  email: m.email,
  roleId: m.role_id ?? '',
  roleName: m.role_name ?? (m.role_id ? '' : 'Unassigned'),
  status: STATUSES.find((s) => s === m.status) ?? 'active',
})

export type AccessScope =
  { kind: 'module'; module: ModuleId } | { kind: 'project'; projectId: string }

const membersPath = (scope: AccessScope): string =>
  scope.kind === 'module'
    ? `/admin/modules/${scope.module}/members`
    : `/admin/projects/${encodeURIComponent(scope.projectId)}/members`

export async function loadAccessRoles(scope: AccessScope): Promise<AccessRole[]> {
  const path =
    scope.kind === 'module'
      ? `/admin/module-roles?module_id=${scope.module}`
      : `/admin/projects/${encodeURIComponent(scope.projectId)}/roles`
  return rowsOf(await authedFetch<ApiAccessRole[] | ApiPage<ApiAccessRole>>(path)).map(toRole)
}

export async function loadAccessMembers(
  scope: AccessScope,
  limit: number,
  offset: number,
): Promise<ApiPage<AccessMember>> {
  const body = await authedFetch<ApiAccessMember[] | ApiPage<ApiAccessMember>>(
    `${membersPath(scope)}?limit=${limit}&offset=${offset}`,
  )
  const items = rowsOf(body).map(toMember)
  return {
    items,
    total: Array.isArray(body) ? items.length : (body?.total ?? items.length),
    limit: Array.isArray(body) ? limit : (body?.limit ?? limit),
    offset: Array.isArray(body) ? offset : (body?.offset ?? offset),
  }
}

/** Give a person access (or change the role they already have). */
export async function setAccessRole(
  scope: AccessScope,
  userId: string,
  roleId: string,
): Promise<void> {
  await authedFetch(`${membersPath(scope)}/${userId}`, { method: 'PUT', body: { role_id: roleId } })
}

export async function setAccessStatus(
  scope: AccessScope,
  userId: string,
  status: AccessStatus,
): Promise<void> {
  await authedFetch(`${membersPath(scope)}/${userId}`, { method: 'PATCH', body: { status } })
}

export async function removeAccess(scope: AccessScope, userId: string): Promise<void> {
  await authedFetch(`${membersPath(scope)}/${userId}`, { method: 'DELETE' })
}

/** True when the server does not have the endpoint yet (so the screen can say so). */
export const isMissingEndpoint = (error: unknown): boolean =>
  error instanceof ApiError && (error.status === 404 || error.status === 405)

export type ModuleRoleInput = { name: string; description: string; permissions: string[] }

/** Make a custom role for a module (HRMS only for now). */
export async function createModuleRole(
  module: ModuleId,
  body: ModuleRoleInput,
): Promise<AccessRole> {
  return toRole(
    await authedFetch<ApiAccessRole>('/admin/module-roles', {
      method: 'POST',
      body: { module_id: module, ...body },
    }),
  )
}

export async function updateModuleRole(
  roleId: string,
  body: Partial<ModuleRoleInput>,
): Promise<AccessRole> {
  return toRole(
    await authedFetch<ApiAccessRole>(`/admin/module-roles/${roleId}`, {
      method: 'PATCH',
      body,
    }),
  )
}

export async function deleteModuleRole(roleId: string): Promise<void> {
  await authedFetch(`/admin/module-roles/${roleId}`, { method: 'DELETE' })
}

/** The HRMS role whose invitation must name the labour contractor the person acts for. */
export const CONTRACTOR_ROLE = 'Contractor'

/** The organization's active labour contractors, for a Contractor-role invitation. */
export async function loadInviteContractors(): Promise<{ id: string; name: string }[]> {
  const page = await fetchEveryPage<ApiPage<{ id: string; name: string }>>(
    '/hrms/labour/contractors?status=active',
  )
  return page.items.map((c) => ({ id: c.id, name: c.name }))
}
