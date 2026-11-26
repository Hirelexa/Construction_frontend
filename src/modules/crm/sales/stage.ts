import type { BadgeTone } from '@shared/components'
import type { Lead } from './types'

/** The stages a lead moves through on the way to a flat booking, in order. */
export const PIPELINE = [
  'New',
  'Contacted',
  'Interested',
  'Site Visit',
  'Negotiation',
  'Booked',
] as const

/** Lost and Junk end the journey early. */
export const LEAD_STAGES = [...PIPELINE, 'Lost', 'Junk'] as const

export type LeadStage = (typeof LEAD_STAGES)[number]

export const STAGE_TONE: Record<LeadStage, BadgeTone> = {
  New: 'neutral',
  Contacted: 'info',
  Interested: 'info',
  'Site Visit': 'warning',
  Negotiation: 'warning',
  Booked: 'success',
  Lost: 'danger',
  Junk: 'danger',
}

/**
 * How far the lead has got. It follows the status, the completed site visits and the rating, so it
 * moves on by itself: a call changes the status, a visit raises the count, converting sets
 * "Converted to Opportunity" and a booking sets the rating to Booked. Same rule as the server's.
 */
export function leadStage(
  l: Pick<Lead, 'status' | 'siteVisitCompletedCount' | 'rating'>,
): LeadStage {
  if (l.rating === 'Booked') return 'Booked'
  if (l.status === 'Lost') return 'Lost'
  if (l.status === 'Junk/Invalid') return 'Junk'
  if (l.status === 'Converted to Opportunity') return 'Negotiation'
  if (l.siteVisitCompletedCount > 0) return 'Site Visit'
  if (l.status === 'Interested' || l.status === 'Requested Callback') return 'Interested'
  if (l.status === 'Active') return 'Contacted'
  return 'New'
}
