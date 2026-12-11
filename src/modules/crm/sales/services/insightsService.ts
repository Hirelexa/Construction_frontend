import { isServerId, loadLeadInsightsApi } from '../leadsApi'
import { isLive, liveProjectId } from '../liveLeads'
import type { Lead } from '../types'

export type Insights = {
  professional: string[]
  salary: string | null
  keywords: { word: string; count: number }[]
  activityCounts: Record<string, number>
  botSummary: string | null
}

/** Fetches database-derived intelligence for a lead from the backend API. */
export async function fetchInsights(lead: Lead): Promise<Insights> {
  const projectId = isLive() && isServerId(lead.id) ? liveProjectId() : null
  if (projectId) {
    const data = await loadLeadInsightsApi(projectId, lead.id)
    return {
      professional: data.professional,
      salary: data.salary,
      keywords: data.keywords,
      activityCounts: data.activity_counts,
      botSummary: data.bot_summary,
    }
  }
  return {
    professional: [lead.designation, lead.company].filter((v): v is string => Boolean(v)),
    salary: lead.annualIncome || null,
    keywords: [],
    activityCounts: {},
    botSummary: null,
  }
}
