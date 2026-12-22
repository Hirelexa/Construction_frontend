import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../../app/App'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { resetProject } from '../../../shared/project/project'
import { mockApi } from '../../../test/mockApi'
import { resetDb } from '../sales/store'

const ME = '11111111-1111-4111-8111-111111111111'
const P = '/projects/pid'

/** 25 leads: every fifth is qualified, the first three are mine, the first two are due a follow-up. */
const LEADS = Array.from({ length: 25 }, (_, i) => ({
  id: `22222222-2222-4222-8222-2222222222${String(i).padStart(2, '0')}`,
  lead_number: `LD-${String(i + 1).padStart(6, '0')}`,
  first_name: `Person${i + 1}`,
  last_name: 'Rao',
  email: `person${i + 1}@example.com`,
  phone: `+9198765001${String(i).padStart(2, '0')}`,
  status: i < 10 ? 'Not Contacted' : 'Active',
  qualification_status: i % 5 === 0 ? 'Qualified' : 'Qualification Pending',
  rating: i === 0 ? 'Booked' : null,
  source_name: i === 24 ? 'Hoardings' : 'Google Ads',
  sub_source_name: null,
  campaign: null,
  owner_id: i < 3 ? ME : null,
  owner_name: i < 3 ? 'Praveena K' : null,
  next_follow_up_at: i < 2 ? '2026-01-05T05:00:00Z' : null,
  site_visit_count: 0,
  labels: [],
  duplicate_count: 0,
  is_favourite: false,
  created_at: '2026-11-20T05:00:00Z',
  activity_at: '2026-11-20T05:00:00Z',
}))

type Routes = NonNullable<Parameters<typeof mockApi>[0]>
const routes = (over: Routes = {}): Routes => ({
  '/projects?limit=20&offset=0': {
    body: { items: [{ id: 'pid', name: 'Cedar' }], total: 1, limit: 100, offset: 0 },
  },
  '/auth/me': { body: { id: ME, name: 'Praveena K' } },
  '/admin/users?limit=20&offset=0': { body: { items: [{ id: ME, name: 'Praveena K' }] } },
  [`${P}/leads?limit=20`]: { body: { items: LEADS.slice(0, 20), next_cursor: 'page2' } },
  [`${P}/leads?limit=20&cursor=page2`]: { body: { items: LEADS.slice(20), next_cursor: null } },
  [`${P}/leads/stats?group_by=status`]: { body: { total: 25 } },
  [`${P}/leads?status=Not+Contacted&limit=20`]: {
    body: { items: LEADS.slice(0, 10), next_cursor: null },
  },
  [`${P}/leads/stats?status=Not+Contacted&group_by=status`]: { body: { total: 10 } },
  [`${P}/leads?owner_id=${ME}&limit=20`]: { body: { items: LEADS.slice(0, 3), next_cursor: null } },
  [`${P}/leads/stats?owner_id=${ME}&group_by=status`]: { body: { total: 3 } },
  [`${P}/leads?qualification=Qualified&limit=20`]: {
    body: { items: LEADS.filter((_, i) => i % 5 === 0), next_cursor: null },
  },
  [`${P}/leads/stats?qualification=Qualified&group_by=status`]: { body: { total: 5 } },
  [`${P}/leads?follow_up_due=true&limit=20`]: {
    body: { items: LEADS.slice(0, 2), next_cursor: null },
  },
  [`${P}/leads/stats?follow_up_due=true&group_by=status`]: { body: { total: 2 } },
  [`${P}/leads?q=hoard&limit=20`]: { body: { items: [LEADS[24]], next_cursor: null } },
  [`${P}/leads/stats?q=hoard&group_by=status`]: { body: { total: 1 } },
  [`${P}/leads?q=person25%40&limit=20`]: { body: { items: [LEADS[24]], next_cursor: null } },
  [`${P}/leads/stats?q=person25%40&group_by=status`]: { body: { total: 1 } },
  [`${P}/leads?q=98765+00124&limit=20`]: { body: { items: [LEADS[24]], next_cursor: null } },
  [`${P}/leads/stats?q=98765+00124&group_by=status`]: { body: { total: 1 } },
  [`${P}/leads?q=%2B91-98765-00124&limit=20`]: { body: { items: [LEADS[24]], next_cursor: null } },
  [`${P}/leads/stats?q=%2B91-98765-00124&group_by=status`]: { body: { total: 1 } },
  [`${P}/leads?q=LD-000025&limit=20`]: { body: { items: [LEADS[24]], next_cursor: null } },
  [`${P}/leads/stats?q=LD-000025&group_by=status`]: { body: { total: 1 } },
  [`${P}/opportunities?view=board`]: { body: { columns: [] } },
  [`${P}/opportunities?limit=20`]: { body: { items: [], next_cursor: null } },
  [`${P}/bookings?limit=20`]: { body: { items: [], next_cursor: null } },
  [`${P}/site-visits?limit=20`]: { body: { items: [], next_cursor: null } },
  ...over,
})

function renderAt(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

beforeEach(() => {
  window.localStorage.clear()
  resetDb()
  resetProject()
  startSession(
    {
      id: ME,
      name: 'Praveena K',
      email: 'praveena@example.com',
      roleLabel: 'Administrator',
      organization: 'Demo Constructions',
      projects: 'All projects',
      permissions: ['presales:view', 'sales:view', 'sales:edit'],
    },
    'test-access-token',
    900,
  )
})

describe('Pre-Sales queues', () => {
  it('counts every lead, as the Leads page does, and pages through them', async () => {
    mockApi(routes())
    const page = renderAt('/crm/presales')
    expect(await screen.findByText('Showing 1 to 20 of 25 results')).toBeInTheDocument()
    expect(screen.queryByText('LD-000021')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
    expect(await screen.findByText('Showing 21 to 25 of 25 results')).toBeInTheDocument()
    expect(screen.getByText('LD-000021')).toBeInTheDocument()
    page.unmount()

    renderAt('/crm/sales/leads')
    await screen.findByText('Person1 Rao')
    expect(screen.getByRole('tab', { name: /All Leads/ })).toHaveTextContent('25')
    expect(screen.getByRole('tab', { name: /^Qualified/ })).toHaveTextContent('5')
    expect(screen.getByRole('tab', { name: /Not Contacted/ })).toHaveTextContent('10')
    // Overdue ones too, as in the follow-up alert and in Pre-Sales.
    expect(screen.getByRole('tab', { name: /^Follow-ups due/ })).toHaveTextContent('2')
  })

  it.each([
    ['New Leads', 10],
    ['My Leads', 3],
    ['Qualified Leads', 5],
    ['Follow-ups', 2],
  ])('%s holds the leads that belong in it', async (tab, total) => {
    mockApi(routes())
    renderAt('/crm/presales')
    await screen.findByText('Showing 1 to 20 of 25 results')
    fireEvent.click(screen.getByRole('button', { name: tab }))
    expect(await screen.findByText(`Showing 1 to ${total} of ${total} results`)).toBeInTheDocument()
  })

  it.each(['hoard', 'person25@', '98765 00124', '+91-98765-00124', 'LD-000025'])(
    'finds a lead on another page by %s',
    async (term) => {
      mockApi(routes())
      renderAt('/crm/presales')
      await screen.findByText('Showing 1 to 20 of 25 results')
      fireEvent.change(screen.getByPlaceholderText('Search name, phone, or lead #'), {
        target: { value: term },
      })
      expect(await screen.findByText('Showing 1 to 1 of 1 results')).toBeInTheDocument()
      expect(screen.getByText(/^Person25/)).toBeInTheDocument()
    },
  )

  it('reads the leads again after site visits were worked on', async () => {
    const { calls } = mockApi(routes())
    renderAt('/crm/presales')
    await screen.findByText('Showing 1 to 20 of 25 results')
    const loads = () => calls.filter((c) => c.url.endsWith(`${P}/leads?limit=20`)).length
    const before = loads()
    fireEvent.click(screen.getByRole('button', { name: 'Site Visit Scheduling' }))
    fireEvent.click(screen.getByRole('button', { name: 'All Leads' }))
    await waitFor(() => expect(loads()).toBe(before + 1))
  })

  it('says the leads could not be loaded, rather than that there are none', async () => {
    mockApi(
      routes({
        [`${P}/leads?limit=20`]: {
          status: 500,
          body: { error: { code: 'internal', message: 'Something broke.' } },
        },
      }),
    )
    renderAt('/crm/presales')
    expect(await screen.findByText('Could not load the leads')).toBeInTheDocument()
    expect(screen.queryByText('No leads in this Pre-Sales queue')).not.toBeInTheDocument()
  })

  it('opens the three-dots menu with Engage and Schedule site visit actions', async () => {
    mockApi(routes())
    renderAt('/crm/presales')
    await screen.findByText('Showing 1 to 20 of 25 results')
    fireEvent.click(screen.getByRole('button', { name: 'Actions for LD-000001' }))
    expect(screen.getByRole('button', { name: 'Engage' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Schedule site visit' })).toBeInTheDocument()
  })
})
