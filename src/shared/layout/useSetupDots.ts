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
 * page is (green once complete); the pages still to come show as not started. Read again each time
 * a page is opened, so a step turns green as soon as its page is finished. `readSummary` is false
 * for people who cannot read the foundation summary; they see no dot on a page they cannot measure.
 */
export function useSetupDots(enabled: boolean, readSummary: boolean): Record<string, RailDot> {
  const { pathname } = useLocation()
  const name = useProject().name
  const found = useAsync(`rail-project:${name}`, () => findProjectId(name), { enabled })
  const id = found.data ?? undefined
  const area = useAsync(
    `rail-area:${id ?? ''}:${pathname}`,
    () =>
      authedFetch<{ area: { status: AreaStatus } }>(`/projects/${id}/foundation-summary`).then(
        (summary) => summary.area.status,
      ),
    { enabled: enabled && readSummary && Boolean(id) },
  ).data
  return {
    ...(area ? { area: dotOf(area) } : {}),
    'design-planning': 'todo',
    'technical-specifications': 'todo',
    'unit-schedules': 'todo',
  }
}
