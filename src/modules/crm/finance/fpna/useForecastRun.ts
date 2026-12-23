import { useCallback, useEffect, useRef, useState } from 'react'
import { errorMessage } from '@shared/api/client'
import { IntentKeys, fpna, type rc4 } from '@shared/api/planning'

export type RunState =
  | { phase: 'idle' }
  | { phase: 'starting' }
  | { phase: 'waiting'; job: rc4.Rc4Job; tries: number }
  | { phase: 'done'; forecastId: string }
  | { phase: 'failed'; message: string }
  | { phase: 'gave-up'; job: rc4.Rc4Job }

/** Delays between status checks: 1s, 2s, 4s, then 8s, for at most `MAX_TRIES` checks. */
export const backoff = (n: number): number => Math.min(8000, 1000 * 2 ** n)
export const MAX_TRIES = 40

/**
 * Starts a forecast run and follows its job with bounded backoff. It stops on a terminal state
 * (succeeded or failed) and gives up after MAX_TRIES checks, saying the job is still queued: a
 * worker must be running for it to finish, and the screen never pretends otherwise. The same key is
 * reused only if the identical run is started again after a failed request.
 */
export function useForecastRun(projectId: string) {
  const [state, setState] = useState<RunState>({ phase: 'idle' })
  const keys = useRef(new IntentKeys())
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      if (timer.current) clearTimeout(timer.current)
    }
  }, [])
  // The poller calls itself through a ref so each tick uses the current project and state setters.
  const follow = useRef<(job: rc4.Rc4Job, tries: number) => void>(() => undefined)
  useEffect(() => {
    follow.current = (job, tries) => {
      if (!alive.current) return
      if (job.state === 'succeeded' && job.result_id)
        return setState({ phase: 'done', forecastId: job.result_id })
      if (job.state === 'failed')
        return setState({ phase: 'failed', message: job.error ?? 'The forecast failed.' })
      if (tries >= MAX_TRIES) return setState({ phase: 'gave-up', job })
      setState({ phase: 'waiting', job, tries })
      timer.current = setTimeout(() => {
        fpna.forecasts
          .job(projectId, job.id)
          .then((j) => follow.current(j, tries + 1))
          .catch(
            (e: unknown) =>
              alive.current && setState({ phase: 'failed', message: errorMessage(e) }),
          )
      }, backoff(tries))
    }
  }, [projectId])
  const start = useCallback(
    async (body: rc4.Rc4Run) => {
      setState({ phase: 'starting' })
      try {
        const job = await fpna.forecasts.run(projectId, keys.current.keyFor('run', body), body)
        follow.current(job, 0)
      } catch (e) {
        setState({ phase: 'failed', message: errorMessage(e) })
      }
    },
    [projectId],
  )
  return { state, start, reset: () => setState({ phase: 'idle' }) }
}
