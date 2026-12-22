import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { endSession, startSession } from '../../shared/auth/session'
import { resetProject, setProjects } from '../../shared/project/project'
import { mockApi, type Call } from '../../test/mockApi'

function renderAt(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

function signIn(permissions: string[]) {
  startSession(
    {
      id: 'u1',
      name: 'Ada Admin',
      email: 'ada@acme.test',
      organization: 'Acme Builders',
      roleLabel: 'Administrator',
      projects: 'All projects',
      permissions,
    },
    'tok',
    600,
  )
}

const page = <T,>(items: T[]) => ({ items, total: items.length, limit: 100, offset: 0 })
const PROJECTS = page([{ id: 'p1', code: 'CED', name: 'Cedar', city: 'Pune', status: 'active' }])
const sent = (calls: Call[], suffix: string, method: string) =>
  calls.filter((c) => c.url.endsWith(suffix) && (c.init.method ?? 'GET') === method)

const invoice = (status: string) => ({
  id: 'i1',
  invoice_no: 'INV-7',
  contractor_id: 'c1',
  work_order_id: 'o1',
  period_start: '2026-12-01',
  period_end: '2026-12-07',
  amount: '10000.00',
  tax: '0.00',
  retention: '0.00',
  deductions: '0.00',
  net_amount: '10000.00',
  status,
  decision_note: null,
  documents: [],
  created_at: '2026-12-08T00:00:00Z',
  muster_roll_ids: ['m1'],
  paid_amount: '0.00',
  balance: '10000.00',
})

describe('Contractor billing', () => {
  beforeEach(() => {
    endSession()
    setProjects([{ id: 'p1', name: 'Cedar', subtitle: 'Pune' }])
    resetProject()
    window.localStorage.clear()
  })
  afterEach(() => {
    endSession()
    setProjects([])
    resetProject()
    window.localStorage.clear()
  })

  it('offers only the next check to the person who holds it', async () => {
    signIn(['hrms:invoice_verify_records'])
    const { calls } = mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      '/hrms/invoices?limit=20&offset=0': { body: page([invoice('manpower_verified')]) },
      '/hrms/workforce/work-orders?limit=20&offset=0': { body: page([]) },
      '/hrms/invoices/i1/verify-records': { body: invoice('records_verified') },
    })

    renderAt('/hrms/billing')
    expect(await screen.findByText('INV-7')).toBeInTheDocument()
    expect(screen.getAllByText('₹10,000').length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Verify manpower' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Record payment' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Verify records' }))
    await waitFor(() =>
      expect(sent(calls, '/hrms/invoices/i1/verify-records', 'POST')).toHaveLength(1),
    )
  })

  it('has no billing page for someone without a billing permission', async () => {
    signIn(['hrms:view'])
    mockApi({ '/projects?limit=20&offset=0': { body: PROJECTS } })
    renderAt('/hrms/billing')
    expect(
      await screen.findByText('You do not have access to contractor billing'),
    ).toBeInTheDocument()
  })
})
