/**
 * Backend projects, as the feature pages need them. The project switcher still lists the local
 * projects (`@shared/project/project`), so a page finds its backend project by name.
 */
import { authedFetch } from '../auth/authedFetch'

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

/** The backend project whose name matches the selected one, or null. */
export async function findProjectId(name: string): Promise<string | null> {
  const projects = await allPages<ApiProject>('/projects', 100)
  const wanted = name.trim().toLowerCase()
  return projects.find((p) => p.name.trim().toLowerCase() === wanted)?.id ?? null
}
