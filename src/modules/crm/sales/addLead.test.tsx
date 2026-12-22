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

const source = (id: string, name: string, kind: string, subs: string[] = [], active = true) => ({
  id,
  name,
  kind,
  is_active: active,
  sub_sources: subs.map((s) => ({ id: `${id}-${s}`, name: s, is_active: true })),
})

const SOURCES = [
  source('hoard', 'Hoardings', 'offline', ['Gachibowli junction', 'Kondapur']),
  source('news', 'Newspaper', 'offline'),
  source('radio', 'Radio', 'offline', [], false),
  source('google', 'Google Ads', 'digital', ['Search']),
  source('wa', 'WhatsApp', 'built_in'),
  source('bulk', 'Bulk Data Upload', 'digital'),
  source('cp', 'Channel partner / Agent', 'offline'),
]

const CAMPAIGNS = [
  { name: 'Diwali hoardings', tracking_name: 'Diwali Launch 2026', channels: ['print'] },
  { name: 'Search ads', tracking_name: 'search-3bhk', channels: ['google_ads'] },
  { name: 'Everywhere', tracking_name: 'everywhere', channels: ['google_ads', 'exhibition'] },
]

/** One lead already in the project, so the page has its list to show. */
const NIA = {
  id: '22222222-2222-4222-8222-222222222222',
  lead_number: 'LD-000002',
  first_name: 'Nia',
  last_name: 'Rao',
  email: null,
  phone: '+919876500002',
  status: 'Not Contacted',
  qualification_status: 'Qualification Pending',
  rating: null,
  source_name: 'Google Ads',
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
}

const routes = (over: Record<string, unknown> = {}) => ({
  '/projects?limit=20&offset=0': {
    body: { items: [{ id: 'pid', name: 'Cedar' }], total: 1, limit: 100, offset: 0 },
  },
  '/auth/me': { body: { id: ME, name: 'Praveena K' } },
  '/admin/users?limit=20&offset=0': { body: { items: [{ id: ME, name: 'Praveena K' }] } },
  [`${P}/leads?limit=20`]: { body: { items: [NIA], next_cursor: null } },
  [`${P}/opportunities?view=board`]: { body: { columns: [] } },
  [`${P}/opportunities?limit=20`]: { body: { items: [], next_cursor: null } },
  [`${P}/bookings?limit=20`]: { body: { items: [], next_cursor: null } },
  '/lead-sources': { body: { items: SOURCES } },
  [`${P}/lead-campaigns/options`]: { body: CAMPAIGNS },
  [`${P}/leads`]: { status: 201, body: { outcome: 'created', lead_id: 'x', lead_number: 'LD-1' } },
  ...over,
})

async function openForm() {
  window.history.pushState({}, '', '/sales/leads')
  render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
  await screen.findByText('Nia Rao')
  fireEvent.click(screen.getByRole('button', { name: /Add lead/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Add one lead' }))
  return within(screen.getByRole('dialog', { name: 'Add lead' }))
}

type Form = Awaited<ReturnType<typeof openForm>>
const field = (form: Form, label: RegExp) => form.getByLabelText<HTMLSelectElement>(label)
const pick = (form: Form, label: RegExp, value: string) =>
  fireEvent.change(field(form, label), { target: { value } })
/** What the list offers, without its placeholder. */
const offered = (form: Form, label: RegExp) =>
  [...field(form, label).options].filter((o) => o.value).map((o) => o.value)

const TYPE = /^Type/
const SOURCE = /^Source/
const SUB = /^Sub Source/
const CAMPAIGN = /^Campaign/

beforeEach(() => {
  window.localStorage.clear()
  resetDb()
  resetProject()
  startSession(
    {
      id: ME,
      name: 'Praveena K',
      email: 'praveena@example.com',
      roleLabel: 'Pre-Sales',
      organization: 'Demo Constructions',
      projects: 'All projects',
      modules: ['crm'],
      permissions: ['sales:view', 'sales:edit'],
    },
    'test-access-token',
    900,
  )
})

describe('where a new lead came from', () => {
  it('asks type, source, sub-source and campaign, each offering only what fits', async () => {
    mockApi(routes())
    const form = await openForm()
    expect(offered(form, TYPE)).toEqual([
      'Physical marketing',
      'Digital marketing',
      'Channel partners',
    ])
    for (const label of [SOURCE, SUB, CAMPAIGN]) expect(field(form, label)).toBeDisabled()

    pick(form, TYPE, 'Physical marketing')
    // Not Radio (switched off), not the digital ones, and not the source for file imports.
    await waitFor(() => expect(offered(form, SOURCE)).toEqual(['Hoardings', 'Newspaper']))
    await waitFor(() => expect(offered(form, CAMPAIGN)).toEqual(['Diwali hoardings', 'Everywhere']))
    pick(form, SOURCE, 'Hoardings')
    expect(offered(form, SUB)).toEqual(['Gachibowli junction', 'Kondapur'])
    pick(form, SOURCE, 'Newspaper')
    expect(field(form, SUB)).toBeDisabled()
    expect(field(form, SUB)).toHaveTextContent('None for this source')

    pick(form, TYPE, 'Digital marketing')
    expect(offered(form, SOURCE)).toEqual(['Google Ads', 'WhatsApp'])
    expect(offered(form, CAMPAIGN)).toEqual(['Search ads', 'Everywhere'])
  })

  it('clears the choices under a type that is changed', async () => {
    mockApi(routes())
    const form = await openForm()
    pick(form, TYPE, 'Physical marketing')
    await waitFor(() => expect(offered(form, SOURCE)).toContain('Hoardings'))
    await waitFor(() => expect(offered(form, CAMPAIGN)).toContain('Everywhere'))
    pick(form, SOURCE, 'Hoardings')
    pick(form, SUB, 'Kondapur')
    pick(form, CAMPAIGN, 'Everywhere')
    pick(form, TYPE, 'Digital marketing')
    for (const label of [SOURCE, SUB, CAMPAIGN]) expect(field(form, label)).toHaveValue('')
  })

  it('sends the ids of what was chosen, and creates no source', async () => {
    const { calls } = mockApi(routes())
    const form = await openForm()
    fireEvent.change(form.getByLabelText(/First name/), { target: { value: 'Tara' } })
    fireEvent.change(form.getByLabelText(/Mobile/), { target: { value: '9876500777' } })
    // Nothing is sent until the type and the source are chosen.
    fireEvent.click(form.getByRole('button', { name: 'Add lead' }))
    expect(form.getAllByText('Required')).toHaveLength(2)

    pick(form, TYPE, 'Physical marketing')
    await waitFor(() => expect(offered(form, SOURCE)).toContain('Hoardings'))
    await waitFor(() => expect(offered(form, CAMPAIGN)).toContain('Diwali hoardings'))
    pick(form, SOURCE, 'Hoardings')
    pick(form, SUB, 'Gachibowli junction')
    pick(form, CAMPAIGN, 'Diwali hoardings')
    fireEvent.click(form.getByRole('button', { name: 'Add lead' }))

    await waitFor(() => expect(calls.filter((c) => c.init.method === 'POST')).toHaveLength(1))
    const post = calls.find((c) => c.init.method === 'POST')!
    expect(post.url).toContain(`${P}/leads`)
    expect(bodyOf(post)).toMatchObject({
      source_id: 'hoard',
      sub_source_id: 'hoard-Gachibowli junction',
      // The name the campaign finds its leads by, not the one it is called on screen.
      campaign: 'Diwali Launch 2026',
    })
  })

  it('still takes the lead when the campaigns cannot be loaded', async () => {
    const { calls } = mockApi(
      routes({ [`${P}/lead-campaigns/options`]: { status: 500, body: {} } }),
    )
    const form = await openForm()
    expect(await form.findByText(/The campaigns could not be loaded/)).toBeInTheDocument()
    fireEvent.change(form.getByLabelText(/First name/), { target: { value: 'Tara' } })
    fireEvent.change(form.getByLabelText(/Mobile/), { target: { value: '9876500777' } })
    pick(form, TYPE, 'Physical marketing')
    await waitFor(() => expect(offered(form, SOURCE)).toContain('Newspaper'))
    pick(form, SOURCE, 'Newspaper')
    fireEvent.click(form.getByRole('button', { name: 'Add lead' }))
    await waitFor(() => expect(calls.filter((c) => c.init.method === 'POST')).toHaveLength(1))
  })
})
