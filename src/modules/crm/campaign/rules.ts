import {
  CALL_DISPOSITIONS,
  CALL_OUTCOMES,
  LABEL_VALUES,
  MESSAGE_CHANNELS,
  MESSAGE_STATUSES,
  SOURCE_KINDS,
  type Named,
  type SegmentBlock,
  type SegmentConditions,
  type SegmentRules,
} from '@shared/api/audiences'
import { inrShort } from '@shared/utils/format'
import { timelineLabel } from '@shared/utils/leadPreferences'

export type Lookups = {
  sources: readonly Named[]
  owners: readonly Named[]
  lists: readonly Named[]
  /** Labels in use on the project's leads, most used first. Absent: not loaded here. */
  labels?: readonly string[]
  /** The project's opportunity stages. Absent: the stage condition is not offered. */
  stages?: readonly string[]
  /** The project's campaigns. Absent: "member of campaign" is not offered. */
  campaigns?: readonly Named[]
}

const nameOf = (choices: readonly { id: string; name: string }[], id: string) =>
  choices.find((c) => c.id === id)?.name ?? id
const namesOf = (choices: readonly { id: string; name: string }[], ids: readonly string[]) =>
  ids.map((id) => nameOf(choices, id)).join(', ')

const SITE_VISIT_TEXT: Record<string, string> = {
  done: 'Site visit done',
  none: 'No site visit yet',
  scheduled: 'Site visit scheduled',
  missed: 'Missed the latest site visit',
  cancelled: 'Latest site visit cancelled',
}

/** How a yes/no condition reads: [when yes, when no]. */
const YES_NO_TEXT = {
  budget_known: ['Budget recorded', 'No budget recorded'],
  property_type_known: ['Property type recorded', 'No property type recorded'],
  booking: ['Has a booking', 'No booking'],
  email_replied: ['Replied to an email', 'Has not replied to an email'],
} as const

const ratingText = (r: string) => (r === 'Unknown' ? 'Not rated' : r)
const timelineText = (t: string) => (t === 'unknown' ? 'Not recorded' : timelineLabel(t) || t)

const names = (ids: readonly string[], known: readonly Named[], one: string, many: string) => {
  const found = ids.map((id) => known.find((k) => k.id === id)?.name)
  if (found.every((n) => n !== undefined)) return found.join(', ')
  return ids.length === 1 ? `1 ${one}` : `${ids.length} ${many}`
}

/** Each condition of one set as a short phrase, in the order the builder shows them. */
export function describeConditions(rules: SegmentConditions, lookups: Lookups): string[] {
  const out: string[] = []
  if (rules.source_kind?.length)
    out.push(`Channel type: ${namesOf(SOURCE_KINDS, rules.source_kind)}`)
  if (rules.source_id?.length)
    out.push(`Source: ${names(rules.source_id, lookups.sources, 'source', 'sources')}`)
  if (rules.status?.length) out.push(`Status: ${rules.status.join(', ')}`)
  if (rules.qualification?.length) out.push(rules.qualification.join(', '))
  if (rules.rating?.length) out.push(`Rating: ${rules.rating.map(ratingText).join(', ')}`)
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
    out.push(`Timeline: ${rules.purchase_timeline.map(timelineText).join(', ')}`)
  if (rules.cities?.length) out.push(`City: ${rules.cities.join(', ')}`)
  if (rules.nri === 'yes') out.push('NRI')
  if (rules.nri === 'no') out.push('Not NRI')
  if (rules.campaign) out.push(`Campaign contains "${rules.campaign}"`)
  if (rules.created_within_days) out.push(`Added in the last ${days(rules.created_within_days)}`)
  if (rules.inactive_for_days) out.push(`No activity for ${days(rules.inactive_for_days)}`)
  if (rules.site_visit) out.push(SITE_VISIT_TEXT[rules.site_visit] ?? rules.site_visit)
  if (rules.follow_up_due) out.push('Follow-up due')
  if (rules.in_lists?.length)
    out.push(`In lists: ${names(rules.in_lists, lookups.lists, 'list', 'lists')}`)
  else if (rules.list_id)
    out.push(`In list: ${names([rules.list_id], lookups.lists, 'list', 'lists')}`)
  for (const key of ['budget_known', 'property_type_known', 'booking', 'email_replied'] as const) {
    const answer = rules[key]
    if (answer) out.push(YES_NO_TEXT[key][answer === 'yes' ? 0 : 1])
  }
  if (rules.opportunity_stage?.length) out.push(`Stage: ${rules.opportunity_stage.join(', ')}`)
  if (rules.ai_call_outcome?.length)
    out.push(`AI call: ${namesOf(CALL_OUTCOMES, rules.ai_call_outcome)}`)
  if (rules.ai_call_disposition?.length)
    out.push(`AI call result: ${namesOf(CALL_DISPOSITIONS, rules.ai_call_disposition)}`)
  if (rules.in_campaigns?.length)
    out.push(
      `In campaign: ${names(rules.in_campaigns, lookups.campaigns ?? [], 'campaign', 'campaigns')}`,
    )
  if (rules.message_status?.length) {
    const channel = rules.message_channel
      ? `${nameOf(MESSAGE_CHANNELS, rules.message_channel)} message`
      : 'Message'
    out.push(`${channel}: ${namesOf(MESSAGE_STATUSES, rules.message_status)}`)
  }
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

/**
 * The labels to offer: the fixed ones, then those in use on the project's leads, then any already
 * chosen (a typed one, or one no lead carries any more). Each once.
 */
export const labelChoices = (inUse: readonly string[], chosen: readonly string[]): string[] => [
  ...new Set([...LABEL_VALUES, ...inUse, ...chosen]),
]

/** The live count: "271 leads · 4.5% of leads", or just the count when the total is not known. */
export function matchingText(matching: number, ofTotal: number): string {
  const leads = `${count(matching)} ${matching === 1 ? 'lead' : 'leads'}`
  if (ofTotal <= 0) return leads
  const share = (matching / ofTotal) * 100
  const pct = share.toLocaleString('en-IN', { maximumFractionDigits: share < 10 ? 1 : 0 })
  return `${leads} · ${pct}% of leads`
}

/** The campaigns to offer, with a chosen one no longer listed kept so it can be unticked. */
export const campaignOptions = (
  campaigns: readonly Named[],
  chosen: readonly string[],
): Named[] => [
  ...campaigns,
  ...chosen
    .filter((id) => !campaigns.some((c) => c.id === id))
    .map((id) => ({ id, name: 'Unknown campaign' })),
]

/** Whether a condition anywhere in the rules is "member of campaign". */
export const usesCampaigns = (segment: { rules: SegmentRules }): boolean =>
  [segment.rules, ...(segment.rules.groups ?? []), segment.rules.exclude].some(
    (b) => !!b?.in_campaigns?.length,
  )

/** The name a duplicated segment starts with, kept to the 80 characters a name may have. */
export const copyName = (name: string): string => `Copy of ${name}`.slice(0, 80)

const days = (n: number) => (n === 1 ? '1 day' : `${n} days`)

export const count = (n: number) => n.toLocaleString('en-IN')
