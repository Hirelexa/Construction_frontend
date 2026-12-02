import type { MemberRow } from '@shared/api/audiences'

export type MemberSort = 'newest' | 'name' | 'budget'

export function sortMembers(rows: readonly MemberRow[], sort: MemberSort): MemberRow[] {
  if (sort === 'name') return [...rows].sort((a, b) => a.name.localeCompare(b.name))
  if (sort === 'budget') return [...rows].sort((a, b) => (b.budget ?? 0) - (a.budget ?? 0))
  return [...rows]
}
