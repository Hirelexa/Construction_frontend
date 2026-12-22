import { authedFetch } from '@shared/auth/authedFetch'
import { planningLookups, type rc3 } from '@shared/api/planning'
import { useAsync } from '@shared/api/useAsync'

/**
 * The server's own list of planning permission keys (descriptions, which are sensitive, which this
 * person holds), used to annotate the role screens and to spot keys this screen does not offer.
 * The server serves it per project; the roles screen is organization-wide, so the first project the
 * person can see is asked. Null when there is none or the server refuses.
 */
export function usePermissionCatalogue(): Map<string, rc3.PermissionInfo> | null {
  const q = useAsync('perm-catalogue', async () => {
    const page = await authedFetch<{ items: { id: string }[] }>('/projects?limit=1&offset=0')
    const id = page.items[0]?.id
    return id ? planningLookups.permissionCatalogue(id).catch(() => null) : null
  })
  return q.data ? new Map(q.data.permissions.map((p) => [p.key, p])) : null
}
