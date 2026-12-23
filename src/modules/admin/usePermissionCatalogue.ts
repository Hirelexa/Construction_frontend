import { planningLookups, type rc3 } from '@shared/api/planning'
import { useAsync } from '@shared/api/useAsync'
import { useProjects } from '@shared/project/project'
import { isBackendId } from '@shared/planning'

/**
 * The server's own list of planning permission keys (descriptions, which are sensitive, which this
 * person holds), used to annotate the role screens and to spot keys this screen does not offer.
 * The server serves it per project; the roles screen is organization-wide, so the first project the
 * person can see (from the app's own project list, no extra request) is asked. Null when there is
 * none or the server refuses.
 */
export function usePermissionCatalogue(): Map<string, rc3.PermissionInfo> | null {
  const first = useProjects().find((p) => isBackendId(p.id))?.id ?? ''
  const q = useAsync(
    `perm-catalogue:${first}`,
    () => planningLookups.permissionCatalogue(first).catch(() => null),
    { enabled: Boolean(first) },
  )
  return q.data ? new Map(q.data.permissions.map((p) => [p.key, p])) : null
}
