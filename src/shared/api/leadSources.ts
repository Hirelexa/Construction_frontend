/**
 * The organization's lead sources and their sub-sources, as the server keeps them (`/lead-sources`).
 * They belong to the organization, so a source means the same thing in every project. A source with
 * leads is never deleted, only switched off.
 */
import { authedFetch } from '../auth/authedFetch'

export type SourceKind = 'digital' | 'offline' | 'built_in'

export type SubSource = { id: string; name: string; isActive: boolean }

export type LeadSource = {
  id: string
  name: string
  kind: SourceKind
  isActive: boolean
  subSources: SubSource[]
}

type ApiSource = {
  id: string
  name: string
  kind: SourceKind
  is_active: boolean
  sub_sources: { id: string; name: string; is_active: boolean }[]
}

const toSource = (s: ApiSource): LeadSource => ({
  id: s.id,
  name: s.name,
  kind: s.kind,
  isActive: s.is_active,
  subSources: (s.sub_sources ?? []).map((x) => ({ id: x.id, name: x.name, isActive: x.is_active })),
})

/** Every source, switched off ones included, in the order the server keeps them. */
export async function listLeadSources(): Promise<LeadSource[]> {
  const page = await authedFetch<{ items: ApiSource[] }>('/lead-sources')
  return page.items.map(toSource)
}

/** Add a source. Last in the order until moved; the order is only a tie-break inside a group. */
export async function createLeadSource(input: {
  name: string
  kind: Exclude<SourceKind, 'built_in'>
}): Promise<{ id: string }> {
  return authedFetch<{ id: string }>('/lead-sources', {
    method: 'POST',
    body: { name: input.name, kind: input.kind, sort_order: 100 },
  })
}

export async function updateLeadSource(
  id: string,
  patch: { name?: string; kind?: Exclude<SourceKind, 'built_in'>; isActive?: boolean },
): Promise<void> {
  const body: Record<string, unknown> = {}
  if (patch.name !== undefined) body.name = patch.name
  if (patch.kind !== undefined) body.kind = patch.kind
  if (patch.isActive !== undefined) body.is_active = patch.isActive
  await authedFetch(`/lead-sources/${id}`, { method: 'PATCH', body })
}

export async function createSubSource(sourceId: string, name: string): Promise<void> {
  await authedFetch(`/lead-sources/${sourceId}/sub-sources`, { method: 'POST', body: { name } })
}

export async function updateSubSource(
  sourceId: string,
  subId: string,
  patch: { name?: string; isActive?: boolean },
): Promise<void> {
  const body: Record<string, unknown> = {}
  if (patch.name !== undefined) body.name = patch.name
  if (patch.isActive !== undefined) body.is_active = patch.isActive
  await authedFetch(`/lead-sources/${sourceId}/sub-sources/${subId}`, { method: 'PATCH', body })
}

/** Whether two source names are the same one: the server compares them without regard to case. */
export const sameName = (a: string, b: string): boolean =>
  a.trim().toLowerCase() === b.trim().toLowerCase()
