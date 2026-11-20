import type { Lead } from '../types'

export type Insights = { social: string[]; professional: string[]; salary: string }

/** Mock enrichment; replace with the real "fetch insights" API call. */
export async function fetchInsights(lead: Lead): Promise<Insights> {
  const handle = `${lead.firstName}${lead.lastName}`.toLowerCase().replace(/\s+/g, '')
  return {
    social: [`linkedin.com/in/${handle}`, `instagram.com/${handle}`],
    professional: [
      lead.designation || 'Designation not found',
      lead.company || 'Company not found',
    ],
    salary: lead.annualIncome || 'Estimated ₹ 12 - 18 L per annum',
  }
}
