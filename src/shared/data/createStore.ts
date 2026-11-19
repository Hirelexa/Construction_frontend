import { useSyncExternalStore } from 'react'

/** Minimal external store (no dependency): `get`, `set`, `update` and a `use` hook. */
export function createStore<T>(initial: T) {
  let state = initial
  const listeners = new Set<() => void>()
  const subscribe = (fn: () => void) => {
    listeners.add(fn)
    return () => {
      listeners.delete(fn)
    }
  }
  const get = () => state
  const set = (next: T) => {
    state = next
    listeners.forEach((l) => l())
  }
  const update = (fn: (draft: T) => T) => set(fn(state))
  const use = () => useSyncExternalStore(subscribe, get)
  return { get, set, update, use, subscribe }
}
