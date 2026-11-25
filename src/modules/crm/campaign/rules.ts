import type { Named, SegmentRules } from '@shared/api/audiences'
import { inrShort } from '@shared/utils/format'

export type Lookups = {
  sources: readonly Named[]
  owners: readonly Named[]
  lists: readonly Named[]
}

const names = (ids: readonly string[], known: readonly Named[], one: string, many: string) => {
  const found = ids.map((id) => known.find((k) => k.id === id)?.name)
  if (found.every((n) => n !== undefined)) return found.join(', ')
  return ids.length === 1 ? `1 ${one}` : `${ids.length} ${many}`
}

/** Each condition of a segment as a short sentence, in the order the builder shows them. */
export function describeRules(rules: SegmentRules, lookups: Lookups): string[] {
  const out: string[] = []
  if (rules.source_id?.length)
    out.push(`Source: ${names(rules.source_id, lookups.sources, 'source', 'sources')}`)
  if (rules.status?.length) out.push(`Status: ${rules.status.join(', ')}`)
  if (rules.qualification?.length) out.push(rules.qualification.join(', '))
  if (rules.rating?.length) out.push(`Rating: ${rules.rating.join(', ')}`)
  if (rules.unassigned) out.push('No owner')
  else if (rules.owner_id?.length)
    out.push(`Owner: ${names(rules.owner_id, lookups.owners, 'owner', 'owners')}`)
  if (rules.labels?.length) out.push(`Label: ${rules.labels.join(', ')}`)
  if (rules.budget_min && rules.budget_max)
    out.push(`Budget ${inrShort(rules.budget_min)} to ${inrShort(rules.budget_max)}`)
  else if (rules.budget_min) out.push(`Budget at least ${inrShort(rules.budget_min)}`)
  else if (rules.budget_max) out.push(`Budget at most ${inrShort(rules.budget_max)}`)
  if (rules.campaign) out.push(`Campaign contains "${rules.campaign}"`)
  if (rules.created_within_days) out.push(`Added in the last ${days(rules.created_within_days)}`)
  if (rules.inactive_for_days) out.push(`No activity for ${days(rules.inactive_for_days)}`)
  if (rules.site_visit === 'done') out.push('Site visit done')
  if (rules.site_visit === 'none') out.push('No site visit yet')
  if (rules.follow_up_due) out.push('Follow-up due')
  if (rules.list_id) out.push(`In list: ${names([rules.list_id], lookups.lists, 'list', 'lists')}`)
  return out
}

const days = (n: number) => (n === 1 ? '1 day' : `${n} days`)

export const count = (n: number) => n.toLocaleString('en-IN')
