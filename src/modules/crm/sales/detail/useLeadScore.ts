import { useAsync } from '@shared/api/useAsync'
import { isServerId, loadLeadScore, type LeadScore } from '../leadsApi'
import { isLive, liveProjectId } from '../liveLeads'
import type { Lead } from '../types'

/** What the score depends on: when any of it changes, the breakdown is asked for again. */
const scoreKey = (lead: Lead) =>
  [
    lead.id,
    lead.score,
    lead.scoreBand,
    lead.status,
    lead.rating,
    lead.qualificationStatus,
    lead.budget,
    lead.purchaseTimeline,
    (lead.propertyTypes ?? []).join('|'),
    lead.siteVisitCompletedCount,
    lead.emailReplied,
    lead.activityAt,
  ].join(':')

export type ScoreState = { data: LeadScore | null; loading: boolean; error: unknown }

/**
 * The lead's score and its breakdown from the server, while `enabled`. Leads the server does not
 * hold (the demo data) have none.
 */
export function useLeadScore(lead: Lead, enabled = true): ScoreState {
  const projectId = isLive() && isServerId(lead.id) ? liveProjectId() : null
  const wanted = enabled && projectId !== null
  const loaded = useAsync(`lead-score:${projectId}:${wanted}:${scoreKey(lead)}`, () =>
    wanted && projectId ? loadLeadScore(projectId, lead.id) : Promise.resolve(null),
  )
  return { data: loaded.data ?? null, loading: wanted && loaded.loading, error: loaded.error }
}
