import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { endSession, startSession } from '../../shared/auth/session'
import { resetProject, setProjects } from '../../shared/project/project'
import { bodyOf, mockApi } from '../../test/mockApi'
import SearchSelect from './SearchSelect'

const page = <T,>(items: T[]) => ({ items, total: items.length, limit: 100, offset: 0 })
const worker = (id: string, code: string, name: string, mobile: string | null = null) => ({
  id,
  worker_code: code,
  contractor_id: 'c1',
  full_name: name,
  trade_id: 't1',
  custom_trade_name: null,
  mobile,
  skill_level: 'skilled',
  status: 'active',
  compliance_status: 'compliant',
  id_type: null,
  id_last4: null,
  created_at: '2026-12-10T08:00:00Z',
})
const WORKERS = [
  worker('w1', 'W-000013', 'Farhan Ali', '+919100000016'),
  worker('w2', 'W-000012', 'Kiran Patil', '+919100000015'),
  worker('w3', 'W-000001', 'Ravi Kumar'),
]

function Picker() {
  const [value, setValue] = useState('')
  return (
    <>
      <SearchSelect
        ariaLabel="Worker"
        value={value}
        onChange={setValue}
        options={[
          { value: 'a', label: 'W-000013 · Farhan Ali', hint: 'Helper · Test Labour Co' },
          { value: 'b', label: 'W-000012 · Kiran Patil', hint: 'Mason · Test Labour Co' },
          { value: 'c', label: 'W-000001 · Ravi Kumar', hint: 'Mason · Apex' },
        ]}
      />
      <output>{value}</output>
    </>
  )
}

describe('SearchSelect', () => {
  it('narrows the list as you type and picks by click or keyboard', () => {
    render(<Picker />)
    const box = screen.getByRole('combobox', { name: 'Worker' })
    fireEvent.focus(box)
    expect(screen.getAllByRole('option')).toHaveLength(3)
    fireEvent.change(box, { target: { value: 'mason' } })
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([
      'W-000012 · Kiran PatilMason · Test Labour Co',
      'W-000001 · Ravi KumarMason · Apex',
    ])
    fireEvent.keyDown(box, { key: 'ArrowDown' })
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(screen.getByRole('status')).toHaveTextContent('c')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(box).toHaveValue('W-000001 · Ravi Kumar')

    fireEvent.focus(box)
    fireEvent.change(box, { target: { value: 'nobody' } })
    expect(screen.getByText('No matches')).toBeInTheDocument()
    fireEvent.keyDown(box, { key: 'Escape' })
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()

    fireEvent.focus(box)
    fireEvent.change(box, { target: { value: 'farhan' } })
    fireEvent.mouseDown(screen.getByRole('option', { name: /Farhan Ali/ }))
    expect(screen.getByRole('status')).toHaveTextContent('a')
    fireEvent.focus(box)
    fireEvent.keyDown(box, { key: 'ArrowUp' })
    fireEvent.mouseDown(document.body)
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })
})

describe('finding workers on the Workers tab and when allocating', () => {
  beforeEach(() => {
    endSession()
    setProjects([{ id: 'p1', name: 'Cedar', subtitle: 'Pune' }])
    resetProject()
    const permissions = ['hrms:view', 'hrms:worker_verify', 'hrms:allocation_manage']
    startSession(
      {
        id: 'u1',
        name: 'Ada Admin',
        email: 'ada@acme.test',
        organization: 'Acme Builders',
        roleLabel: 'HR Manager',
        projects: 'All projects',
        permissions,
        modules: ['hrms'],
        modulePermissions: { crm: [], hrms: permissions },
      },
      'tok',
      600,
    )
  })
  afterEach(() => {
    endSession()
    setProjects([])
    resetProject()
    vi.unstubAllGlobals()
  })

  const routes = () => ({
    '/projects?limit=20&offset=0': {
      body: page([{ id: 'p1', code: 'CED', name: 'Cedar', city: 'Pune', status: 'active' }]),
    },
    '/hrms/workforce/workers?limit=20&offset=0': { body: page(WORKERS) },
    '/hrms/workforce/workers?q=9100000016&limit=20&offset=0': { body: page([WORKERS[0]]) },
    '/hrms/workforce/workers?q=zzz&limit=20&offset=0': { body: page([]) },
    '/hrms/workforce/work-orders?limit=20&offset=0': {
      body: page([
        {
          id: 'o1',
          work_order_no: 'WO-001',
          contractor_id: 'c1',
          project_id: 'p1',
          package: null,
          scope: null,
          authorised_manpower: 5,
          start_date: '2026-11-01',
          end_date: null,
          max_overtime_hours_per_day: '4.0',
          status: 'active',
          allocated: 0,
          balance: 5,
        },
      ]),
    },
    '/hrms/workforce/allocations?limit=20&offset=0': { body: page([]) },
    '/hrms/workforce/allocations': { status: 201, body: { id: 'a1' } },
    '/hrms/workforce/trades?limit=20&offset=0': {
      body: page([{ id: 't1', code: 'MASON', name: 'Mason', status: 'active' }]),
    },
    // The workforce page's contractor pick-list (scoped for site managers).
    '/hrms/workforce/contractors?limit=20&offset=0': {
      body: page([{ id: 'c1', name: 'Test Labour Co', trade: 'Masonry', status: 'active' }]),
    },
    '/hrms/labour/contractors?limit=20&offset=0': {
      body: page([{ id: 'c1', name: 'Test Labour Co', trade: 'Masonry', status: 'active' }]),
    },
    '/hrms/work-sites': {
      body: [
        { id: 's1', project_id: 'p1', project_name: 'Cedar', name: 'Main Gate', is_active: true },
      ],
    },
    '/hrms/workforce/inbox-counts': {
      body: { workers_to_verify: 0, muster_rolls_to_verify: 0, documents_expiring: 0 },
    },
  })

  it('searches the Workers tab by mobile and says when nothing matches', async () => {
    mockApi(routes())
    window.history.pushState({}, '', '/hrms/workforce')
    render(
      <AppProviders>
        <App />
      </AppProviders>,
    )
    const table = await screen.findByRole('table')
    expect(within(table).getByText('Kiran Patil')).toBeInTheDocument()
    const search = screen.getByLabelText('Search workers')
    fireEvent.change(search, { target: { value: ' 9100000016 ' } })
    expect(await screen.findByText('1 worker found')).toBeInTheDocument()
    expect(within(screen.getByRole('table')).queryByText('Kiran Patil')).not.toBeInTheDocument()
    expect(within(screen.getByRole('table')).getByText('Farhan Ali')).toBeInTheDocument()
    fireEvent.change(search, { target: { value: 'zzz' } })
    expect(await screen.findByText('No workers match')).toBeInTheDocument()
    fireEvent.change(search, { target: { value: '' } })
    await waitFor(() =>
      expect(within(screen.getByRole('table')).getByText('Kiran Patil')).toBeInTheDocument(),
    )
  })

  it('finds the worker to allocate by typing', async () => {
    const { calls } = mockApi(routes())
    window.history.pushState({}, '', '/hrms/workforce')
    render(
      <AppProviders>
        <App />
      </AppProviders>,
    )
    await screen.findByRole('table')
    fireEvent.click(screen.getByRole('button', { name: /Allocate worker/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Allocate worker' })
    const picker = within(dialog).getByRole('combobox', { name: 'Allocate worker' })
    expect(within(dialog).getByRole('button', { name: 'Allocate' })).toBeDisabled()
    fireEvent.focus(picker)
    fireEvent.change(picker, { target: { value: 'kiran' } })
    const option = within(dialog).getByRole('option', { name: /Kiran Patil/ })
    expect(option).toHaveTextContent('Mason · Test Labour Co · +91 91000 00015')
    fireEvent.mouseDown(option)
    fireEvent.change(within(dialog).getByLabelText('Allocate to work site'), {
      target: { value: 's1' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Allocate' }))
    await waitFor(() =>
      expect(
        calls.filter((c) => c.init.method === 'POST' && c.url.endsWith('/allocations')),
      ).toHaveLength(1),
    )
    expect(
      bodyOf(calls.filter((c) => c.init.method === 'POST' && c.url.endsWith('/allocations'))[0]),
    ).toMatchObject({ worker_id: 'w2', work_order_id: 'o1', work_site_id: 's1' })
  })

  it('searches the Work orders and Allocations tabs', async () => {
    const routes2 = {
      ...routes(),
      '/hrms/workforce/allocations?limit=20&offset=0': {
        body: page([
          {
            id: 'a1',
            worker_id: 'w1',
            work_order_id: 'o1',
            work_site_id: 's1',
            start_date: '2026-12-01',
            end_date: null,
            status: 'active',
          },
          {
            id: 'a2',
            worker_id: 'w2',
            work_order_id: 'o1',
            work_site_id: null,
            start_date: '2026-12-02',
            end_date: null,
            status: 'active',
          },
        ]),
      },
    }
    mockApi(routes2)
    window.history.pushState({}, '', '/hrms/workforce')
    render(
      <AppProviders>
        <App />
      </AppProviders>,
    )
    await screen.findByRole('table')

    fireEvent.click(screen.getByRole('tab', { name: /Work orders/ }))
    const orders = await screen.findByLabelText('Search work orders')
    fireEvent.change(orders, { target: { value: 'test labour' } })
    expect(screen.getByText('1 work order found')).toBeInTheDocument()
    fireEvent.change(orders, { target: { value: 'WO-999' } })
    expect(screen.getByText('No work orders match')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: /Allocations/ }))
    const allocations = await screen.findByLabelText('Search allocations')
    expect(within(screen.getByRole('table')).getByText('Kiran Patil')).toBeInTheDocument()
    fireEvent.change(allocations, { target: { value: 'main gate' } })
    expect(screen.getByText('1 allocation found')).toBeInTheDocument()
    expect(within(screen.getByRole('table')).getByText('Farhan Ali')).toBeInTheDocument()
    expect(within(screen.getByRole('table')).queryByText('Kiran Patil')).not.toBeInTheDocument()
    fireEvent.change(allocations, { target: { value: '91000 00015' } })
    expect(within(screen.getByRole('table')).getByText('Kiran Patil')).toBeInTheDocument()
    fireEvent.change(allocations, { target: { value: 'zzz' } })
    expect(screen.getByText('No allocations match')).toBeInTheDocument()
  })
})
