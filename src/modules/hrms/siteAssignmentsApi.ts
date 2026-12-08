import { authedFetch } from '@shared/auth/authedFetch'

/** Where a Site Manager works: a whole project, or one site of it. */
export type SiteAssignment = {
  id: string
  accountId: string
  person: string
  email: string
  projectId: string
  project: string
  siteId: string | null
  site: string | null
}

export type AssignmentOptions = {
  people: { accountId: string; name: string; email: string }[]
  projects: { id: string; name: string }[]
  sites: { id: string; projectId: string; name: string }[]
}

type ApiAssignment = {
  id: string
  account_id: string
  person_name: string
  person_email: string
  project_id: string
  project_name: string
  work_site_id: string | null
  work_site_name: string | null
}

type ApiOptions = {
  people: { account_id: string; name: string; email: string }[]
  projects: { id: string; name: string }[]
  sites: { id: string; project_id: string; name: string }[]
}

const BASE = '/hrms/site'

export async function loadAssignments(): Promise<SiteAssignment[]> {
  const rows = await authedFetch<ApiAssignment[]>(`${BASE}/assignments`)
  return rows.map((r) => ({
    id: r.id,
    accountId: r.account_id,
    person: r.person_name,
    email: r.person_email,
    projectId: r.project_id,
    project: r.project_name,
    siteId: r.work_site_id,
    site: r.work_site_name,
  }))
}

export async function loadAssignmentOptions(): Promise<AssignmentOptions> {
  const o = await authedFetch<ApiOptions>(`${BASE}/assignment-options`)
  return {
    people: o.people.map((p) => ({ accountId: p.account_id, name: p.name, email: p.email })),
    projects: o.projects,
    sites: o.sites.map((s) => ({ id: s.id, projectId: s.project_id, name: s.name })),
  }
}

export async function addAssignment(input: {
  accountId: string
  projectId: string
  siteId: string | null
}): Promise<void> {
  await authedFetch(`${BASE}/assignments`, {
    method: 'POST',
    body: {
      account_id: input.accountId,
      project_id: input.projectId,
      work_site_id: input.siteId,
    },
  })
}

export async function endAssignment(id: string): Promise<void> {
  await authedFetch(`${BASE}/assignments/${id}/revoke`, { method: 'POST', body: {} })
}
