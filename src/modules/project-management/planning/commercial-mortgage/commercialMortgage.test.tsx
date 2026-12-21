import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@shared/components'
import { startSession } from '../../../../shared/auth/session'
import CommercialMortgagePage from './CommercialMortgagePage'
import { rateText, unitScope, type GridUnit } from './commercialApi'

type Fields = Record<string, unknown>
type Call = { method: string; path: string; body: unknown }

const unit = (n: number, tower: string, extra: Partial<GridUnit> = {}): GridUnit => ({
  id: `u${n}`,
  number: `${tower === 't1' ? 'A' : 'B'}-${100 + n}`,
  tower_id: tower,
  floor: 1,
  status: 'available',
  allocation: n <= 6 ? 'developer' : 'landowner',
  is_mortgaged: false,
  ...extra,
})

const CONFIG = {
  id: 'c1',
  tower_id: null,
  version: 1,
  effective_from: '2026-12-01',
  is_active: true,
  base_rate_per_sqft: '7500.00',
  gst_percent: '5.00',
  components: [
    {
      id: 'pc1',
      number: 2,
      code: 'PLC',
      label: 'Corner premium',
      calc_type: 'flat',
      condition: {},
      rate_or_amount: '300000.00',
      taxable: true,
      sort_order: 0,
      applies_to: 'Corner units',
      effective_from: '2026-12-01',
      tax_applicability: 'under_assessment',
      approval_reference: null,
      remarks: null,
      status: 'approved',
    },
  ],
}

function server(data: Record<string, Fields[]>) {
  const calls: Call[] = []
  const send = (status: number, body: unknown) =>
    new Response(status === 204 ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = new URL(String(input))
      const method = init.method ?? 'GET'
      const path = url.pathname.replace('/api/v1/projects/p1', '')
      const body = init.body ? (JSON.parse(String(init.body)) as unknown) : undefined
      calls.push({ method, path, body })
      if (path === '/planning-summary')
        return send(200, {
          property_inventory: { status: 'complete', records: 1 },
          construction_planning: { status: 'not_started', records: 0 },
          feasibility_budget: { status: 'not_started', records: 0 },
          cost_codes_finance: { status: 'not_started', records: 0 },
          commercial_mortgage: { status: 'in_progress', records: 3 },
        })
      if (path === '/structure')
        return send(200, {
          towers: [
            { id: 't1', name: 'Tower A', sort_order: 0 },
            { id: 't2', name: 'Tower B', sort_order: 1 },
          ],
        })
      if (/\/mortgages\/\w+\/release$/.test(path)) return send(200, {})
      const m = /^\/([a-z-]+)(?:\/(\w+))?$/.exec(path)
      const rows = m ? data[m[1]] : undefined
      if (!m || !rows) throw new Error(`Unexpected request: ${method} ${url.pathname}`)
      if (method === 'POST') return send(201, { id: 'new', ...(body as Fields) })
      if (method === 'PUT') return send(200, { id: m[2], ...(body as Fields) })
      if (method === 'DELETE') return send(204, null)
      return send(200, { items: rows, total: rows.length, limit: 100, offset: 0 })
    }),
  )
  return calls
}

const UNITS = [
  ...Array.from({ length: 6 }, (_, i) => unit(i + 1, 't1')),
  ...Array.from({ length: 4 }, (_, i) => unit(i + 7, 't2', i < 2 ? { is_mortgaged: true } : {})),
]

const DATA = () => ({
  'commercial-rules': [CONFIG],
  'ownership-allocations': [
    {
      id: 'a1',
      code: 'ALLOC-001',
      name: 'Developer',
      owner_type: 'developer',
      share_percent: '60.00',
      agreement_reference: 'JDA-001',
      eligible_for_developer_sales: true,
      allocation_method: 'area_share',
      status: 'approved',
      unit_count: 0,
    },
    {
      id: 'a2',
      code: 'ALLOC-002',
      name: 'Landowner',
      owner_type: 'landowner',
      share_percent: '40.00',
      agreement_reference: null,
      eligible_for_developer_sales: false,
      allocation_method: 'area_share',
      status: 'under_review',
      unit_count: 0,
    },
  ],
  mortgages: [
    {
      id: 'm1',
      code: 'MORT-001',
      purpose: 'Project finance',
      lender: 'Bank A',
      release_condition: 'NOC required',
      mortgage_date: '2026-01-10',
      status: 'active',
      unit_ids: ['u7', 'u8'],
      unit_count: 2,
      unit_scope: 'Selected units',
      investment_id: null,
      legal_risk_id: null,
    },
  ],
  units: UNITS as unknown as Fields[],
})

const renderPage = () =>
  render(
    <ToastProvider>
      <CommercialMortgagePage projectId="p1" />
    </ToastProvider>,
  )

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

describe('Commercial & Mortgage labels', () => {
  it('formats the rate by pricing type', () => {
    expect(rateText('per_sqft', '7500.00')).toBe('₹7,500 / sq ft')
    expect(rateText('flat', '300000')).toBe('₹3,00,000')
    expect(rateText('percent', '2.50')).toBe('2.5%')
  })

  it('reads the unit scope by tower', () => {
    const units = new Map(UNITS.map((u) => [u.id, u]))
    const towers = new Map([
      ['t1', 'Tower A'],
      ['t2', 'Tower B'],
    ])
    expect(unitScope(['u7', 'u8'], units, towers)).toBe('Tower B • 2 units')
    expect(unitScope(['u1', 'u7'], units, towers)).toBe('Tower A, Tower B • 2 units')
  })
})

describe('Commercial & Mortgage page', () => {
  it('shows the KPIs, the status and the commercial rules', async () => {
    server(DATA())
    renderPage()
    expect(await screen.findByText('Developer units')).toBeInTheDocument()
    expect(screen.getByText('60% allocation')).toBeInTheDocument()
    expect(screen.getByText('40% allocation')).toBeInTheDocument()
    expect(screen.getByText('Restricted sale')).toBeInTheDocument()
    expect(screen.getByText('Commercial schedule')).toBeInTheDocument()
    expect(screen.getByText('In progress')).toBeInTheDocument()
    const table = await screen.findByRole('table', { name: 'Commercial configuration' })
    expect(within(table).getByText('Base sale price')).toBeInTheDocument()
    expect(within(table).getByText('₹7,500 / sq ft')).toBeInTheDocument()
    expect(within(table).getByText('₹3,00,000')).toBeInTheDocument()
    expect(within(table).getByText('COM-02')).toBeInTheDocument()
    expect(within(table).getByText('Corner units')).toBeInTheDocument()
    expect(screen.getByText(/Restricted units must be blocked from sales/)).toBeInTheDocument()
  })

  it('adds a charge to the configuration in force, keeping its other charges', async () => {
    const calls = server(DATA())
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /Add charge/ }))
    const drawer = await screen.findByRole('dialog')
    const boxes = within(drawer).getAllByRole('textbox')
    fireEvent.change(boxes[0], { target: { value: 'Covered parking' } })
    fireEvent.change(boxes[2], { target: { value: '250000' } })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save charge' }))
    await waitFor(() =>
      expect(calls.some((c) => c.method === 'PUT' && c.path === '/commercial-rules/c1')).toBe(true),
    )
    const put = calls.find((c) => c.method === 'PUT')?.body as {
      components: { code: string; label: string; rate_or_amount: string }[]
    }
    expect(put.components.map((c) => c.label)).toEqual(['Corner premium', 'Covered parking'])
    expect(put.components[1]).toMatchObject({ code: 'COVERED_PARKING', rate_or_amount: '250000' })
    expect(put.components[0]).not.toHaveProperty('id')
  })

  it('lists the allocations with their units', async () => {
    server(DATA())
    renderPage()
    fireEvent.click(await screen.findByRole('tab', { name: 'Ownership allocation' }))
    const table = await screen.findByRole('table', { name: 'Ownership allocation' })
    const developer = within(table).getByText('ALLOC-001').closest('tr') as HTMLElement
    expect(within(developer).getByText('60%')).toBeInTheDocument()
    expect(within(developer).getByText('6')).toBeInTheDocument()
    expect(within(table).getByText('Under review')).toBeInTheDocument()
  })

  it('shows the mortgage scope by tower and releases its units', async () => {
    const calls = server(DATA())
    renderPage()
    fireEvent.click(await screen.findByRole('tab', { name: 'Mortgage register' }))
    const table = await screen.findByRole('table', { name: 'Mortgage register' })
    await waitFor(() => expect(within(table).getByText('Tower B • 2 units')).toBeInTheDocument())
    expect(within(table).getByText('Project finance')).toBeInTheDocument()
    fireEvent.click(within(table).getByRole('button', { name: 'Release units of MORT-001' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'B-108' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Release 1 unit' }))
    await waitFor(() => expect(calls.some((c) => c.path === '/mortgages/m1/release')).toBe(true))
    const release = calls.find((c) => c.path === '/mortgages/m1/release')
    expect(release?.body).toMatchObject({ unit_ids: ['u7'] })
  })

  it('adds a mortgage with the units picked by tower', async () => {
    const calls = server(DATA())
    renderPage()
    fireEvent.click(await screen.findByRole('tab', { name: 'Mortgage register' }))
    fireEvent.click(await screen.findByRole('button', { name: /Add mortgage/ }))
    const drawer = await screen.findByRole('dialog')
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save mortgage' }))
    expect(await within(drawer).findByText('Select at least one unit.')).toBeInTheDocument()
    expect(within(drawer).getByRole('checkbox', { name: 'B-107 (mortgaged)' })).toBeDisabled()
    const boxes = within(drawer).getAllByRole('textbox')
    fireEvent.change(boxes[0], { target: { value: 'Working capital' } })
    fireEvent.change(boxes[1], { target: { value: 'Bank B' } })
    fireEvent.change(boxes[3], { target: { value: 'Full repayment' } })
    fireEvent.click(within(drawer).getByRole('checkbox', { name: 'Tower A (0/6)' }))
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save mortgage' }))
    await waitFor(() =>
      expect(calls.some((c) => c.method === 'POST' && c.path === '/mortgages')).toBe(true),
    )
    const post = calls.find((c) => c.method === 'POST')?.body as Fields
    expect(post).toMatchObject({ purpose: 'Working capital', lender: 'Bank B', status: 'draft' })
    expect(post.unit_ids).toEqual(['u1', 'u2', 'u3', 'u4', 'u5', 'u6'])
  })
})
