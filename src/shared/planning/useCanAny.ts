import { useSession } from '../auth/session'
import { hasPermission } from '../auth/useCan'

/** Whether the person holds at least one of the registered permissions (the server checks again). */
export function useCanAny(permissions: readonly string[]): boolean {
  const user = useSession()
  return permissions.some((p) => hasPermission(user, p))
}
