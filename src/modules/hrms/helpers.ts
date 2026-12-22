import { useEffect, useState } from 'react'
import { type BadgeTone } from '@shared/components'
import { useAsync } from '@shared/api/useAsync'
import { listProjects } from '@shared/api/projects'
import { walkPages } from '@shared/api/pagination'
import {
  loadDepartments,
  loadEmployees,
  type AttendanceStatus,
  type CandidateStage,
  type EmployeeRow,
  type EmployeeStatus,
} from './api'
import type { SearchOption } from './SearchSelect'

export const SELECT =
  'h-[38px] w-full rounded-control border border-line-input bg-surface px-3 text-input text-foreground-ink outline-none focus:border-brand focus:ring-3 focus:ring-brand/15 disabled:opacity-60'

export type Option = { id: string; label: string }

/** The organization's backend projects, for pickers. */
export function useProjectOptions(): Option[] {
  const projects = useAsync('hrms:projects', () => listProjects<{ id: string; name: string }>())
  return (projects.data ?? []).map((p) => ({ id: p.id, label: p.name }))
}

/** A counter to bump after a save, so the lists that depend on it ask the server again. */
export function useRevision(): [number, () => void] {
  const [revision, setRevision] = useState(0)
  return [revision, () => setRevision((n) => n + 1)]
}

export const EMPLOYEE_TONE: Record<EmployeeStatus, BadgeTone> = {
  active: 'success',
  on_notice: 'warning',
  exited: 'neutral',
}
export const STAGE_TONE: Record<CandidateStage, BadgeTone> = {
  applied: 'neutral',
  screening: 'info',
  interview: 'info',
  offer: 'warning',
  hired: 'success',
  rejected: 'danger',
}
export const ATTENDANCE_TONE: Record<AttendanceStatus, BadgeTone> = {
  working: 'info',
  present: 'success',
  absent: 'danger',
}
export const ATTENDANCE_LABEL: Record<AttendanceStatus, string> = {
  working: 'Working',
  present: 'Present',
  absent: 'Absent',
}

/** Today as `YYYY-MM-DD` on the person's own clock. */
export function todayIso(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** `9:05 AM` from a moment, on the person's own clock. */
export const timeOf = (iso: string | null): string =>
  iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '—'

export const hoursText = (hours: string | null): string =>
  hours === null ? '—' : `${Number(hours)} h`

/** A moment as the value of a `datetime-local` input (the person's own clock). */
export function toInputTime(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** The other way: what a `datetime-local` input holds, as a moment with its zone. */
export const fromInputTime = (value: string): string => new Date(value).toISOString()

export const blank = (text: string): string | null => (text.trim() === '' ? null : text.trim())

/** The people who can still be chosen (not left), by name with their code. */
export function useEmployeeOptions(revision = 0): Option[] {
  const people = useAsync(`hrms:people:${revision}`, () =>
    walkPages((limit, offset) =>
      loadEmployees({ q: '', status: '', department_id: '', worker_kind: '' }, limit, offset),
    ),
  )
  return (people.data?.items ?? [])
    .filter((e) => e.status !== 'exited')
    .map((e) => ({ id: e.id, label: `${e.full_name} · ${e.employee_code}` }))
}

/** Debounced search over active employees for HRMS search-and-select pickers. */
export function useEmployeeSearch(enabled: boolean) {
  const [selected, setSelected] = useState<EmployeeRow | null>(null)
  const [query, setQuery] = useState('')
  const [matches, setMatches] = useState<EmployeeRow[]>([])

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      loadEmployees(
        { q: query.trim(), status: 'active', department_id: '', worker_kind: '' },
        20,
        0,
      )
        .then((page) => {
          if (!cancelled) setMatches(page.items)
        })
        .catch(() => {
          if (!cancelled) setMatches([])
        })
    }, 250)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [enabled, query])

  const options: SearchOption[] = [
    ...(selected && !matches.some((e) => e.id === selected.id) ? [selected] : []),
    ...matches,
  ].map((e) => ({
    value: e.id,
    label: e.full_name,
    badge: e.employee_code,
    hint: [e.designation, e.department_name].filter(Boolean).join(' · ') || undefined,
  }))

  const selectById = (id: string) =>
    setSelected(matches.find((e) => e.id === id) ?? (selected?.id === id ? selected : null))

  const reset = () => {
    setSelected(null)
    setQuery('')
  }

  return { selected, options, setQuery, selectById, reset }
}

/** The departments in use, by name. */
export function useDepartmentOptions(revision = 0): Option[] {
  const departments = useAsync(`hrms:departments:pick:${revision}`, () => loadDepartments(false))
  return (departments.data ?? []).map((d) => ({ id: d.id, label: d.name }))
}

/** The address people open when they scan a site's printed code. */
export const scanUrl = (token: string): string => `${window.location.origin}/hrms/scan/${token}`
