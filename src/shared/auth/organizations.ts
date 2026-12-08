import { createStore } from '../data/createStore'
import { forgetProjectChoice } from '../project/project'
import { authedFetch } from './authedFetch'
import { startSession, toSessionUser, type ApiSession } from './session'

/** One organization this person belongs to, from `GET /auth/organizations`. */
export type MyOrganization = {
  id: string
  name: string
  slug: string
  logoVersion: number | null
}

type ApiOrganization = { id: string; name: string; slug: string; logo_version?: number | null }

export const myOrganizations = createStore<readonly MyOrganization[]>([])

export async function loadOrganizations(): Promise<void> {
  const rows = await authedFetch<ApiOrganization[]>('/auth/organizations')
  myOrganizations.set(
    rows.map((o) => ({
      id: o.id,
      name: o.name,
      slug: o.slug,
      logoVersion: o.logo_version ?? null,
    })),
  )
}

/**
 * Switch the signed-in session to another organization of the same account. The server answers
 * with a new session (new access token, and the refresh cookie moves to that organization), and
 * the remembered project is dropped because it belongs to the old one. The caller reloads the
 * app afterwards so no screen keeps the previous organization's data.
 */
export async function switchOrganization(organizationId: string): Promise<void> {
  const next = await authedFetch<ApiSession>(
    `/auth/switch-organization?organization_id=${encodeURIComponent(organizationId)}`,
    { method: 'POST' },
  )
  forgetProjectChoice()
  startSession(toSessionUser(next.user), next.access_token, next.expires_in)
}

/** Opens `path` with a fresh page load, so every store starts empty for the new organization. */
export function reloadApp(path = '/overview'): void {
  window.location.assign(path)
}
