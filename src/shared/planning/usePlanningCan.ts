import { planning } from '../api/planning'
import { hasPermission } from '../auth/useCan'
import { useSession } from '../auth/session'
import { useRc2Query } from './useRc2Query'

/**
 * Whether this user may do `permission` (a registered key such as sales_planning:approve) on the
 * project. The server's getPlanningAccess list is the answer for the project once it has loaded;
 * until then the session's own permissions decide what is offered. The server checks every
 * request again, so this only decides what the screen shows.
 */
export function usePlanningCan(projectId: string): (permission: string) => boolean {
  const user = useSession()
  const access = useRc2Query(
    `access:${projectId}`,
    () => planning.access(projectId),
    Boolean(projectId) && hasPermission(user, 'planning:view'),
  )
  return (permission) =>
    access.status === 'ready'
      ? access.data.permissions.includes(permission)
      : hasPermission(user, permission)
}
/** Existing registered permissions (sales:view, finance:invoice …) stay authoritative. */
export { useCan } from '../auth/useCan'
