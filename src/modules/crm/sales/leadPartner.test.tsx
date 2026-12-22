import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../../app/App'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { resetProject } from '../../../shared/project/project'
import { bodyOf, mockApi } from '../../../test/mockApi'
import { resetDb } from './store'

const P = '/projects/pid'
const ME = '33333333-3333-4333-8333-333333333333'
const BROUGHT = '11111111-1111-4111-8111-111111111111'
const PLAIN = '22222222-2222-4222-8222-222222222222'
const PARTNER = '44444444-4444-4444-8444-444444444444'
const SOURCE = '55555555-5555-4555-8555-555555555555'

const lead = (over: Record<string, unknown>) => ({
  first_name: 'Asha',
  last_name: 'Rao',
  email: null,
  phone: '+919876543210',
  status: 'Not Contacted',
  qualification_status: 'Qualification Pending',
  rating: null,
  source_name: 'Channel Partner',
  sub_source_name: null,
  partner_id: null,
  partner_name: null,
  campaign: null,
  owner_id: null,
  owner_name: null,
  next_follow_up_at: null,
  site_visit_count: 0,
  labels: [],
  duplicate_count: 0,
  notes_count: 0,
  is_favourite: false,
  created_at: '2026-11-20T05:00:00Z',
  activity_at: '2026-11-20T05:00:00Z',
  ...over,
})
const BROUGHT_LEAD = lead({
  id: BROUGHT,
  lead_number: 'LD-000001',
  partner_id: PARTNER,
  partner_name: 'Ravi Kumar',
})
const PLAIN_LEAD = lead({
  id: PLAIN,
  lead_number: 'LD-000002',
  first_name: 'Nia',
  phone: '+919876500002',
  source_name: 'Google Ads',
})

const PARTNERS = {
  items: [
    {
      id: PARTNER,
      name: 'Ravi Kumar',
      partner_code: 'BON002',
      status: 'active',
      company_name: null,
      email: null,
      phone_e164: null,
    },
  ],
  total: 1,
}

const routes = (over: Record<string, unknown> = {}) => ({
  '/projects?limit=20&offset=0': {
    body: { items: [{ id: 'pid', name: 'Cedar' }], total: 1, limit: 100, offset: 0 },
  },
  '/auth/me': { body: { id: ME, name: 'Praveena K' } },
  '/admin/users?limit=20&offset=0': { body: { items: [{ id: ME, name: 'Praveena K' }] } },
  [`${P}/leads?limit=20`]: { body: { items: [BROUGHT_LEAD, PLAIN_LEAD], next_cursor: null } },
  [`${P}/opportunities?view=board`]: { body: { columns: [] } },
  [`${P}/opportunities?limit=20`]: { body: { items: [], next_cursor: null } },
  [`${P}/bookings?limit=20`]: { body: { items: [], next_cursor: null } },
  '/lead-sources': {
    body: {
      items: [
        { id: SOURCE, name: 'Channel Partner', kind: 'offline', is_active: true, sub_sources: [] },
        { id: 'g', name: 'Google Ads', kind: 'digital', is_active: true, sub_sources: [] },
      ],
    },
  },
  '/partners?status=active&status=pending&status=suspended&page=1&rows=100': { body: PARTNERS },
  [`${P}/lead-campaigns/options`]: { body: [] },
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
      permissions: ['sales:view', 'sales:edit', 'partners:view'],
    },
    'test-access-token',
    900,
  )
})

describe('the channel partner of a lead', () => {
  it('shows who brought each lead, linked to the partner, and filters by partner', async () => {
    mockApi(routes())
    renderAt('/sales/leads')
    expect(await screen.findByText('Nia Rao')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: /Channel Partner/ })).toBeInTheDocument()
    const link = screen.getByRole('link', { name: 'Ravi Kumar' })
    expect(link).toHaveAttribute('href', `/crm/marketing/partners/${PARTNER}`)

    fireEvent.click(screen.getByRole('button', { name: /Filters/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Channel Partner' }))
    fireEvent.click(screen.getByLabelText('Ravi Kumar'))
    fireEvent.click(screen.getByRole('button', { name: 'Apply changes' }))
    await waitFor(() => expect(screen.queryByText('Nia Rao')).not.toBeInTheDocument())
    expect(screen.getByText('Asha Rao')).toBeInTheDocument()
  })

  it('asks who brought the lead only for the Channel Partner source, and sends the choice', async () => {
    const { calls } = mockApi(
      routes({
        [`${P}/leads`]: {
          status: 201,
          body: { outcome: 'created', lead_id: 'x', lead_number: 'LD-3' },
        },
      }),
    )
    renderAt('/sales/leads')
    await screen.findByText('Asha Rao')
    fireEvent.click(screen.getByRole('button', { name: /Add lead/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Add one lead' }))
    const drawer = screen.getByRole('dialog', { name: 'Add lead' })
    fireEvent.change(within(drawer).getByLabelText(/First name/), { target: { value: 'Tara' } })
    fireEvent.change(within(drawer).getByLabelText(/Mobile/), { target: { value: '9876500777' } })

    fireEvent.change(within(drawer).getByLabelText(/^Type/), {
      target: { value: 'Digital marketing' },
    })
    await waitFor(() =>
      expect(within(drawer).getByLabelText(/^Source/)).toHaveTextContent('Google Ads'),
    )
    fireEvent.change(within(drawer).getByLabelText(/^Source/), { target: { value: 'Google Ads' } })
    expect(within(drawer).queryByLabelText('Channel partner')).not.toBeInTheDocument()

    fireEvent.change(within(drawer).getByLabelText(/^Type/), {
      target: { value: 'Channel partners' },
    })
    fireEvent.change(within(drawer).getByLabelText(/^Source/), {
      target: { value: 'Channel Partner' },
    })
    const select = await within(drawer).findByLabelText('Channel partner')
    await waitFor(() => expect(select).toBeEnabled())
    fireEvent.change(select, { target: { value: 'Ravi Kumar · BON002' } })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Add lead' }))

    await waitFor(() => expect(calls.filter((c) => c.init.method === 'POST')).toHaveLength(1))
    const sent = bodyOf(calls.find((c) => c.init.method === 'POST')!) as Record<string, unknown>
    expect(sent).toMatchObject({ source_id: SOURCE, partner_id: PARTNER, first_name: 'Tara' })
  })

  it('lists the leads a partner brought on the partner’s page', async () => {
    mockApi(
      routes({
        [`/partners/${PARTNER}`]: {
          body: {
            id: PARTNER,
            partner_code: 'BON002',
            name: 'Ravi Kumar',
            company_name: null,
            phone_e164: null,
            email: null,
            labels: [],
            source_manager: null,
            address_line: null,
            locality: null,
            city: null,
            state: null,
            postal_code: null,
            rera_number: null,
            gst_number: null,
            pan_last4: null,
            tds_percent: '0.00',
            bank: null,
            status: 'active',
            status_reason: null,
            approved_at: null,
            version: 1,
            created_at: '2026-11-01T05:00:00Z',
            updated_at: '2026-11-02T05:00:00Z',
            projects: [],
          },
        },
        [`${P}/commission-rules?limit=20&offset=0`]: {
          body: { items: [], total: 0, limit: 100, offset: 0 },
        },
        [`${P}/leads?partner_id=${PARTNER}&limit=50`]: {
          body: { items: [BROUGHT_LEAD], next_cursor: null },
        },
      }),
    )
    renderAt(`/partners/${PARTNER}`)
    const card = (await screen.findByRole('heading', { name: 'Leads brought' })).closest(
      'div',
    )!.parentElement!
    const row = await within(card).findByRole('link', { name: 'Asha Rao' })
    expect(row).toHaveAttribute('href', `/crm/sales/leads/${BROUGHT}`)
    expect(within(card).getByText('LD-000001', { exact: false })).toBeInTheDocument()
  })
})
