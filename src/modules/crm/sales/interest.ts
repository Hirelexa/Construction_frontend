import type { BadgeTone } from '@shared/components'
import type { Opportunity } from './types'

/** How keen the buyer is, hottest first. */
export const INTERESTS = ['Hot', 'Warm', 'Cold'] as const
export type Interest = (typeof INTERESTS)[number]

export const INTEREST_TONE: Record<Interest, BadgeTone> = {
  Hot: 'danger',
  Warm: 'warning',
  Cold: 'info',
}

const DAY = 86_400_000
/** Contact within this many days counts as recent. */
const RECENT_DAYS = 14
const FRESH_DAYS = 7

type Source = Pick<Opportunity, 'rating' | 'stage' | 'status' | 'activityAt'> & {
  siteVisitCompletedCount: number
}

/**
 * Cold, Warm or Hot from what the buyer has done, so it follows them without anyone updating it:
 * - Hot: a won deal, or one in negotiation or booking, or a site visit made lately.
 * - Warm: a site visit made earlier, a follow-up under way, or the lead was in touch this week.
 * - Cold: everything else, and every lost deal.
 * A Cold, Warm or Hot rating set by the owner on the opportunity wins over all of this.
 */
export function opportunityInterest(o: Source, now: number = Date.now()): Interest {
  if (o.rating === 'Cold' || o.rating === 'Warm' || o.rating === 'Hot') return o.rating
  if (o.status === 'Lost') return 'Cold'
  if (o.status === 'Won') return 'Hot'
  const idle = (now - new Date(o.activityAt).getTime()) / DAY
  const recent = idle <= RECENT_DAYS
  if (o.stage === 'Negotiation' || o.stage === 'Booking') return 'Hot'
  if (o.siteVisitCompletedCount > 0) return recent ? 'Hot' : 'Warm'
  if (o.stage === 'Site Visit' || o.stage === 'Follow Up') return recent ? 'Warm' : 'Cold'
  return idle <= FRESH_DAYS ? 'Warm' : 'Cold'
}

/** True when the owner set the rating, false when the interest is worked out. */
export const interestIsSet = (o: Pick<Opportunity, 'rating'>): boolean =>
  o.rating === 'Cold' || o.rating === 'Warm' || o.rating === 'Hot'
