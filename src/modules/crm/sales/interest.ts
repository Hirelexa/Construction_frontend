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

type Source = Pick<Opportunity, 'rating' | 'stage' | 'status' | 'activityAt'> & {
  siteVisitCompletedCount: number
  callsCount?: number
  notesCount?: number
  tasksCount?: number
  latestCall?: string
}

/**
 * Cold, Warm or Hot from all engagement signals (calls, notes, tasks, site visits, stage):
 * - Lost -> Cold; Booked or Negotiation / Booking stage -> Hot.
 * - Score = completed site visits (1 -> 40, 2+ -> 70) + calls (15 each, max 30) + notes/tasks (10 each, max 20).
 * - Hot >= 70, Warm >= 40, Cold < 40 (new unengaged leads start Cold).
 * A Cold, Warm or Hot rating set by the owner on the opportunity wins over all of this.
 */
export function opportunityInterest(o: Source): Interest {
  if (o.rating === 'Cold' || o.rating === 'Warm' || o.rating === 'Hot') return o.rating
  if (o.status === 'Lost') return 'Cold'
  if (o.status === 'Booked') return 'Hot'
  if (o.stage === 'Negotiation' || o.stage === 'Booking') return 'Hot'

  const visits = o.siteVisitCompletedCount
  const visitPts = visits <= 0 ? 0 : visits === 1 ? 40 : 70
  const calls = o.callsCount ?? (o.latestCall ? 1 : 0)
  const callPts = Math.min(30, calls * 15)
  const otherPts = Math.min(20, ((o.notesCount ?? 0) + (o.tasksCount ?? 0)) * 10)
  const score = visitPts + callPts + otherPts

  if (score >= 70) return 'Hot'
  if (score >= 40) return 'Warm'
  return 'Cold'
}

/** True when the owner set the rating, false when the interest is worked out. */
export const interestIsSet = (o: Pick<Opportunity, 'rating'>): boolean =>
  o.rating === 'Cold' || o.rating === 'Warm' || o.rating === 'Hot'
