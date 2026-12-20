import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { BrowserRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@shared/components'
import { startSession } from '../../../../shared/auth/session'
import PropertyInventoryPage from './PropertyInventoryPage'
import { cellKind, floorsOf, validationText } from './inventoryLogic'
import type { GridUnit } from './inventoryApi'

type Call = { method: string; path: string; query: URLSearchParams; body: unknown }

const unit = (n: string, floor: number, position: number, extra: Partial<GridUnit> = {}) => ({
  id: `u-${n}`,
  number: n,
  tower_id: 't1',
  unit_type_id: 'ut1',
  floor,
  position,
  facing: 'east',
  status: 'open',
  saleable_area: '1250.00',
  price: '0',
  allocation: 'developer',
  is_mortgaged: false,
  inventory_number: position + floor * 10,
  ...extra,
})

const GRID = [
  unit('A-0101', 1, 1),
  unit('A-0102', 1, 2, { allocation: 'landowner' }),
  unit('A-0201', 2, 1, { is_mortgaged: true, allocation: 'landowner' }),
  unit('A-0202', 2, 2, { status: 'booked', is_mortgaged: true }),
]

const full = (g: ReturnType<typeof unit>) => ({
  ...g,
  tower_name: 'A',
  unit_type_name: '2 BHK',
  carpet_area: '920.00',
  version: 3,
  plan_reference: 'AR-A-201',
  baseline_version: 'V1.0',
  parking_label: 'P1 · 12',
  construction_status: 'in_progress',
  mortgage_state: g.is_mortgaged ? 'mortgaged' : 'clear',
  sales_state: g.status === 'booked' ? 'booked' : 'available',
})

const BATCH = {
  id: 'b1',
  number: 1,
  code: 'GEN-001',
  scope_label: 'Towers A & B',
  tower_ids: ['t1'],
  floor_from: null,
  floor_to: null,
  source_baseline: 'AREA-v1',
  configuration_version: 'UC-v1',
  baseline_version: 'V1.0',
  unit_count: 160,
  pending_checks: 2,
  validation_result: [],
  validated_at: '2026-12-01T00:00:00Z',
  validation_notes: null,
  status: 'under_review',
}

function server() {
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
      const path = url.pathname.replace('/api/v1', '')
      const body = init.body ? (JSON.parse(String(init.body)) as unknown) : undefined
      calls.push({ method, path, query: url.searchParams, body })
      const page = (items: unknown[]) =>
        send(200, { items, total: items.length, limit: 10, offset: 0 })
      switch (`${method} ${path}`) {
        case 'GET /projects/p1/structure':
          return send(200, {
            towers: [
              { id: 't1', name: 'A', floors: 2, kind: 'tower', sort_order: 1 },
              { id: 'pk', name: 'Parking', floors: 1, kind: 'parking', sort_order: 2 },
            ],
            unit_types: [],
          })
        case 'GET /projects/p1/planning-summary':
          return send(200, { property_inventory: { status: 'in_progress', records: 5 } })
        case 'GET /projects/p1/units/stats':
          return send(200, {
            group_by: 'allocation',
            total: 274,
            rows: [
              { key: 'developer', label: 'Developer', count: 164 },
              { key: 'landowner', label: 'Landowner', count: 110 },
            ],
          })
        case 'GET /projects/p1/ownership-allocations':
          return page([
            { owner_type: 'developer', share_percent: '60.00', status: 'approved' },
            { owner_type: 'landowner', share_percent: '40.00', status: 'approved' },
          ])
        case 'GET /projects/p1/units':
          if (url.searchParams.get('mortgaged') === 'true')
            return send(200, { items: [], total: 18, limit: 1, offset: 0 })
          if (url.searchParams.get('view') === 'grid') return page(GRID)
          return page(GRID.map(full))
        case 'GET /projects/p1/units/u-A-0201':
          return send(200, full(GRID[2]))
        case 'PATCH /projects/p1/units/u-A-0101':
          return send(200, { ...full(GRID[0]), ...(body as object) })
        case 'GET /projects/p1/inventory-batches':
          return page([BATCH])
        case 'POST /projects/p1/inventory-batches/b1/validate':
          return send(200, {
            ...BATCH,
            pending_checks: 0,
            validation_result: [{ check: 'units_present', passed: true, detail: '160 unit(s)' }],
          })
      }
      throw new Error(`Unexpected request: ${method} ${url.pathname}${url.search}`)
    }),
  )
  return calls
}

function renderPage() {
  return render(
    <BrowserRouter>
      <ToastProvider>
        <PropertyInventoryPage projectId="p1" />
      </ToastProvider>
    </BrowserRouter>,
  )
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
      permissions: ['roles:manage', 'inventory:view', 'inventory:manage'],
    },
    'admin-token',
    900,
  )
})

describe('Property Inventory: the matrix rules', () => {
  it('colours a cell booked > mortgage > landowner > developer', () => {
    const g = (extra: Partial<GridUnit>) =>
      cellKind({ status: 'open', is_mortgaged: false, allocation: 'developer', ...extra })
    expect(g({ status: 'registered', is_mortgaged: true })).toBe('booked')
    expect(g({ is_mortgaged: true, allocation: 'landowner' })).toBe('mortgage')
    expect(g({ allocation: 'landowner' })).toBe('landowner')
    expect(g({ allocation: null })).toBe('developer')
  })

  it('orders floors top to bottom and units by position', () => {
    const rows = floorsOf([GRID[1], GRID[3], GRID[0], GRID[2]] as GridUnit[])
    expect(rows.map(([f]) => f)).toEqual([2, 1])
    expect(rows[1][1].map((u) => u.number)).toEqual(['A-0101', 'A-0102'])
  })

  it('says how many checks are pending', () => {
    expect(validationText({ validated_at: null, pending_checks: 0 })).toBe('Not validated')
    expect(validationText({ validated_at: 'x', pending_checks: 0 })).toBe('Validated')
    expect(validationText({ validated_at: 'x', pending_checks: 2 })).toBe('2 checks pending')
  })
})

describe('Property Inventory page', () => {
  it('shows the figures, the matrix of the first tower and the note', async () => {
    const calls = server()
    renderPage()
    expect(await screen.findByText('274')).toBeInTheDocument()
    expect(screen.getByText('164')).toBeInTheDocument()
    expect(screen.getByText('60% indicative')).toBeInTheDocument()
    expect(screen.getByText('40% indicative')).toBeInTheDocument()
    expect(screen.getByText('18')).toBeInTheDocument()
    expect(screen.getByText('Sales restrictions')).toBeInTheDocument()
    expect(screen.getAllByText('In progress').length).toBeGreaterThan(0)
    expect(screen.getByText('Tower A · Unit availability matrix')).toBeInTheDocument()
    const grid = await screen.findByRole('grid', { name: 'Tower A units' })
    const rows = within(grid).getAllByRole('row')
    expect(rows[0]).toHaveTextContent('Floor 02')
    expect(within(grid).getByRole('gridcell', { name: /A-0202, Booked/ })).toBeInTheDocument()
    expect(
      within(grid).getByRole('gridcell', { name: /A-0201, Mortgage restriction/ }),
    ).toBeInTheDocument()
    expect(within(grid).getByRole('gridcell', { name: /A-0102, Landowner/ })).toBeInTheDocument()
    expect(
      within(grid).getByRole('gridcell', { name: /A-0101, Developer available/ }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/One property inventory should serve Project Setup and CRM/),
    ).toBeInTheDocument()
    // Only residential towers are counted and drawn.
    const stats = calls.find((c) => c.path === '/projects/p1/units/stats')
    expect(stats?.query.getAll('tower_id')).toEqual(['t1'])
    const gridCall = calls.find(
      (c) => c.query.get('view') === 'grid' && c.query.get('limit') === '1000',
    )
    expect(gridCall?.query.get('tower_id')).toBe('t1')
  })

  it('opens a read-only drawer for a cell', async () => {
    server()
    renderPage()
    fireEvent.click(await screen.findByRole('gridcell', { name: /A-0201/ }))
    const drawer = await screen.findByRole('dialog')
    expect(within(drawer).getByText('Unit A-0201')).toBeInTheDocument()
    await within(drawer).findByText('Mortgaged')
    expect(within(drawer).getByText('In progress')).toBeInTheDocument()
    expect(within(drawer).getByText('Landowner')).toBeInTheDocument()
    expect(within(drawer).queryByRole('button', { name: 'Save changes' })).toBeNull()
  })

  it('lists units and saves ownership with the version that was read', async () => {
    const calls = server()
    renderPage()
    const table = await screen.findByRole('table', { name: 'Property register' })
    expect(within(table).getByText('UNIT-011')).toBeInTheDocument()
    expect(within(table).getAllByText('A / 01').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'View or edit unit A-0101' }))
    const drawer = await screen.findByRole('dialog')
    expect(within(drawer).getByText('V1.0')).toBeInTheDocument()
    expect(within(drawer).getByText('P1 · 12')).toBeInTheDocument()
    fireEvent.change(within(drawer).getByLabelText('Ownership'), { target: { value: 'Landowner' } })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save changes' }))
    await waitFor(() =>
      expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({
        version: 3,
        allocation: 'landowner',
      }),
    )
  })

  it('filters the register by sales status', async () => {
    const calls = server()
    renderPage()
    await screen.findByRole('table', { name: 'Property register' })
    fireEvent.change(screen.getByLabelText('Filter by sales'), { target: { value: 'Booked' } })
    await waitFor(() =>
      expect(
        calls.some(
          (c) => c.query.get('view') === 'full' && c.query.get('sales_state') === 'booked',
        ),
      ).toBe(true),
    )
  })

  it('lists generation batches and runs validation', async () => {
    const calls = server()
    renderPage()
    fireEvent.click(await screen.findByRole('tab', { name: 'Generation & validation' }))
    const table = await screen.findByRole('table', { name: 'Generation & validation' })
    expect(within(table).getByText('GEN-001')).toBeInTheDocument()
    expect(within(table).getByText('2 checks pending')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'View or edit batch GEN-001' }))
    const drawer = await screen.findByRole('dialog')
    fireEvent.click(within(drawer).getByRole('button', { name: 'Run validation' }))
    await within(drawer).findByText('160 unit(s)')
    expect(calls.some((c) => c.method === 'POST' && c.path.endsWith('/validate'))).toBe(true)
  })
})
