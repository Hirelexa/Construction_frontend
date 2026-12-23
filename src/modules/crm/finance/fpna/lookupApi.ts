import { useMemo } from 'react'
import { fpna } from '@shared/api/planning'
import { type PickOption } from '@shared/planning'
import { useRc2Query } from './fpnaQuery'
import { useSession } from '@shared/auth/session'
import { useFpna } from './fpnaState'

export type LookupKind =
  | 'department'
  | 'cost_center'
  | 'category'
  | 'campaign'
  | 'lender'
  | 'bank_account'
  | 'opening_source'
  | 'user'
  | 'project'

/** A search over authorized options of one kind (names, never IDs). */
export const lookupOptions =
  (projectId: string, kind: LookupKind) =>
  async (q: string): Promise<PickOption[]> =>
    (await fpna.lookups(projectId, { kind, ...(q ? { search: q } : {}), limit: 20 })).items
      .filter((o) => o.active)
      .map((o) => ({ id: o.id, label: o.label, hint: o.kind.replaceAll('_', ' ') }))

function useKindOptions(kind: LookupKind) {
  const { projectId } = useFpna()
  return useRc2Query(`fpna-labels:${projectId}:${kind}`, () =>
    fpna.lookups(projectId, { kind, limit: 100 }),
  )
}
export function useLabels() {
  const dep = useKindOptions('department')
  const cc = useKindOptions('cost_center')
  const cat = useKindOptions('category')
  const camp = useKindOptions('campaign')
  return useMemo(() => {
    const m = new Map<string, string>()
    for (const q of [dep, cc, cat, camp])
      if (q.status === 'ready') for (const o of q.data.items) m.set(o.id, o.label)
    return (id: string | null | undefined): string => (id ? (m.get(id) ?? 'Not in your list') : '—')
  }, [dep, cc, cat, camp])
}

/**
 * Names of people (owners, actors, assignees) from the RC4 user lookup. Asked only by screens that
 * show a person; a role the server does not allow to list users sees "A colleague", never an ID.
 */
export function useUserNames() {
  const me = useSession()
  const usr = useKindOptions('user')
  return useMemo(() => {
    const m = new Map<string, string>()
    if (usr.status === 'ready') for (const o of usr.data.items) m.set(o.id, o.label)
    return (id: string | null | undefined): string => {
      if (!id) return 'Unassigned'
      if (id === me?.id) return `${me.name} (you)`
      return m.get(id) ?? 'A colleague'
    }
  }, [usr, me])
}
