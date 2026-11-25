import { listLists, loadOwners, loadSources } from '@shared/api/audiences'
import { useAsync } from '@shared/api/useAsync'
import type { Lookups } from './rules'

const NONE: Lookups = { sources: [], owners: [], lists: [] }

/** Sources, people and lists: the choices of the segment builder and the names in its chips. */
export function useLookups(projectId: string): Lookups {
  const loaded = useAsync(`lookups:${projectId}`, async () => {
    const [sources, owners, lists] = await Promise.all([
      loadSources().catch(() => []),
      loadOwners(),
      listLists(projectId).catch(() => []),
    ])
    return { sources, owners, lists: lists.map((l) => ({ id: l.id, name: l.name })) }
  })
  return loaded.data ?? NONE
}
