import { listLists, listSegments, loadOwners, loadSources, type Named } from '@shared/api/audiences'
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

export type CampaignChoices = {
  owners: readonly Named[]
  lists: readonly Named[]
  segments: readonly Named[]
  /** False until the choices have arrived. */
  ready: boolean
}

const NO_CHOICES: CampaignChoices = { owners: [], lists: [], segments: [], ready: false }

/** People (the same owners the segment builder offers), lists and segments for a campaign. */
export function useCampaignChoices(projectId: string): CampaignChoices {
  const loaded = useAsync(`campaign-choices:${projectId}`, async () => {
    const [owners, lists, segments] = await Promise.all([
      loadOwners(),
      listLists(projectId).catch(() => []),
      listSegments(projectId).catch(() => []),
    ])
    const named = (x: Named) => ({ id: x.id, name: x.name })
    return { owners, lists: lists.map(named), segments: segments.map(named), ready: true }
  })
  return loaded.data ?? NO_CHOICES
}
