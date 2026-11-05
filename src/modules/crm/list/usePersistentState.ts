import { useCallback, useState } from 'react'

/** localStorage-backed state; falls back to memory when storage is unavailable. */
export function usePersistentState<T>(key: string, initial: T): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = window.localStorage.getItem(key)
      return raw ? (JSON.parse(raw) as T) : initial
    } catch {
      return initial
    }
  })
  const set = useCallback(
    (v: T) => {
      setValue(v)
      try {
        window.localStorage.setItem(key, JSON.stringify(v))
      } catch {
        /* storage unavailable: keep in-memory value */
      }
    },
    [key],
  )
  return [value, set]
}
