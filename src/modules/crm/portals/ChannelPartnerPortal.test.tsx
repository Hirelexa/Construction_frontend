import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../../app/App'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { resetProject, setProjects } from '../../../shared/project/project'
import { apiError, bodyOf, mockApi } from '../../../test/mockApi'

const ME = {
  id: 'p1',
  partner_code: 'BON001',
  name: 'Ravi Kumar',
  company_name: 'Ravi Realty',
  email: null,
  phone_e164: '+919800000001',
  status: 'active',
  pan_last4: '234F',
  bank: null,
  projects: [{ project_id: 'pr1', project_name: 'Cedar', is_active: true, rate_percent: '2.00' }],
}
const SUMMARY = {
  leads: 12,
  site_visit_leads: 5,
  booked_leads: 2,
  bookings: 2,
  booking_value: '9000000.00',
  commission: [],
  paid_net: '40000.00',
  outstanding_net: '10000.00',
}

beforeEach(() => {
  window.localStorage.clear()
  resetProject()
  startSession(
    {
      id: 'u9',
      name: 'Ravi Kumar',
      email: 'ravi@example.com',
      roleLabel: 'Channel Partner',
      organization: 'Demo Constructions',
      projects: 'All projects',
      permissions: ['partners:portal'],
      modules: ['crm'],
      modulePermissions: { crm: ['partners:portal'], hrms: [] },
      moduleRoles: { crm: 'Channel Partner' },
    },
    'test-access-token',
    900,
  )
})

function renderAt(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

describe('Channel Partner portal', () => {
  it('shows the partner their own figures and no staff navigation', async () => {
    mockApi({
      '/partner-portal/me': { body: ME },
      '/partner-portal/summary': { body: SUMMARY },
    })
    renderAt('/crm/partner/home')
    expect(await screen.findByText('Welcome, Ravi Kumar')).toBeInTheDocument()
    expect(await screen.findByText('12')).toBeInTheDocument()
    expect(screen.getByText('₹40,000')).toBeInTheDocument()
    expect(screen.getByText('₹10,000 still to be paid')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'My leads' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Partners' })).not.toBeInTheDocument()
  })

  it('keeps a partner in the portal although they belong to no project, and shows no HRMS', async () => {
    setProjects([])
    mockApi({
      '/partner-portal/me': { body: ME },
      '/partner-portal/summary': { body: SUMMARY },
    })
    renderAt('/crm/partner/home')
    expect(await screen.findByText('Welcome, Ravi Kumar')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/crm/partner/home')
    expect(screen.getByRole('link', { name: 'CRM' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'HRMS' })).not.toBeInTheDocument()
  })

  it('lists leads with the phone number masked', async () => {
    mockApi({
      '/partner-portal/leads?limit=20&offset=0': {
        body: {
          items: [
            {
              id: 'l1',
              lead_number: 1,
              name: 'Asha Menon',
              phone_masked: '••••••4321',
              project_id: 'pr1',
              project_name: 'Cedar',
              stage: 'Visited',
              site_visit_count: 1,
              booked: false,
              created_at: '2026-12-01T10:00:00Z',
            },
          ],
          total: 1,
          limit: 20,
          offset: 0,
        },
      },
    })
    renderAt('/crm/partner/leads')
    expect(await screen.findByText('Asha Menon')).toBeInTheDocument()
    expect(screen.getByText('••••••4321')).toBeInTheDocument()
  })

  it('explains when the login is not linked to a partner yet', async () => {
    mockApi({
      '/partner-portal/me': { status: 403, body: apiError('forbidden', 'Not linked.') },
      '/partner-portal/summary': { status: 403, body: apiError('forbidden', 'Not linked.') },
    })
    renderAt('/crm/partner/home')
    expect(await screen.findByText('Your login is not linked to a partner yet')).toBeInTheDocument()
  })

  it('shows the stage a partner is told, not an internal status', async () => {
    mockApi({
      '/partner-portal/leads?limit=20&offset=0': {
        body: {
          items: [
            {
              id: 'l1',
              lead_number: 1,
              name: 'Asha Menon',
              phone_masked: '••••••4321',
              project_id: 'pr1',
              project_name: 'Cedar',
              stage: 'Rejected',
              site_visit_count: 0,
              booked: false,
              created_at: '2026-12-01T10:00:00Z',
            },
          ],
          total: 1,
          limit: 20,
          offset: 0,
        },
      },
    })
    renderAt('/crm/partner/leads')
    expect(await screen.findByText('Rejected')).toBeInTheDocument()
  })

  it('registers a lead and says when the customer is already registered', async () => {
    let attempt = 0
    const { calls } = mockApi({
      '/partner-portal/me': { body: ME },
      '/partner-portal/leads?limit=20&offset=0': {
        body: { items: [], total: 0, limit: 20, offset: 0 },
      },
      '/partner-portal/summary': { body: SUMMARY },
      '/partner-portal/leads': () =>
        ++attempt === 1
          ? { status: 409, body: apiError('conflict', 'This customer is already registered.') }
          : { status: 201, body: { lead_number: 'LD-000007' } },
    })
    renderAt('/crm/partner/leads')
    fireEvent.click(await screen.findByRole('button', { name: 'Register a lead' }))
    fireEvent.change(await screen.findByLabelText(/Customer name/), {
      target: { value: 'Asha Menon' },
    })
    fireEvent.change(screen.getByLabelText(/Phone number/), { target: { value: '+919812345678' } })
    // One empanelled project is chosen for them.
    fireEvent.click(screen.getByRole('button', { name: 'Register' }))
    expect(await screen.findByText('This customer is already registered.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Register' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const posts = calls.filter((c) => c.init.method === 'POST')
    expect(posts).toHaveLength(2)
    expect(bodyOf(posts[1])).toEqual({
      project_id: 'pr1',
      name: 'Asha Menon',
      phone: '+919812345678',
    })
  })

  it('shows the projects with the units open to book', async () => {
    mockApi({
      '/partner-portal/projects': {
        body: [
          {
            project_id: 'pr1',
            project_name: 'Cedar',
            available: 4,
            released: 10,
            unit_types: [{ unit_type: '2 BHK', available: 4, released: 10 }],
          },
        ],
      },
    })
    renderAt('/crm/partner/projects')
    expect(await screen.findByText('4 of 10 units open to book')).toBeInTheDocument()
    expect(screen.getByText('2 BHK: 4 open')).toBeInTheDocument()
  })
})
