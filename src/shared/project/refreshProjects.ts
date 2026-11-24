import { allPages } from '../api/projects'
import { setProjects } from './project'

type ApiProject = { id: string; name: string; city?: string | null; code?: string; status?: string }

/**
 * Loads the organization's projects and gives them to the project switcher. Archived projects are
 * left out: they keep their data but are no longer offered. Rejects when the list cannot be loaded
 * (the switcher then keeps what it had).
 */
export async function refreshProjects(): Promise<void> {
  const items = await allPages<ApiProject>('/projects', 100)
  setProjects(
    items
      .filter((p) => p.status !== 'archived')
      .map((p) => ({ id: p.id, name: p.name, subtitle: p.city || p.code || '' })),
  )
}
