import type { Named, SegmentBlock, SegmentConditions, SegmentRules } from '@shared/api/audiences'
import { inrShort } from '@shared/utils/format'
import { timelineLabel } from '@shared/utils/leadPreferences'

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

/** Each condition of one set as a short phrase, in the order the builder shows them. */
export function describeConditions(rules: SegmentConditions, lookups: Lookups): string[] {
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
  const hasMin = rules.score_min !== undefined
  const hasMax = rules.score_max !== undefined
  if (hasMin && hasMax) out.push(`Score ${rules.score_min} to ${rules.score_max}`)
  else if (hasMin) out.push(`Score at least ${rules.score_min}`)
  else if (hasMax) out.push(`Score at most ${rules.score_max}`)
  if (rules.property_types?.length) out.push(`Property type: ${rules.property_types.join(', ')}`)
  if (rules.purchase_timeline?.length)
    out.push(`Timeline: ${rules.purchase_timeline.map((t) => timelineLabel(t) || t).join(', ')}`)
  if (rules.cities?.length) out.push(`City: ${rules.cities.join(', ')}`)
  if (rules.nri === 'yes') out.push('NRI')
  if (rules.nri === 'no') out.push('Not NRI')
  if (rules.campaign) out.push(`Campaign contains "${rules.campaign}"`)
  if (rules.created_within_days) out.push(`Added in the last ${days(rules.created_within_days)}`)
  if (rules.inactive_for_days) out.push(`No activity for ${days(rules.inactive_for_days)}`)
  if (rules.site_visit === 'done') out.push('Site visit done')
  if (rules.site_visit === 'none') out.push('No site visit yet')
  if (rules.follow_up_due) out.push('Follow-up due')
  if (rules.list_id) out.push(`In list: ${names([rules.list_id], lookups.lists, 'list', 'lists')}`)
  return out
}

/** A group or the leave-out block in a few words: "all of A · B", "any of A · B", or just "A". */
function describeBlock(block: SegmentBlock, lookups: Lookups): string {
  const parts = describeConditions(block, lookups)
  if (parts.length === 1) return parts[0]!
  return `${block.match === 'any' ? 'any' : 'all'} of ${parts.join(' · ')}`
}

/**
 * A segment's rules as short lines, for its card and its page. With "all", each condition is its
 * own line and each group one more ("Group: any of NRI · City: Pune"). With "any", the conditions
 * and groups share one line ("Any of: Rating: Hot · Budget at least ₹1.00 Cr"). The leads left out
 * come last ("Leaving out: Status: Lost").
 */
export function describeRules(rules: SegmentRules, lookups: Lookups): string[] {
  const top = describeConditions(rules, lookups)
  const groups = (rules.groups ?? []).map((g) => describeBlock(g, lookups))
  let out: string[]
  if (rules.match === 'any' && top.length + groups.length > 1)
    out = [`Any of: ${[...top, ...groups.map((g) => `(${g})`)].join(' · ')}`]
  else out = [...top, ...groups.map((g) => `Group: ${g}`)]
  if (rules.exclude) out.push(`Leaving out: ${describeBlock(rules.exclude, lookups)}`)
  return out
}

/** The lowest budget is above the highest: the server refuses such a set. */
export const budgetsCrossed = (c: SegmentConditions): boolean =>
  !!c.budget_min && !!c.budget_max && c.budget_min > c.budget_max

/** The lowest score is above the highest: the server refuses such a set. */
export const scoresCrossed = (c: SegmentConditions): boolean =>
  c.score_min !== undefined && c.score_max !== undefined && c.score_min > c.score_max

/** How the conditions combine, for the heading over them. */
export const matchText = (rules: SegmentRules): string =>
  rules.match === 'any' ? 'any can match' : 'all must match'

const days = (n: number) => (n === 1 ? '1 day' : `${n} days`)

export const count = (n: number) => n.toLocaleString('en-IN')
