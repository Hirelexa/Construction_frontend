import { latestForecast } from '../api/planning'
import { useCanAny } from './useCanAny'
import { useRc2Query } from './useRc2Query'

/**
 * The most recent calculated forecast of the project (optionally of one scenario), from the server.
 * `id` is empty until one has been calculated (the server answers 404) or when the role may not see it.
 */
export function useLatestForecast(projectId: string, scenarioId?: string) {
  const allowed = useCanAny(['forecast:view'])
  const query = useRc2Query(
    `latest-forecast:${projectId}:${scenarioId ?? ''}`,
    () => latestForecast(projectId, scenarioId),
    allowed,
  )
  return { id: query.status === 'ready' ? query.data.id : '', query }
}
