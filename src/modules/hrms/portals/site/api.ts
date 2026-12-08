import { authedFetch } from '@shared/auth/authedFetch'

export type SiteScopeAssignment = {
  project_id: string
  project_code: string
  project_name: string
  site_id: string | null
  site_name: string | null
  role: 'site_manager' | 'site_supervisor'
  valid_from: string
  valid_to: string | null
}

export type SiteScope = {
  as_of: string
  assignments: SiteScopeAssignment[]
}

export const loadSiteScope = () => authedFetch<SiteScope>('/hrms/site/me/scope')
