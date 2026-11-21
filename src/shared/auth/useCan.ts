import { useSession } from './session'

/**
 * Whether the signed-in role holds a permission (`module:action`, for example `inventory:hold`).
 * This only decides what the screen offers: the server checks every request again.
 */
export const useCan = (permission: string): boolean =>
  useSession()?.permissions.includes(permission) ?? false
