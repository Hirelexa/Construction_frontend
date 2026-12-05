import { useSession } from './session'

export const ADMIN_PERMISSIONS = [
  'roles:manage',
  'users:manage',
  'users:invite',
  'audit:view',
] as const

export const hasAdminPermission = (permissions: readonly string[] | undefined): boolean =>
  Boolean(permissions?.some((p) => (ADMIN_PERMISSIONS as readonly string[]).includes(p)))

/**
 * Whether the signed-in role holds a permission (`module:action`, for example `inventory:hold`).
 * This only decides what the screen offers: the server checks every request again.
 */
export const useCan = (permission: string): boolean =>
  useSession()?.permissions.includes(permission) ?? false
