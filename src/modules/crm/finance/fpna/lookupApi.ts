import { useEffect, useMemo, useRef, useState } from 'react'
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

const known = new Map<string, string>()
/**
 * Names of people (owners, actors, assignees), asked of the people lookup for exactly the ids a
 * screen shows (RC4.1.1). It needs only the FP&A access grant and returns names for people a record
 * of this project names, so a read-only role sees names without being given a user directory. Until a
 * name arrives, or if the lookup is not available, a person is "A colleague", never an identifier.
 */
export function useUserNames() {
  const { projectId } = useFpna()
  const me = useSession()
  const [, bump] = useState(0)
  const wanted = useRef(new Set<string>())
  const asked = useRef(new Set<string>())
  const k = (id: string) => `${me?.id}:${projectId}:${id}`
  useEffect(() => {
    const need = [...wanted.current].filter((id) => !known.has(k(id)) && !asked.current.has(id))
    for (const id of need) asked.current.add(id)
    for (let i = 0; i < need.length; i += 100)
      fpna.setup
        .people(projectId, need.slice(i, i + 100))
        .then((r) => {
          for (const p of r.items) known.set(k(p.id), p.name)
          bump((n) => n + 1)
        })
        .catch(() => undefined)
  })
  return (id: string | null | undefined): string => {
    if (!id) return 'Unassigned'
    if (id === me?.id) return `${me.name} (you)`
    wanted.current.add(id)
    return known.get(k(id)) ?? 'A colleague'
  }
}
