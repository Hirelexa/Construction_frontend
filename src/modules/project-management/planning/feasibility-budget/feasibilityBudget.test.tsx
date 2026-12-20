import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { startSession } from '../../../../shared/auth/session'
import {
  croreToRupees,
  fmtCr,
  fmtMargin,
  fmtRupeesAsCr,
  rupeesToCrore,
  scenarioFigures,
} from './calculator'
import FeasibilityBudgetPage from './FeasibilityBudgetPage'

describe('feasibility calculator math', () => {
  it('works out revenue, profit and margin in crores', () => {
    const f = scenarioFigures('400000', '7500', '220')
    expect(f.revenueCr).toBe(300)
    expect(f.costCr).toBe(220)
    expect(f.profitCr).toBe(80)
    expect(f.marginPercent).toBeCloseTo(26.667, 3)
    expect(fmtMargin(f.marginPercent)).toBe('26.7%')
  })

  it('has no margin when there is no revenue, and reads bad input as nought', () => {
    const f = scenarioFigures('', 'abc', '12.5')
    expect(f.revenueCr).toBe(0)
    expect(f.profitCr).toBe(-12.5)
    expect(f.marginPercent).toBeNull()
    expect(fmtMargin(f.marginPercent)).toBe('—')
    expect(fmtCr(f.profitCr)).toBe('-₹12.5 Cr')
  })

  it('converts between rupees and crores', () => {
    expect(rupeesToCrore('2200000000.00')).toBe(220)
    expect(croreToRupees('220')).toBe('2200000000.00')
    expect(croreToRupees('0.125')).toBe('1250000.00')
    expect(fmtRupeesAsCr('1234567890')).toBe('₹123.46 Cr')
    expect(fmtRupeesAsCr(null)).toBe('—')
    expect(fmtCr(1234.5)).toBe('₹1,234.5 Cr')
  })
})

type Row = Record<string, unknown> & { id: string }
type Call = { method: string; path: string; query: URLSearchParams; body: unknown }

const VERSION_ROWS: Row[] = [
  {
    id: 'v1',
    code: 'V0.2',
    name: 'Preliminary estimate',
    kind: 'preliminary',
    purpose: 'Feasibility',
    amount: '2200000000.00',
    declared_amount: null,
    owner: 'Finance Manager',
    status: 'under_review',
  },
  {
    id: 'v2',
    code: 'V1.0',
    name: 'Approved baseline',
    kind: 'approved_baseline',
    purpose: null,
    amount: null,
    declared_amount: null,
    owner: null,
    status: 'draft',
  },
]

const LINE_ROWS: Row[] = [
  {
    id: 'l1',
    budget_version_id: 'v1',
    version_code: 'V0.2',
    cost_code_id: 'c1',
    cost_code: '1000',
    category: 'Land cost',
    amount: '450000000.00',
    status: 'under_review',
  },
]

function server(scenarios: Row[]) {
  const calls: Call[] = []
  const send = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  const page = (items: Row[]) => send(200, { items, total: items.length, limit: 100, offset: 0 })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = new URL(String(input))
      const method = init.method ?? 'GET'
      const path = url.pathname.replace('/api/v1/projects/p1', '')
      const body = init.body ? (JSON.parse(String(init.body)) as unknown) : undefined
      calls.push({ method, path, query: url.searchParams, body })
      if (path === '/planning-summary')
        return send(200, {
          property_inventory: { status: 'not_started', records: 0 },
          construction_planning: { status: 'not_started', records: 0 },
          feasibility_budget: { status: 'in_progress', records: 3 },
          cost_codes_finance: { status: 'not_started', records: 0 },
          commercial_mortgage: { status: 'not_started', records: 0 },
        })
      if (path === '/feasibility-scenarios/defaults')
        return send(200, {
          saleable_area_sqft: '400000.00',
          expected_rate: '7500.00',
          estimated_cost: '2200000000.00',
          budget_version_id: 'v1',
        })
      if (path === '/feasibility-scenarios' && method === 'POST')
        return send(201, { id: 's9', ...(body as object) })
      if (path.startsWith('/feasibility-scenarios/') && method === 'PUT')
        return send(200, { id: 's1', ...(body as object) })
      if (path === '/feasibility-scenarios') return page(scenarios)
      if (path === '/budget-versions/v1/seed-standard')
        return send(201, { created: 13, skipped: 0 })
      if (path === '/budget-versions') return page(VERSION_ROWS)
      if (path === '/cost-codes') return page([{ id: 'c1', code: '1000', name: 'Land' }])
      if (path === '/budget-lines') {
        const version = url.searchParams.get('budget_version_id')
        return page(LINE_ROWS.filter((r) => !version || r.budget_version_id === version))
      }
      throw new Error(`Unexpected request: ${method} ${url.pathname}`)
    }),
  )
  return calls
}

beforeEach(() => {
  startSession(
    {
      id: 'u1',
      name: 'Ada Admin',
      email: 'ada@acme.test',
      roleLabel: 'Administrator',
      organization: 'Acme',
      projects: 'All projects',
      permissions: ['roles:manage'],
    },
    'admin-token',
    900,
  )
})

describe('Feasibility & Budget page', () => {
  it('shows the primary scenario KPIs and works the calculator out live', async () => {
    server([
      {
        id: 's1',
        name: 'Illustrative scenario',
        saleable_area_sqft: '400000.00',
        expected_rate: '7500.00',
        estimated_cost: '2200000000.00',
        budget_version_id: 'v1',
        is_primary: true,
        notes: null,
      },
    ])
    render(<FeasibilityBudgetPage projectId="p1" />)
    expect((await screen.findAllByText('₹300 Cr')).length).toBe(2)
    expect(screen.getByText('Illustrative scenario')).toBeInTheDocument()
    expect(screen.getAllByText('Preliminary estimate').length).toBeGreaterThan(0)
    expect(screen.getAllByText('26.7%').length).toBeGreaterThan(0)

    const area = screen.getByLabelText('Saleable area (sq ft)')
    expect(area).toHaveValue('400000')
    fireEvent.change(area, { target: { value: '0' } })
    const outputs = screen.getByLabelText('Scenario result')
    expect(within(outputs).getByText('₹0 Cr')).toBeInTheDocument()
    expect(within(outputs).getByText('—')).toBeInTheDocument()
  })

  it('saves the scenario as the primary one, with the cost in rupees', async () => {
    const calls = server([
      {
        id: 's1',
        name: 'Illustrative scenario',
        saleable_area_sqft: '400000.00',
        expected_rate: '7500.00',
        estimated_cost: '2200000000.00',
        budget_version_id: 'v1',
        is_primary: true,
        notes: null,
      },
    ])
    render(<FeasibilityBudgetPage projectId="p1" />)
    const cost = await screen.findByLabelText('Estimated cost (₹ Cr)')
    fireEvent.change(cost, { target: { value: '230.5' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save scenario' }))
    await waitFor(() =>
      expect(calls.some((c) => c.method === 'PUT' && c.path === '/feasibility-scenarios/s1')).toBe(
        true,
      ),
    )
    const put = calls.find((c) => c.method === 'PUT')
    expect(put?.body).toMatchObject({
      name: 'Illustrative scenario',
      estimated_cost: '2305000000.00',
      saleable_area_sqft: '400000',
      is_primary: true,
      budget_version_id: 'v1',
    })
  })

  it('starts from the server defaults and adds a scenario when none is saved', async () => {
    const calls = server([])
    render(<FeasibilityBudgetPage projectId="p1" />)
    expect(await screen.findByText('No scenario saved yet')).toBeInTheDocument()
    expect(await screen.findByLabelText('Estimated cost (₹ Cr)')).toHaveValue('220')
    fireEvent.click(screen.getByRole('button', { name: 'Save scenario' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true))
    expect(calls.find((c) => c.method === 'POST')?.body).toMatchObject({
      estimated_cost: '2200000000.00',
      is_primary: true,
    })
  })

  it('lists budget estimates in crores, filters by version and loads standard categories', async () => {
    const calls = server([])
    render(<FeasibilityBudgetPage projectId="p1" />)
    const table = await screen.findByRole('table', { name: 'Budget estimates' })
    expect(within(table).getByText('Land cost')).toBeInTheDocument()
    expect(within(table).getByText('₹45 Cr')).toBeInTheDocument()
    expect(within(table).getByText('1000')).toBeInTheDocument()
    expect(within(table).getByText('V0.2')).toBeInTheDocument()

    const filter = screen.getByLabelText('Filter by budget version')
    await waitFor(() =>
      expect(within(filter).getByRole('option', { name: 'V1.0 • Approved baseline' })).toBeTruthy(),
    )
    fireEvent.change(filter, { target: { value: 'V1.0 • Approved baseline' } })
    await waitFor(() =>
      expect(
        calls.some((c) => c.path === '/budget-lines' && c.query.get('budget_version_id') === 'v2'),
      ).toBe(true),
    )
    fireEvent.change(filter, { target: { value: 'All versions' } })
    fireEvent.click(screen.getByRole('button', { name: 'Load standard categories' }))
    await waitFor(() =>
      expect(calls.some((c) => c.path === '/budget-versions/v1/seed-standard')).toBe(true),
    )
  })

  it('lists budget versions with their amount or a dash', async () => {
    server([])
    render(<FeasibilityBudgetPage projectId="p1" />)
    fireEvent.click(await screen.findByRole('tab', { name: 'Budget versions' }))
    const table = await screen.findByRole('table', { name: 'Budget versions' })
    expect(within(table).getByText('V0.2')).toBeInTheDocument()
    expect(within(table).getByText('₹220 Cr')).toBeInTheDocument()
    expect(within(table).getByText('Approved baseline')).toBeInTheDocument()
    expect(within(table).getAllByText('—').length).toBeGreaterThan(0)
    expect(within(table).getByText('Under review')).toBeInTheDocument()
  })
})
