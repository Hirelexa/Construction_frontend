import { useSyncExternalStore } from 'react'
import { subscribeWrites } from '@shared/api/useAsync'
import { useRc2Query as baseQuery } from '@shared/planning'

/**
 * Reads on the FP&A screens ask again after a change made here has been saved (a decision, a
 * match, a new movement), so a figure on screen never keeps showing what the change replaced. A
 * preview, a simulation or an analysis changes nothing, so it does not count.
 */
let epoch = 0
const READ_ONLY = /\/(preview|simulate|analyse)$/
subscribeWrites((path) => {
  if (!path.includes('/fpna/') || READ_ONLY.test(path.split('?')[0])) return
  epoch += 1
  for (const l of listeners) l()
})
const listeners = new Set<() => void>()
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}
export const useFpnaWriteEpoch = (): number => useSyncExternalStore(subscribe, () => epoch)

export function useRc2Query<T>(key: string, load: () => Promise<T>, enabled = true) {
  return baseQuery(`${key}#w${useFpnaWriteEpoch()}`, load, enabled)
}
