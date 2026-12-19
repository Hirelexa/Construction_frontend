import { useLocation } from 'react-router-dom'
import { authedFetch } from '../auth/authedFetch'
import { findProjectId } from '../api/projects'
import { useAsync } from '../api/useAsync'
import { useProject } from '../project/project'
import type { RailDot } from './SideNav'

type AreaStatus = 'not_started' | 'in_progress' | 'complete'

const dotOf = (status: AreaStatus): RailDot =>
  status === 'complete' ? 'done' : status === 'in_progress' ? 'doing' : 'todo'

/**
 * The dots beside the Project management steps: Area & Building Configuration follows how far its
 * page is (green once complete), and so does each of the other pages. Read again each time a page
 * is opened, so a step turns green as soon as its page is finished. `readSummary` is false
 * for people who cannot read the foundation summary; they see no dot on a page they cannot measure.
 */
export function useSetupDots(enabled: boolean, readSummary: boolean): Record<string, RailDot> {
  const { pathname } = useLocation()
  const name = useProject().name
  const found = useAsync(`rail-project:${name}`, () => findProjectId(name), { enabled })
  const id = found.data ?? undefined
  const statuses = useAsync(
    `rail-steps:${id ?? ''}:${pathname}`,
    () =>
      authedFetch<
        Record<'area' | 'design' | 'specifications' | 'schedules', { status: AreaStatus }>
      >(`/projects/${id}/foundation-summary`).then((summary) => ({
        area: summary.area.status,
        design: summary.design.status,
        specifications: summary.specifications.status,
        schedules: summary.schedules.status,
      })),
    { enabled: enabled && readSummary && Boolean(id) },
  ).data
  return statuses
    ? {
        area: dotOf(statuses.area),
        'design-planning': dotOf(statuses.design),
        'technical-specifications': dotOf(statuses.specifications),
        'unit-schedules': dotOf(statuses.schedules),
      }
    : {}
}
