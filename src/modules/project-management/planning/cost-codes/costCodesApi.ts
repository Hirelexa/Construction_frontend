/**
 * The Cost Codes & Finance page of Planning & Commercial (`/projects/{id}/cost-codes` and
 * `/projects/{id}/finance-configurations`). The registers themselves go through the shared
 * register kit; this file holds the calls that are particular to this page.
 */
import { authedFetch } from '@shared/auth/authedFetch'
import type { PageStatus } from '@modules/admin/foundation/foundationApi'

export type PlanningPageSummary = { status: PageStatus; records: number }

export type PlanningSummary = {
  property_inventory: PlanningPageSummary
  construction_planning: PlanningPageSummary
  feasibility_budget: PlanningPageSummary
  cost_codes_finance: PlanningPageSummary
  commercial_mortgage: PlanningPageSummary
}

export type SeedResult = { created: number; skipped: number }

/** An expense head of the organization's ledger, which a cost code may point at. */
export type ExpenseHead = {
  id: string
  name: string
  kind: string
  is_system: boolean
  is_active: boolean
}

export const loadPlanningSummary = (projectId: string): Promise<PlanningSummary> =>
  authedFetch<PlanningSummary>(`/projects/${projectId}/planning-summary`)

/** Adds the standard cost codes the project does not have yet; codes already there are kept. */
export const seedStandardCostCodes = (projectId: string): Promise<SeedResult> =>
  authedFetch<SeedResult>(`/projects/${projectId}/cost-codes/seed-standard`, { method: 'POST' })

export const loadExpenseHeads = (projectId: string): Promise<ExpenseHead[]> =>
  authedFetch<ExpenseHead[]>(`/projects/${projectId}/expense-heads`)
