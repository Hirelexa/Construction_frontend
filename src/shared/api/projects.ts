/**
 * Backend projects, as the feature pages need them. The project switcher still lists the local
 * projects (`@shared/project/project`), so a page finds its backend project by name.
 */
import { allPages, PAGE_SIZE } from './pagination'
import { getSessionUser, subscribeSession } from '../auth/session'

/** Kept here for the screens that already import it from this file. */
export { allPages }

type ApiProject = { id: string; name: string }

let projectsOnTheirWay: Promise<unknown[]> | null = null
/** The last answer, reused for a few seconds: the shell asks first, the page's code arrives after. */
let lastAnswer: { at: number; items: unknown[] } | null = null
const REUSE_MS = 10_000

/**
 * The organization's projects. Calls made while a request is on its way share it, and an answer
 * from the last few seconds is reused, so the sidebar and the page that loads just after it make
 * one request between them. `refreshProjects` always asks the server again.
 */
export function listProjects<T extends ApiProject>(): Promise<T[]> {
  if (lastAnswer && Date.now() - lastAnswer.at < REUSE_MS) {
    return Promise.resolve(lastAnswer.items as T[])
  }
  if (!projectsOnTheirWay) {
    const request = allPages<T>('/projects', PAGE_SIZE)
    projectsOnTheirWay = request
    void request.then(
      (items) => {
        if (projectsOnTheirWay === request) {
          projectsOnTheirWay = null
          lastAnswer = { at: Date.now(), items }
        }
      },
      () => {
        if (projectsOnTheirWay === request) projectsOnTheirWay = null
      },
    )
  }
  return projectsOnTheirWay as Promise<T[]>
}

/** Forget the shared request and the last answer (after a change, on sign-in or sign-out). */
export function forgetProjectsRequest(): void {
  projectsOnTheirWay = null
  lastAnswer = null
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
