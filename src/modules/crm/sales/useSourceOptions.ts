import { useMemo } from 'react'
import { listLeadSources, type LeadSource } from '@shared/api/leadSources'
import { useAsync } from '@shared/api/useAsync'
import { SOURCES, SUB_SOURCES } from './constants'
import { isLive } from './liveLeads'

/** The sources a lead can be given, and the sub-sources of each. */
export type SourceOptions = { sources: string[]; subSources: Record<string, string[]> }

/** What the demo data uses when there is no server to ask. */
export const DEMO_SOURCES: SourceOptions = { sources: SOURCES, subSources: SUB_SOURCES }

export function toSourceOptions(list: readonly LeadSource[]): SourceOptions {
  const active = list.filter((s) => s.isActive)
  return {
    sources: active.map((s) => s.name),
    subSources: Object.fromEntries(
      active.map((s) => [s.name, s.subSources.filter((x) => x.isActive).map((x) => x.name)]),
    ),
  }
}

/**
 * The organization's active sources and their active sub-sources, so a source added on Marketing is
 * on offer in every lead form and filter. Without a server (demo data) it is the fixed demo list.
 * Until the answer arrives the demo list is not shown, so a form never offers a source that does
 * not exist.
 */
export function useSourceOptions(): SourceOptions & { loading: boolean } {
  const live = isLive()
  const loaded = useAsync(`source-options:${live}`, () =>
    live ? listLeadSources() : Promise.resolve(null),
  )
  return useMemo(() => {
    if (!live) return { ...DEMO_SOURCES, loading: false }
    if (!loaded.data) return { sources: [], subSources: {}, loading: !loaded.error }
    return { ...toSourceOptions(loaded.data), loading: false }
  }, [live, loaded.data, loaded.error])
}

/** A form's list with the lead's current value kept in it, even if that source is switched off. */
export const withCurrent = (options: readonly string[], current: string): string[] =>
  current && !options.includes(current) ? [current, ...options] : [...options]
