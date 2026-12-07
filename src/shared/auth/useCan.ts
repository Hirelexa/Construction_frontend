import { useSession } from './session'

export const ADMIN_PERMISSIONS = [
  'roles:manage',
  'users:manage',
  'users:invite',
  'audit:view',
] as const

export const hasAdminPermission = (permissions: readonly string[] | undefined): boolean =>
  Boolean(permissions?.some((p) => (ADMIN_PERMISSIONS as readonly string[]).includes(p)))

export function hasPermission(
  user: ReturnType<typeof useSession>,
  permission: string,
): boolean {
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
  hasPermission(useSession(), permission)
