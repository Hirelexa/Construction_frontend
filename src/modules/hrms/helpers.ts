import { useState } from 'react'
import { type BadgeTone } from '@shared/components'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { listProjects } from '@shared/api/projects'
import {
  loadDepartments,
  loadEmployees,
  type AttendanceStatus,
  type CandidateStage,
  type EmployeeStatus,
} from './api'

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
    loadEmployees({ q: '', status: '', department_id: '', worker_kind: '' }, 100, 0),
  )
  return (people.data?.items ?? [])
    .filter((e) => e.status !== 'exited')
    .map((e) => ({ id: e.id, label: `${e.full_name} · ${e.employee_code}` }))
}

/**
 * A team lead (`hrms:team` without `hrms:view`) sees only their direct reports: the server narrows
 * the data, the screen says so.
 */
export const useTeamOnly = (): boolean => {
  const companyWide = useCan('hrms:view')
  const team = useCan('hrms:team')
  return team && !companyWide
}

/** The departments in use, by name. */
export function useDepartmentOptions(revision = 0): Option[] {
  // Departments are company-wide: a team lead (hrms:team only) cannot read them, so do not ask.
  const companyWide = useCan('hrms:view')
  const departments = useAsync(`hrms:departments:pick:${companyWide}:${revision}`, () =>
    companyWide ? loadDepartments(false) : Promise.resolve([]),
  )
  return (departments.data ?? []).map((d) => ({ id: d.id, label: d.name }))
}

/** The address people open when they scan a site's printed code. */
export const scanUrl = (token: string): string => `${window.location.origin}/hrms/scan/${token}`
