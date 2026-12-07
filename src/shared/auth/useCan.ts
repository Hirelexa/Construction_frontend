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
 * Whether the signed-in role holds a permission (`module:action`, for example `inventory:hold`).
 * This only decides what the screen offers: the server checks every request again.
 */
export const useCan = (permission: string): boolean =>
  useSession()?.permissions.includes(permission) ?? false

/** Whether the signed-in role holds at least one of the permissions. */
export const useCanAny = (...permissions: readonly string[]): boolean => {
  const held = useSession()?.permissions
  return permissions.some((p) => held?.includes(p) ?? false)
}
