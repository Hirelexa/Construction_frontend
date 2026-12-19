import { useSyncExternalStore } from 'react'

/** How far a page of the project set-up has got, as the sidebar's dot shows it. */
export type NavStatus = 'not_started' | 'in_progress' | 'complete'

let statuses: Readonly<Record<string, NavStatus>> = {}
const listeners = new Set<() => void>()

/** Set by the page that reads the project's figures; the sidebar only follows. */
export function setNavStatuses(next: Readonly<Record<string, NavStatus>>): void {
  const same =
    Object.keys(next).length === Object.keys(statuses).length &&
    Object.entries(next).every(([key, value]) => statuses[key] === value)
  if (same) return
  statuses = next
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useNavStatuses = (): Readonly<Record<string, NavStatus>> =>
  useSyncExternalStore(subscribe, () => statuses)
