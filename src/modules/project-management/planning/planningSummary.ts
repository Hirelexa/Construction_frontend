import { authedFetch } from '@shared/auth/authedFetch'
import type { PageStatus } from '@modules/admin/foundation/foundationApi'

/** Where one Planning & Commercial page stands, and how many records it holds. */
export type PlanningPageSummary = { status: PageStatus; records: number }

/** The five Planning & Commercial pages, as `GET /projects/{id}/planning-summary` counts them. */
export type PlanningSummary = {
  property_inventory: PlanningPageSummary
  construction_planning: PlanningPageSummary
  feasibility_budget: PlanningPageSummary
  cost_codes_finance: PlanningPageSummary
  commercial_mortgage: PlanningPageSummary
}

export type PlanningPageId = keyof PlanningSummary

export const loadPlanningSummary = (projectId: string): Promise<PlanningSummary> =>
  authedFetch<PlanningSummary>(`/projects/${projectId}/planning-summary`)

/** The pages in their order, with the address segment each is served at. */
export const PLANNING_PAGES: readonly {
  id: PlanningPageId
  path: string
  title: string
  description: string
}[] = [
  {
    id: 'property_inventory',
    path: 'property-inventory',
    title: 'Property Inventory',
    description: 'Physical units, allocation and validation',
  },
  {
    id: 'construction_planning',
    path: 'construction-planning',
    title: 'Construction Planning & WBS',
    description: 'Work breakdown, baseline activities and dependencies',
  },
  {
    id: 'feasibility_budget',
    path: 'feasibility-budget',
    title: 'Feasibility & Budget',
    description: 'Feasibility scenarios, cost estimate and baseline',
  },
  {
    id: 'cost_codes_finance',
    path: 'cost-codes',
    title: 'Cost Codes & Finance',
    description: 'Cost hierarchy, accounts and financial mapping',
  },
  {
    id: 'commercial_mortgage',
    path: 'commercial-mortgage',
    title: 'Commercial & Mortgage',
    description: 'Ownership, pricing, charges and mortgage restrictions',
  },
]
