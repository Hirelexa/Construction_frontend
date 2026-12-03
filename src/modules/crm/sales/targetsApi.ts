import { authedFetch } from '@shared/auth/authedFetch'

/**
 * Sales targets and receivables (the notes' page 2): each tower's monthly target, the units not
 * sold carried to the next month, the sales and their value, and the money expected against the
 * money received. The server works out every figure; this file only reads and saves.
 */

export type TargetTower = { id: string; name: string; flats: number }
export type TargetCell = {
  tower_id: string
  month: string
  target_units: number
  avg_price: string | null
}
export type TargetsOut = { months: string[]; towers: TargetTower[]; cells: TargetCell[] }

export type ReportRow = {
  tower_id: string | null
  month: string
  target: number
  target_avg_price: string | null
  carried_in: number
  effective_target: number
  sold: number
  shortfall: number
  sale_value: string
  avg_price: string | null
  available: number
  not_achievable: boolean
  cumulative_sold: number
  cumulative_value: string
}

export type ReceivableRow = {
  month: string
  expected_booking: string
  expected_work: string
  expected_other: string
  expected_total: string
  received: string
  cumulative_expected: string
  cumulative_received: string
  outstanding: string
}

export type TargetReport = {
  months: string[]
  towers: TargetTower[]
  rows: ReportRow[]
  totals: ReportRow[]
  receivables: ReceivableRow[]
  unscheduled_work: string
}

export type TargetSave = {
  tower_id: string
  month: string
  target_units: number
  avg_price: string | null
}

const base = (projectId: string) => `/projects/${projectId}/sales-targets`

export const loadTargets = (projectId: string, start: string, months: number) =>
  authedFetch<TargetsOut>(`${base(projectId)}?start=${start}&months=${months}`)

export const saveTargets = (projectId: string, items: TargetSave[]) =>
  authedFetch<TargetsOut>(base(projectId), { method: 'PUT', body: { items } })

export const loadReport = (
  projectId: string,
  start: string,
  months: number,
  towerId: string | null,
) =>
  authedFetch<TargetReport>(
    `${base(projectId)}/report?start=${start}&months=${months}` +
      (towerId ? `&tower_id=${towerId}` : ''),
  )
