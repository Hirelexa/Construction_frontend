import { useSession, type SessionUser } from './session'

export const ADMIN_PERMISSIONS = [
  'roles:manage',
  'users:manage',
  'users:invite',
  'audit:view',
] as const

export const hasAdminPermission = (permissions: readonly string[] | undefined): boolean =>
  Boolean(permissions?.some((p) => (ADMIN_PERMISSIONS as readonly string[]).includes(p)))

/** Org admins (the checkbox on the user) and anyone holding an admin permission. */
export const canAdminister = (user: SessionUser | null | undefined): boolean =>
  Boolean(user?.isOrgAdmin) || hasAdminPermission(user?.permissions)

/** Whether the signed-in person is an org admin: manages users, the audit log and branding. */
export const useIsOrgAdmin = (): boolean => useSession()?.isOrgAdmin ?? false

/**
 * Whether `user` holds `permission`. Uses the per-module permissions when a server sends them;
 * otherwise the session's permission list, which already reflects each module role.
 */
export function hasPermission(user: ReturnType<typeof useSession>, permission: string): boolean {
  if (!user) return false
  if ((ADMIN_PERMISSIONS as readonly string[]).includes(permission)) {
    return user.permissions.includes(permission)
  }
  if (!user.modulePermissions) return user.permissions.includes(permission)
  const module = permission.startsWith('hrms:') ? 'hrms' : 'crm'
  return user.modulePermissions[module]?.includes(permission) ?? false
}

/**
 * Whether the current organization or module role holds a permission. This only decides what the
 * screen offers: the server checks every request again.
 */
export const useCan = (permission: string): boolean =>
  useSession()?.permissions.includes(permission) ?? false

/** Whether the signed-in role holds at least one of the permissions. */
export const useCanAny = (...permissions: readonly string[]): boolean => {
  const held = useSession()?.permissions
  return permissions.some((p) => held?.includes(p) ?? false)
}
