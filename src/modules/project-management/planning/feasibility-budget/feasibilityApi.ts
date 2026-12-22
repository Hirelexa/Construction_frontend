/**
 * The Feasibility & Budget registers (`budget-versions`, `budget-lines`, `feasibility-scenarios`)
 * under `/projects/{id}`. Amounts travel as rupees (decimals sent as text).
 */
import { authedFetch } from '@shared/auth/authedFetch'
import { PAGE_SIZE } from '@shared/api/pagination'
import type { RegisterPage, Row } from '@modules/admin/foundation/foundationApi'

export const VERSIONS = 'budget-versions'
export const LINES = 'budget-lines'
export const SCENARIOS = 'feasibility-scenarios'
export const COST_CODES = 'cost-codes'

export type ListQuery = { q?: string; status?: string; budget_version_id?: string }

const queryString = (params: Record<string, string | number | undefined>): string => {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value))
  }
  const text = search.toString()
  return text ? `?${text}` : ''
}

/**
 * One page of a register. The status goes out as both `status` and `status_filter`: the planning
 * router reads the second, the other registers the first.
 */
export const loadPage = (
  projectId: string,
  path: string,
  query: ListQuery,
  limit: number,
  offset: number,
): Promise<RegisterPage> =>
  authedFetch<RegisterPage>(
    `/projects/${projectId}/${path}${queryString({
      q: query.q,
      status: query.status,
      status_filter: query.status,
      budget_version_id: query.budget_version_id,
      limit,
      offset,
    })}`,
  )

/** Every record of a register, all pages. */
export async function loadAll(projectId: string, path: string, query: ListQuery = {}) {
  const rows: Row[] = []
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const page = await loadPage(projectId, path, query, PAGE_SIZE, offset)
    rows.push(...page.items)
    if (rows.length >= page.total || page.items.length === 0) return rows
  }
}

export type FeasibilityDefaults = {
  saleable_area_sqft: string
  expected_rate: string
  /** Rupees. */
  estimated_cost: string
  budget_version_id: string | null
}

export const loadDefaults = (projectId: string): Promise<FeasibilityDefaults> =>
  authedFetch<FeasibilityDefaults>(`/projects/${projectId}/${SCENARIOS}/defaults`)

export type ScenarioInput = {
  name: string
  saleable_area_sqft: string
  expected_rate: string
  /** Rupees. */
  estimated_cost: string
  budget_version_id: string | null
  is_primary: boolean
  notes: string | null
}

/** Adds the scenario, or replaces the one with this id. */
export const saveScenario = (
  projectId: string,
  id: string | null,
  body: ScenarioInput,
): Promise<Row> =>
  authedFetch<Row>(`/projects/${projectId}/${SCENARIOS}${id ? `/${id}` : ''}`, {
    method: id ? 'PUT' : 'POST',
    body,
  })

export const seedStandardLines = (
  projectId: string,
  versionId: string,
): Promise<{ created: number; skipped: number }> =>
  authedFetch(`/projects/${projectId}/${VERSIONS}/${versionId}/seed-standard`, { method: 'POST' })
