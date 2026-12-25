import { createContext, useContext } from 'react'
import type { rc4, rc4_3, rc4_final } from '@shared/api/planning'

export type Scope = 'project' | 'organization'

export type FpnaState = {
  projectId: string
  projectName: string
  ctx: rc4.Rc4Context
  /** Granted by the server for this project (context.permissions), not by the session alone. */
  can: (key: string) => boolean
  /** Fiscal year as its starting calendar year, e.g. 2027 for April 2027 – March 2028. */
  fy: number
  setFy: (year: number) => void
  /** First day of the fiscal year, YYYY-MM-01. */
  fiscalStart: string
  /** The twelve `YYYY-MM-01` months of the year. */
  months: string[]
  /** Inclusive start and exclusive end dates of the fiscal year. */
  range: { start: string; end: string }
  scope: Scope
  setScope: (s: Scope) => void
  /**
   * Whether the server limits this person to some departments on this project (RC4.3). A limited person
   * sees only those departments' budgets, movements and cash lines; the server refuses every screen that
   * mixes departments, and the navigation does not offer them.
   */
  limit: Pick<rc4_3.Rc43MyScope, 'limited' | 'departments' | 'all_departments_grant'> &
    Partial<Pick<rc4_final.Rc43MyScope, 'assignments'>>
  /** Today as a business date (the server's clock is authoritative for postings). */
  today: string
}

export const FpnaCtx = createContext<FpnaState | null>(null)
export const useFpna = (): FpnaState => {
  const v = useContext(FpnaCtx)
  if (!v) throw new Error('useFpna must be used inside FpnaProvider')
  return v
}

/**
 * What the server applies to a person on a project (RC4.3.1, default-deny): every department (the role grant), only the
 * departments assigned to them, or nothing departmental. Never "everything because no row exists".
 */
export type AccessMode = 'all' | 'departments' | 'none'
export const accessModeOf = (l: Pick<rc4_3.Rc43MyScope, 'limited' | 'departments'>): AccessMode =>
  !l.limited ? 'all' : l.departments.length > 0 ? 'departments' : 'none'

/** The fiscal year that contains `today`, given the organization's first month of the year. */
export function fiscalYearOf(today: string, startMonth: number): number {
  const [y, m] = today.split('-').map(Number)
  return m >= startMonth ? y : y - 1
}
