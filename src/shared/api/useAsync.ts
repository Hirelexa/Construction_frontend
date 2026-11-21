import { useEffect, useState } from 'react'

export type Async<T> = {
  /** The last result that arrived. Kept while the next one loads, so a refresh does not flash. */
  data: T | undefined
  /** The failure of the current request, if it failed. */
  error: unknown
  /** True until the request for the current `key` has answered. */
  loading: boolean
}

/**
 * Run `load` whenever `key` changes. The caller puts everything `load` depends on into `key`, and
 * bumps a counter in it to ask for a refresh. A slow answer to an old key is ignored.
 */
export function useAsync<T>(key: string, load: () => Promise<T>): Async<T> {
  const [done, setDone] = useState<{ key: string; data?: T; error?: unknown } | null>(null)

  useEffect(() => {
    let live = true
    load().then(
      (data) => {
        if (live) setDone({ key, data })
      },
      (error: unknown) => {
        if (live) setDone({ key, error })
      },
    )
    return () => {
      live = false
    }
    // `key` stands for everything `load` closes over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const current = done?.key === key
  return { data: done?.data, error: current ? done.error : undefined, loading: !current }
}
