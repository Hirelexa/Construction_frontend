import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@shared/components'
import { startSession } from '@shared/auth/session'
import type { Row } from '@modules/admin/foundation/foundationApi'
import CostCodesFinancePage from './CostCodesFinancePage'

type Call = { method: string; path: string; query: URLSearchParams; body: unknown }

const code = (id: string, c: string, name: string, extra: Record<string, unknown> = {}): Row => ({
  id,
  code: c,
  name,
  parent_id: null,
  parent_code: null,
  cost_type: 'direct',
  gl_account_code: `GL-${c}`,
  expense_head_id: null,
  budget_category: null,
  cost_center: 'FERN-01',
  eligible_for_boq: true,
  eligible_for_procurement: true,
  description: null,
  is_active: true,
  sort_order: 0,
  mapping_status: 'mapped',
  ...extra,
})

const STANDARD = (): Row[] => [
  code('c1', '4000', 'Civil construction'),
  code('c2', '4100', 'Earthwork', { parent_id: 'c1', parent_code: '4000' }),
  code('c3', '8000', 'Indirect & overheads', {
    cost_type: 'indirect',
    gl_account_code: null,
    mapping_status: 'pending',
  }),
]

function server(data: Record<string, Row[]>, seeded: Row[] = STANDARD()) {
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

      if (path === '/projects/p1/planning-summary') {
        const records = data['cost-codes'].length + data['finance-configurations'].length
        const status = records ? 'in_progress' : 'not_started'
        const page = { status, records }
        return send(200, {
          property_inventory: page,
          construction_planning: page,
          feasibility_budget: page,
          cost_codes_finance: page,
          commercial_mortgage: page,
        })
      }
      if (path === '/projects/p1/general')
        return send(200, {
          id: 'p1',
          project_number: 1,
          code: 'FERN-01',
          name: 'Fern',
          missing: [],
        })
      if (path === '/projects/p1/expense-heads')
        return send(200, [
          { id: 'h1', name: 'Site expenses', kind: 'expense', is_system: false, is_active: true },
        ])
      if (path === '/projects/p1/cost-codes/seed-standard') {
        data['cost-codes'].push(...seeded)
        return send(200, { created: seeded.length, skipped: 0 })
      }

      const m = /^\/projects\/p1\/([a-z-]+)(?:\/(\w+))?$/.exec(path)
      const rows = m ? data[m[1]] : undefined
      if (!m || !rows) throw new Error(`Unexpected request: ${method} ${url.pathname}`)
      if (method === 'POST') {
        const row = {
          id: `new${rows.length}`,
          code: 'FC-009',
          ...(body as Record<string, unknown>),
        }
        rows.push(row)
        return send(201, row)
      }
      if (method === 'PUT') return send(200, { id: m[2], ...(body as Record<string, unknown>) })
      if (method === 'DELETE') return send(204, null)

      const q = (url.searchParams.get('q') ?? '').toLowerCase()
      const limit = Number(url.searchParams.get('limit') ?? 10)
      const offset = Number(url.searchParams.get('offset') ?? 0)
      const found = rows.filter((r) => !q || JSON.stringify(r).toLowerCase().includes(q))
      return send(200, {
        items: found.slice(offset, offset + limit),
        total: found.length,
        limit,
        offset,
      })
    }),
  )
  return calls
}

function renderPage() {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <CostCodesFinancePage projectId="p1" />
      </ToastProvider>
    </MemoryRouter>,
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
      permissions: ['roles:manage'],
    },
    'admin-token',
    900,
  )
})

describe('Cost Codes & Finance', () => {
  it('shows the figures and the hierarchy with parent, type, mapping and status', async () => {
    server({ 'cost-codes': STANDARD(), 'finance-configurations': [] })
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Cost Codes & Finance' })).toBeVisible()
    const table = await screen.findByRole('table', { name: 'Cost code hierarchy' })
    await waitFor(() => expect(screen.getByText('Project hierarchy')).toBeInTheDocument())
    for (const caption of ['Standard cost heads', 'Finance / BOQ', 'Awaiting mapping'])
      expect(screen.getByText(caption)).toBeInTheDocument()

    const earthwork = within(table)
      .getByText(/↳ 4100/)
      .closest('tr') as HTMLElement
    expect(within(earthwork).getByText('4000')).toBeInTheDocument()
    expect(within(earthwork).getByText('GL-4100')).toBeInTheDocument()
    expect(within(earthwork).getByText('Mapped')).toBeInTheDocument()

    const overheads = within(table).getByText('8000').closest('tr') as HTMLElement
    expect(within(overheads).getByText('—')).toBeInTheDocument()
    expect(within(overheads).getByText('Indirect')).toBeInTheDocument()
    expect(within(overheads).getByText('Not mapped')).toBeInTheDocument()
    expect(within(overheads).getByText('Pending')).toBeInTheDocument()
    expect(screen.getByText(/connects BOQ, procurement, budget/)).toBeInTheDocument()
  })

  it('loads the standard cost codes from the empty state', async () => {
    const data: Record<string, Row[]> = { 'cost-codes': [], 'finance-configurations': [] }
    const calls = server(data)
    renderPage()

    fireEvent.click(await screen.findByRole('button', { name: 'Load standard cost codes' }))
    await screen.findByText('3 standard cost codes loaded')
    expect(
      calls.filter(
        (c) => c.method === 'POST' && c.path === '/projects/p1/cost-codes/seed-standard',
      ),
    ).toHaveLength(1)
    expect(await screen.findByRole('table', { name: 'Cost code hierarchy' })).toBeVisible()
  })

  it('adds a cost code under a parent with the drawer fields, booleans as yes/no', async () => {
    const calls = server({ 'cost-codes': STANDARD(), 'finance-configurations': [] })
    renderPage()
    await screen.findByRole('table', { name: 'Cost code hierarchy' })
    // Wait for the expense heads, so the drawer offers them.
    await waitFor(() =>
      expect(calls.some((c) => c.path === '/projects/p1/expense-heads')).toBe(true),
    )

    fireEvent.click(screen.getByRole('button', { name: /Add cost code/ }))
    const drawer = await screen.findByRole('dialog')
    const box = (label: string) =>
      within(drawer)
        .getByText(label, { selector: 'label, label *' })
        .closest('div')
        ?.querySelector('input, select, textarea') as HTMLInputElement
    fireEvent.change(box('Cost code'), { target: { value: '4500' } })
    fireEvent.change(box('Name'), { target: { value: 'Waterproofing' } })
    fireEvent.change(box('Parent code'), { target: { value: '4000 • Civil construction' } })
    fireEvent.change(box('Eligible for procurement'), { target: { value: 'No' } })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save cost code' }))

    await waitFor(() =>
      expect(calls.some((c) => c.method === 'POST' && c.path === '/projects/p1/cost-codes')).toBe(
        true,
      ),
    )
    const post = calls.find((c) => c.method === 'POST' && c.path === '/projects/p1/cost-codes')
    expect(post?.body).toMatchObject({
      code: '4500',
      name: 'Waterproofing',
      parent_id: 'c1',
      cost_type: 'direct',
      cost_center: 'FERN-01',
      eligible_for_boq: 'true',
      eligible_for_procurement: 'false',
      is_active: 'true',
      gl_account_code: null,
      expense_head_id: null,
    })
  })

  it('lists the finance configuration with its number, scope, owner and status', async () => {
    server({
      'cost-codes': STANDARD(),
      'finance-configurations': [
        {
          id: 'f1',
          code: 'FC-001',
          number: 1,
          key: 'currency',
          label: 'Currency',
          value: 'INR',
          scope: 'company',
          owner: 'Finance Manager',
          effective_date: '2026-04-01',
          remarks: null,
          status: 'approved',
        },
      ],
    })
    renderPage()
    fireEvent.click(await screen.findByRole('tab', { name: 'Finance configuration' }))
    const table = await screen.findByRole('table', { name: 'Finance configuration' })
    const row = within(table).getByText('Currency').closest('tr') as HTMLElement
    for (const text of ['FC-001', 'INR', 'Company', 'Finance Manager', 'Approved'])
      expect(within(row).getByText(text)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Load standard cost codes' })).toBeNull()
  })
})
