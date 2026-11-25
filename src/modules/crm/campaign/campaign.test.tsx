import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../../app/App'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { resetProject } from '../../../shared/project/project'
import { apiError, bodyOf, mockApi, type Call } from '../../../test/mockApi'

const P = '/projects/pid'
const PROJECTS = '/projects?limit=100&offset=0'
const ALL = '?limit=100&offset=0'

const list = (over: Record<string, unknown> = {}) => ({
  id: 'l1',
  name: 'November Property Expo',
  category: 'event',
  description: 'Walk-ins from the expo',
  member_count: 500,
  created_by_name: 'Praveena K',
  created_at: '2026-11-20T05:00:00Z',
  updated_at: '2026-11-24T05:00:00Z',
  version: 1,
  ...over,
})
const segment = (over: Record<string, unknown> = {}) => ({
  id: 'g1',
  name: 'Hot Google leads',
  description: '',
  rules: { source_id: ['s1'], rating: ['Hot'], created_within_days: 30 },
  member_count: 271,
  created_by_name: 'Praveena K',
  created_at: '2026-11-20T05:00:00Z',
  updated_at: '2026-11-24T05:00:00Z',
  version: 1,
  ...over,
})
const lead = (id: string, first: string, number: string) => ({
  id,
  lead_number: number,
  first_name: first,
  last_name: 'Sharma',
  email: null,
  phone: '+919876500000',
  status: 'Interested',
  qualification_status: 'Qualified',
  rating: 'Hot',
  source_id: 's1',
  source_name: 'Google Ads',
  sub_source_id: null,
  sub_source_name: null,
  campaign: null,
  owner_id: null,
  owner_name: 'Ravi Kumar',
  next_follow_up_at: null,
  site_visit_count: 0,
  labels: [],
  duplicate_count: 0,
  is_favourite: false,
  archived: false,
  created_at: '2026-11-21T05:00:00Z',
  activity_at: '2026-11-21T05:00:00Z',
})
const page = (items: unknown[]) => ({ items, total: items.length, limit: 100, offset: 0 })
const leads = (items: unknown[]) => ({ items, next_cursor: null })

type Routes = NonNullable<Parameters<typeof mockApi>[0]>
const routes = (over: Routes = {}): Routes => ({
  [PROJECTS]: { body: page([{ id: 'pid', name: 'Cedar' }]) },
  [`${P}/lead-lists${ALL}`]: { body: page([list()]) },
  [`${P}/lead-lists/l1`]: { body: list() },
  [`${P}/leads?list_id=l1&limit=25`]: {
    body: leads([lead('a1', 'Rahul', 'LD-000001')]),
  },
  [`${P}/lead-segments${ALL}`]: { body: page([segment()]) },
  '/lead-sources': {
    body: { items: [{ id: 's1', name: 'Google Ads', is_active: true, sub_sources: [] }] },
  },
  '/admin/users?limit=100': { body: { items: [{ id: 'u9', name: 'Ravi Kumar' }] } },
  ...over,
})

const sent = (all: Call[], suffix: string, method = 'POST') =>
  all.filter((c) => c.url.endsWith(suffix) && (c.init.method ?? 'GET') === method)

function renderAt(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

const signInWith = (permissions: string[]) =>
  startSession(
    {
      id: 'u1',
      name: 'Praveena K',
      email: 'praveena@example.com',
      roleLabel: 'Administrator',
      organization: 'Demo Constructions',
      projects: 'All projects',
      permissions,
    },
    'test-access-token',
    900,
  )

beforeEach(() => {
  window.localStorage.clear()
  resetProject()
  signInWith(['marketing:view', 'marketing:campaign', 'sales:view'])
})

describe('Campaign lists', () => {
  it('opens on the lists, one card per list with its type and number of leads', async () => {
    mockApi(routes())
    renderAt('/campaign')
    expect(await screen.findByRole('heading', { level: 1, name: 'Lists' })).toBeInTheDocument()
    const cards = await screen.findByRole('region', { name: 'Lists' })
    expect(within(cards).getByRole('link', { name: 'November Property Expo' })).toHaveAttribute(
      'href',
      '/campaign/lists/l1',
    )
    expect(within(cards).getByText('Event')).toBeInTheDocument()
    expect(within(cards).getByText('500')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/campaign/lists')
  })

  it('creates a list and opens it', async () => {
    const created = list({ id: 'l2', name: 'Premium Investors', category: 'vip', member_count: 0 })
    const { calls } = mockApi(
      routes({
        [`${P}/lead-lists`]: { status: 201, body: created },
        [`${P}/lead-lists/l2`]: { body: created },
        [`${P}/leads?list_id=l2&limit=25`]: { body: leads([]) },
      }),
    )
    renderAt('/campaign/lists')
    fireEvent.click(await screen.findByRole('button', { name: /Create list/ }))
    const drawer = await screen.findByRole('dialog', { name: 'Create list' })
    fireEvent.change(within(drawer).getByLabelText(/Name/), {
      target: { value: '  Premium Investors ' },
    })
    fireEvent.change(within(drawer).getByLabelText('Type'), { target: { value: 'VIP' } })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Create list' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Premium Investors' }),
    ).toBeInTheDocument()
    expect(bodyOf(sent(calls, `${P}/lead-lists`)[0])).toEqual({
      name: 'Premium Investors',
      category: 'vip',
      description: '',
    })
    expect(window.location.pathname).toBe('/campaign/lists/l2')
    expect(await screen.findByText('No leads in this list yet.')).toBeInTheDocument()
  })

  it('keeps the drawer open with the server message when the name is taken', async () => {
    mockApi(
      routes({
        [`${P}/lead-lists`]: {
          status: 409,
          body: apiError('conflict', 'A list with this name already exists.'),
        },
      }),
    )
    renderAt('/campaign/lists')
    fireEvent.click(await screen.findByRole('button', { name: /Create list/ }))
    const drawer = await screen.findByRole('dialog', { name: 'Create list' })
    fireEvent.change(within(drawer).getByLabelText(/Name/), {
      target: { value: 'november property expo' },
    })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Create list' }))
    expect(await within(drawer).findByRole('alert')).toHaveTextContent(
      'A list with this name already exists.',
    )
    expect(screen.getByRole('dialog', { name: 'Create list' })).toBeInTheDocument()
  })

  it('adds picked leads and says how many were already in the list', async () => {
    const { calls } = mockApi(
      routes({
        [`${P}/leads?limit=20`]: {
          body: leads([lead('a1', 'Rahul', 'LD-000001'), lead('a2', 'Priya', 'LD-000002')]),
        },
        [`${P}/lead-lists/l1/members`]: {
          body: { added: 1, already_in_list: 1, skipped: 0 },
        },
      }),
    )
    renderAt('/campaign/lists/l1')
    const members = await screen.findByRole('region', { name: 'Leads' })
    expect(await within(members).findByText('Rahul Sharma')).toBeInTheDocument()
    expect(screen.getByText(/500 leads/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Add leads/ }))
    const modal = await screen.findByRole('dialog', { name: 'Add leads' })
    fireEvent.click(await within(modal).findByRole('checkbox', { name: /Rahul Sharma/ }))
    fireEvent.click(within(modal).getByRole('checkbox', { name: /Priya Sharma/ }))
    fireEvent.click(within(modal).getByRole('button', { name: 'Add 2 leads' }))

    expect(await screen.findByText('1 lead added, 1 was already in it')).toBeInTheDocument()
    expect(bodyOf(sent(calls, `${P}/lead-lists/l1/members`)[0])).toEqual({
      lead_ids: ['a1', 'a2'],
    })
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Add leads' })).not.toBeInTheDocument(),
    )
  })

  it('removes the selected leads from the list', async () => {
    const { calls } = mockApi(
      routes({ [`${P}/lead-lists/l1/members/remove`]: { body: { removed: 1 } } }),
    )
    renderAt('/campaign/lists/l1')
    const members = await screen.findByRole('region', { name: 'Leads' })
    fireEvent.click(await within(members).findByRole('checkbox', { name: 'Select row a1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove from list' }))
    expect(
      await screen.findByText('1 lead removed from November Property Expo'),
    ).toBeInTheDocument()
    expect(bodyOf(sent(calls, `${P}/lead-lists/l1/members/remove`)[0])).toEqual({
      lead_ids: ['a1'],
    })
  })

  it('offers no changes to a role without marketing:campaign', async () => {
    signInWith(['marketing:view', 'sales:view'])
    mockApi(routes())
    renderAt('/campaign/lists/l1')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'November Property Expo' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Add leads/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Delete/ })).not.toBeInTheDocument()
    const members = await screen.findByRole('region', { name: 'Leads' })
    expect(within(members).queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('says so when the project is not on the server', async () => {
    mockApi(routes({ [PROJECTS]: { body: page([]) } }))
    renderAt('/campaign/lists')
    expect(await screen.findByText(/is not set up in the backend yet/)).toBeInTheDocument()
  })
})

describe('Campaign segments', () => {
  it('spells out each segment’s conditions on its card', async () => {
    mockApi(routes())
    renderAt('/campaign/segments')
    const cards = await screen.findByRole('region', { name: 'Segments' })
    expect(within(cards).getByRole('link', { name: 'Hot Google leads' })).toBeInTheDocument()
    expect(within(cards).getByText('271')).toBeInTheDocument()
    expect(await within(cards).findByText('Source: Google Ads')).toBeInTheDocument()
    expect(within(cards).getByText('Rating: Hot')).toBeInTheDocument()
    expect(within(cards).getByText('Added in the last 30 days')).toBeInTheDocument()
  })

  it('counts the matching leads while the segment is built, then saves it', async () => {
    const previews: unknown[] = []
    const created = segment({ id: 'g2', name: 'Hot leads', rules: { rating: ['Hot'] } })
    const { calls } = mockApi(
      routes({
        [`${P}/lead-segments${ALL}`]: { body: page([]) },
        [`${P}/lead-segments/preview`]: (init) => {
          previews.push(JSON.parse(String(init.body)))
          return { body: { count: 271 } }
        },
        [`${P}/lead-segments`]: { status: 201, body: created },
        [`${P}/lead-segments/g2`]: { body: created },
        [`${P}/leads?segment_id=g2&limit=25`]: { body: leads([lead('a1', 'Rahul', 'LD-1')]) },
      }),
    )
    renderAt('/campaign/segments')
    fireEvent.click(await screen.findByRole('button', { name: /Create segment/ }))
    const drawer = await screen.findByRole('dialog', { name: 'Create segment' })
    expect(within(drawer).getByText('Add a condition to see who matches')).toBeInTheDocument()

    const rating = within(drawer).getByRole('group', { name: 'Rating' })
    fireEvent.click(within(rating).getByRole('button', { name: 'Hot' }))
    expect(await within(drawer).findByText('271 leads')).toBeInTheDocument()
    expect(previews.at(-1)).toEqual({ rules: { rating: ['Hot'] } })

    fireEvent.change(within(drawer).getByLabelText(/Name/), { target: { value: 'Hot leads' } })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Create segment' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Hot leads' })).toBeInTheDocument()
    expect(bodyOf(sent(calls, `${P}/lead-segments`)[0])).toEqual({
      name: 'Hot leads',
      description: '',
      rules: { rating: ['Hot'] },
    })
    expect(await screen.findByText('Rahul Sharma')).toBeInTheDocument()
  })

  it('reads a budget typed as 1 Cr and shows it back on the card', async () => {
    const previews: unknown[] = []
    mockApi(
      routes({
        [`${P}/lead-segments${ALL}`]: {
          // The server sends money as decimal strings.
          body: page([segment({ rules: { rating: ['Hot'], budget_min: '10000000.00' } })]),
        },
        [`${P}/lead-segments/preview`]: (init) => {
          previews.push(JSON.parse(String(init.body)))
          return { body: { count: 12 } }
        },
      }),
    )
    renderAt('/campaign/segments')
    const cards = await screen.findByRole('region', { name: 'Segments' })
    expect(await within(cards).findByText('Budget at least ₹1.00 Cr')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Create segment/ }))
    const drawer = await screen.findByRole('dialog', { name: 'Create segment' })
    fireEvent.change(within(drawer).getByLabelText('Budget at least'), {
      target: { value: '1 Cr' },
    })
    expect(await within(drawer).findByText('12 leads')).toBeInTheDocument()
    expect(previews.at(-1)).toEqual({ rules: { budget_min: 10000000 } })

    // A highest budget below the lowest is refused before anything is sent.
    fireEvent.change(within(drawer).getByLabelText('Budget at most'), {
      target: { value: '50 L' },
    })
    expect(within(drawer).getByText('The lowest budget is above the highest.')).toBeInTheDocument()
    fireEvent.change(within(drawer).getByLabelText('Budget at most'), {
      target: { value: 'lots' },
    })
    expect(within(drawer).getByText('Write it like 95 L, 1.4 Cr or 9500000')).toBeInTheDocument()
  })

  it('will not save a segment without a condition', async () => {
    const { calls } = mockApi(routes({ [`${P}/lead-segments${ALL}`]: { body: page([]) } }))
    renderAt('/campaign/segments')
    fireEvent.click(await screen.findByRole('button', { name: /Create segment/ }))
    const drawer = await screen.findByRole('dialog', { name: 'Create segment' })
    fireEvent.change(within(drawer).getByLabelText(/Name/), { target: { value: 'Everyone' } })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Create segment' }))
    expect(within(drawer).getByRole('alert')).toHaveTextContent('Add at least one condition.')
    expect(sent(calls, `${P}/lead-segments`)).toHaveLength(0)
  })
})
