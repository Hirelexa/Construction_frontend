/**
 * Backend projects, as the feature pages need them. The project switcher still lists the local
 * projects (`@shared/project/project`), so a page finds its backend project by name.
 */
import { authedFetch } from '../auth/authedFetch'
import { getSessionUser, subscribeSession } from '../auth/session'

type Page<T> = { items: T[]; total: number; limit: number; offset: number }
type ApiProject = { id: string; name: string }

/** Every page of an offset-paginated list endpoint, in order. Bounded by the server's page cap. */
export async function allPages<T>(path: string, limit: number): Promise<T[]> {
  const items: T[] = []
  for (;;) {
    const joiner = path.includes('?') ? '&' : '?'
    const page = await authedFetch<Page<T>>(`${path}${joiner}limit=${limit}&offset=${items.length}`)
    items.push(...page.items)
    if (page.items.length === 0 || items.length >= page.total) return items
  }
}

let projectsOnTheirWay: Promise<unknown[]> | null = null

/**
 * The organization's projects. Calls made while a request is already on its way share it (the
 * sidebar and the page both ask on every load); the next call after it answers asks again.
 */
export function listProjects<T extends ApiProject>(): Promise<T[]> {
  if (!projectsOnTheirWay) {
    const request = allPages<T>('/projects', 100)
    projectsOnTheirWay = request
    void request.then(
      () => {
        if (projectsOnTheirWay === request) projectsOnTheirWay = null
      },
      () => {
        if (projectsOnTheirWay === request) projectsOnTheirWay = null
      },
    )
  }
  return projectsOnTheirWay as Promise<T[]>
}

/** Stop sharing a request that is still on its way (on sign-in, sign-out and between tests). */
export function forgetProjectsRequest(): void {
  projectsOnTheirWay = null
}

let signedInAs = getSessionUser()?.id ?? ''
subscribeSession(() => {
  const now = getSessionUser()?.id ?? ''
  if (now !== signedInAs) {
    signedInAs = now
    forgetProjectsRequest()
  }
})

/** The backend project whose name matches the selected one, or null. */
export async function findProjectId(name: string): Promise<string | null> {
  const projects = await listProjects()
  const wanted = name.trim().toLowerCase()
  return projects.find((p) => p.name.trim().toLowerCase() === wanted)?.id ?? null
}
