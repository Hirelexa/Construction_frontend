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

  it('shows only the empty-state action when there are no lists', async () => {
    mockApi(routes({ [`${P}/lead-lists${ALL}`]: { body: page([]) } }))
    renderAt('/campaign/lists')

    expect(await screen.findByText('No lists yet')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /Create list/ })).toHaveLength(1)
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

  it('sends you to setup when the organization has no project', async () => {
    mockApi(routes({ [PROJECTS]: { body: page([]) } }))
    renderAt('/campaign/lists')
    // With no project at all the app goes to setup rather than showing an empty page.
    await waitFor(() => expect(window.location.pathname).toBe('/setup'))
    expect(await screen.findByRole('heading', { name: /set up your project/i })).toBeInTheDocument()
  })
})

describe('Campaign segments', () => {
  it('shows only the empty-state action when there are no segments', async () => {
    mockApi(routes({ [`${P}/lead-segments${ALL}`]: { body: page([]) } }))
    renderAt('/campaign/segments')

    expect(await screen.findByText('No segments yet')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /Create segment/ })).toHaveLength(1)
  })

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

  it('will not save a score range whose lowest is above its highest', async () => {
    const { calls } = mockApi(
      routes({
        [`${P}/lead-segments${ALL}`]: { body: page([]) },
        [`${P}/lead-segments/preview`]: { body: { count: 0 } },
      }),
    )
    renderAt('/campaign/segments')
    fireEvent.click(await screen.findByRole('button', { name: /Create segment/ }))
    const drawer = await screen.findByRole('dialog', { name: 'Create segment' })
    fireEvent.change(within(drawer).getByLabelText(/Name/), { target: { value: 'Odd scores' } })
    fireEvent.change(within(drawer).getAllByLabelText('Score at least')[0]!, {
      target: { value: '80' },
    })
    fireEvent.change(within(drawer).getAllByLabelText('Score at most')[0]!, {
      target: { value: '50' },
    })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Create segment' }))
    expect(
      within(drawer)
        .getAllByRole('alert')
        .some((a) => a.textContent === 'The lowest score is above the highest.'),
    ).toBe(true)
    expect(sent(calls, `${P}/lead-segments`)).toHaveLength(0)
  })
})

describe('Segment rules beyond "all of these"', () => {
  const rich = segment({
    id: 'g3',
    name: 'Keen buyers',
    rules: {
      match: 'any',
      rating: ['Hot'],
      budget_min: '10000000.00',
      groups: [{ match: 'any', nri: 'yes', property_types: ['3 BHK'] }],
      exclude: { status: ['Lost'] },
    },
  })

  /** Open the builder and collect what each live count asks for. */
  const openBuilder = async (over: Routes = {}) => {
    const previews: { rules: Record<string, unknown> }[] = []
    const api = mockApi(
      routes({
        [`${P}/lead-segments${ALL}`]: { body: page([]) },
        [`${P}/lead-segments/preview`]: (init) => {
          previews.push(JSON.parse(String(init.body)) as { rules: Record<string, unknown> })
          return { body: { count: 42 } }
        },
        ...over,
      }),
    )
    renderAt('/campaign/segments')
    fireEvent.click(await screen.findByRole('button', { name: /Create segment/ }))
    const drawer = await screen.findByRole('dialog', { name: 'Create segment' })
    return { drawer, previews, calls: api.calls }
  }

  /** Press a chip or switch button inside the group of controls with this name. */
  const press = (scope: HTMLElement, group: string, button: string) =>
    fireEvent.click(
      within(within(scope).getByRole('group', { name: group })).getByRole('button', {
        name: button,
      }),
    )

  it('spells out any-of, groups and the leads left out', async () => {
    mockApi(
      routes({
        [`${P}/lead-segments${ALL}`]: { body: page([rich]) },
        [`${P}/lead-segments/g3`]: { body: rich },
        [`${P}/leads?segment_id=g3&limit=25`]: { body: leads([]) },
      }),
    )
    renderAt('/campaign/segments')
    const cards = await screen.findByRole('region', { name: 'Segments' })
    expect(
      await within(cards).findByText(
        'Any of: Rating: Hot · Budget at least ₹1.00 Cr · (any of Property type: 3 BHK · NRI)',
      ),
    ).toBeInTheDocument()
    expect(within(cards).getByText('Leaving out: Status: Lost')).toBeInTheDocument()

    fireEvent.click(within(cards).getByRole('link', { name: 'Keen buyers' }))
    expect(await screen.findByText('Conditions (any can match)')).toBeInTheDocument()
  })

  it('shows each group on its own line when all must match', async () => {
    const grouped = segment({
      rules: {
        rating: ['Hot'],
        groups: [{ cities: ['Pune', 'Mumbai'], purchase_timeline: ['immediate', '30_days'] }],
      },
    })
    mockApi(routes({ [`${P}/lead-segments${ALL}`]: { body: page([grouped]) } }))
    renderAt('/campaign/segments')
    const cards = await screen.findByRole('region', { name: 'Segments' })
    expect(await within(cards).findByText('Rating: Hot')).toBeInTheDocument()
    expect(
      within(cards).getByText(
        'Group: all of Timeline: Immediately, Within 30 days · City: Pune, Mumbai',
      ),
    ).toBeInTheDocument()
  })

  it('counts any-of rules, a group and the leads left out while they are built', async () => {
    const { drawer, previews } = await openBuilder()
    press(drawer, 'Match', 'Any')
    press(drawer, 'Rating', 'Hot')
    fireEvent.change(within(drawer).getByLabelText('Budget at least'), {
      target: { value: '1 Cr' },
    })
    await waitFor(() =>
      expect(previews.at(-1)).toEqual({
        rules: { match: 'any', rating: ['Hot'], budget_min: 10000000 },
      }),
    )

    fireEvent.click(within(drawer).getByRole('button', { name: /Add a group/ }))
    const group = within(drawer).getByRole('region', { name: 'Group 1' })
    press(group, 'Group 1: match', 'Any')
    press(group, 'NRI', 'NRI')
    press(group, 'Property type', '3 BHK')
    fireEvent.change(within(group).getByLabelText('City'), { target: { value: 'Pune, mumbai' } })

    fireEvent.click(within(drawer).getByRole('button', { name: /Leave out leads who match/ }))
    const leaveOut = within(drawer).getByRole('region', { name: 'Leave out leads who match' })
    press(leaveOut, 'Status', 'Lost')
    await waitFor(() =>
      expect(previews.at(-1)).toEqual({
        rules: {
          match: 'any',
          rating: ['Hot'],
          budget_min: 10000000,
          groups: [
            { match: 'any', nri: 'yes', property_types: ['3 BHK'], cities: ['Pune', 'mumbai'] },
          ],
          exclude: { status: ['Lost'] },
        },
      }),
    )
    expect(await within(drawer).findByText('42 leads')).toBeInTheDocument()
  })

  it('will not save a group without a condition, and a group can be taken away', async () => {
    const { drawer, calls } = await openBuilder()
    fireEvent.change(within(drawer).getByLabelText(/Name/), { target: { value: 'Hot' } })
    press(drawer, 'Rating', 'Hot')
    fireEvent.click(within(drawer).getByRole('button', { name: /Add a group/ }))
    fireEvent.click(within(drawer).getByRole('button', { name: 'Create segment' }))
    expect(within(drawer).getByRole('alert')).toHaveTextContent(
      'Each group and the leave-out block need a condition. Add one or remove it.',
    )
    expect(sent(calls, `${P}/lead-segments`)).toHaveLength(0)
    fireEvent.click(within(drawer).getByRole('button', { name: 'Remove Group 1' }))
    expect(within(drawer).queryByRole('region', { name: 'Group 1' })).not.toBeInTheDocument()
  })

  it('lets a segment be everyone except the leads left out', async () => {
    const { drawer, previews } = await openBuilder()
    fireEvent.click(within(drawer).getByRole('button', { name: /Leave out leads who match/ }))
    const leaveOut = within(drawer).getByRole('region', { name: 'Leave out leads who match' })
    press(leaveOut, 'Rating', 'Cold')
    await waitFor(() =>
      expect(previews.at(-1)).toEqual({ rules: { exclude: { rating: ['Cold'] } } }),
    )
  })

  it('edits a segment with groups and saves the same rules back', async () => {
    const { calls } = mockApi(
      routes({
        [`${P}/lead-segments${ALL}`]: { body: page([rich]) },
        [`${P}/lead-segments/g3`]: { body: rich },
        [`${P}/leads?segment_id=g3&limit=25`]: { body: leads([]) },
        [`${P}/lead-segments/preview`]: { body: { count: 7 } },
      }),
    )
    renderAt('/campaign/segments/g3')
    fireEvent.click(await screen.findByRole('button', { name: /Edit/ }))
    const drawer = await screen.findByRole('dialog', { name: 'Edit segment' })
    const group = within(drawer).getByRole('region', { name: 'Group 1' })
    expect(
      within(within(group).getByRole('group', { name: 'NRI' })).getByRole('button', {
        name: 'NRI',
      }),
    ).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(sent(calls, `${P}/lead-segments/g3`, 'PATCH')).toHaveLength(1))
    expect(bodyOf(sent(calls, `${P}/lead-segments/g3`, 'PATCH')[0]!)).toMatchObject({
      rules: {
        match: 'any',
        rating: ['Hot'],
        budget_min: 10000000,
        groups: [{ match: 'any', nri: 'yes', property_types: ['3 BHK'] }],
        exclude: { status: ['Lost'] },
      },
    })
  })
})

// --- campaigns ----------------------------------------------------------------------------------

const C = `${P}/lead-campaigns`
const CAMPAIGNS = `${C}?limit=50&offset=0`
const STARTED = '2026-11-22T05:00:00Z'

const audience = (over: Record<string, unknown> = {}) => ({
  include_lists: ['l1'],
  include_segments: ['g1'],
  exclude_lists: [],
  exclude_segments: [],
  skip_converted: true,
  skip_lost: true,
  skip_booked: true,
  skip_contacted_within_days: null,
  ...over,
})
/** The hand-entered results as the server sends them (counts, and the spend as a decimal string). */
type Recorded = Record<'sent' | 'delivered' | 'responded', number | null> & {
  actual_spend: string | null
}
const campaign = (over: Record<string, unknown> = {}) => ({
  id: 'c1',
  name: 'Diwali open house',
  kind: 'engagement',
  status: 'draft',
  objective: '40 site visits before Diwali',
  channels: ['whatsapp', 'phone_call'],
  owner_id: 'u9',
  owner_name: 'Ravi Kumar',
  budget: '50000.00',
  start_date: '2026-12-01',
  end_date: '2026-12-15',
  message: 'Invite to the open house on 5 Dec',
  tracking_name: null,
  audience: audience(),
  recorded: { sent: null, delivered: null, responded: null, actual_spend: null } as Recorded,
  audience_size: 621,
  started_at: null,
  completed_at: null,
  created_by_name: 'Praveena K',
  created_at: '2026-11-20T05:00:00Z',
  updated_at: '2026-11-24T05:00:00Z',
  version: 3,
  ...over,
})
const acquisition = (over: Record<string, unknown> = {}) =>
  campaign({
    id: 'c2',
    name: 'Google Search Diwali',
    kind: 'acquisition',
    status: 'running',
    channels: ['google_ads'],
    start_date: '2026-11-22',
    end_date: null,
    tracking_name: 'Diwali Search',
    audience: audience({ include_lists: [], include_segments: [] }),
    audience_size: 84,
    started_at: STARTED,
    ...over,
  })
const detail = (over: Record<string, unknown> = {}, performance: Record<string, unknown> = {}) => ({
  ...campaign(over),
  performance: {
    people: 621,
    contacted: 0,
    qualified: 0,
    site_visits: 0,
    converted: 0,
    booked: 0,
    new_qualified: null,
    new_site_visits: null,
    new_converted: null,
    tracked_spend: null,
    ...performance,
  },
  sources: [
    { kind: 'list', id: 'l1', name: 'November Property Expo', include: true },
    { kind: 'segment', id: 'g1', name: 'Hot Google leads', include: true },
  ],
})

const campaignRoutes = (over: Routes = {}): Routes =>
  routes({
    [CAMPAIGNS]: { body: page([campaign()]) },
    [`${C}/c1`]: { body: detail() },
    [`${P}/leads?campaign_id=c1&limit=25`]: { body: leads([lead('a1', 'Rahul', 'LD-000001')]) },
    ...over,
  })

describe('Campaigns', () => {
  it('shows only the empty-state action when there are no campaigns', async () => {
    mockApi(
      routes({
        [`${P}/lead-campaigns?limit=50&offset=0`]: {
          body: { items: [], total: 0 },
        },
      }),
    )
    renderAt('/campaign/campaigns')

    expect(await screen.findByText('No campaigns yet')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /Create campaign/ })).toHaveLength(1)
  })

  it('lists each campaign with its type, status, channels, dates and size, and filters by status', async () => {
    const { calls } = mockApi(
      campaignRoutes({
        [CAMPAIGNS]: { body: page([campaign(), acquisition()]) },
        [`${C}?status=running&limit=50&offset=0`]: { body: page([acquisition()]) },
      }),
    )
    renderAt('/campaign/campaigns')
    expect(await screen.findByRole('heading', { level: 1, name: 'Campaigns' })).toBeInTheDocument()
    const tabs = screen.getByRole('navigation', { name: 'Campaign sections' })
    expect(within(tabs).getByRole('link', { name: 'Campaigns' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    const cards = await screen.findByRole('region', { name: 'Campaigns' })
    expect(within(cards).getByRole('link', { name: 'Diwali open house' })).toHaveAttribute(
      'href',
      '/campaign/campaigns/c1',
    )
    expect(within(cards).getByText('Engagement · WhatsApp, Phone calls')).toBeInTheDocument()
    expect(within(cards).getByText('Draft')).toBeInTheDocument()
    expect(within(cards).getByText('1 Dec – 15 Dec')).toBeInTheDocument()
    expect(within(cards).getByText('Acquisition · Google Ads')).toBeInTheDocument()
    expect(within(cards).getByText('From 22 Nov')).toBeInTheDocument()
    expect(cards).toHaveTextContent('621 people')
    expect(cards).toHaveTextContent('84 leads')

    const status = screen.getByRole('group', { name: 'Status' })
    fireEvent.click(within(status).getByRole('button', { name: 'Running' }))
    await waitFor(() =>
      expect(
        within(cards).queryByRole('link', { name: 'Diwali open house' }),
      ).not.toBeInTheDocument(),
    )
    expect(within(cards).getByRole('link', { name: 'Google Search Diwali' })).toBeInTheDocument()
    expect(sent(calls, `${C}?status=running&limit=50&offset=0`, 'GET')).toHaveLength(1)
  })

  it('counts people in several lists and segments once while the audience is built, then creates it', async () => {
    const previews: unknown[] = []
    const { calls } = mockApi(
      campaignRoutes({
        [CAMPAIGNS]: { body: page([]) },
        [`${C}/audience-preview`]: (init) => {
          previews.push(JSON.parse(String(init.body)))
          return {
            body: {
              total: 621,
              picked: 771,
              duplicates_removed: 120,
              excluded: 30,
              sources: [
                { kind: 'list', id: 'l1', name: 'November Property Expo', count: 500 },
                { kind: 'segment', id: 'g1', name: 'Hot Google leads', count: 271 },
              ],
            },
          }
        },
        [C]: { status: 201, body: campaign({ id: 'c9', budget: '150000.00' }) },
        [`${C}/c9`]: { body: detail({ id: 'c9' }) },
        [`${P}/leads?campaign_id=c9&limit=25`]: { body: leads([lead('a1', 'Rahul', 'LD-1')]) },
      }),
    )
    renderAt('/campaign/campaigns')
    fireEvent.click(await screen.findByRole('button', { name: /Create campaign/ }))
    const drawer = await screen.findByRole('dialog', { name: 'Create campaign' })
    const group = (name: string) => within(drawer).getByRole('group', { name })
    expect(within(drawer).getByRole('radio', { name: /Reach leads we already have/ })).toBeChecked()
    expect(
      within(drawer).getByRole('checkbox', {
        name: 'Skip leads already converted to an opportunity',
      }),
    ).toBeChecked()
    expect(within(drawer).getByRole('checkbox', { name: 'Skip lost and junk leads' })).toBeChecked()

    fireEvent.change(within(drawer).getByLabelText(/Name/), {
      target: { value: ' Diwali open house ' },
    })
    fireEvent.click(within(group('Channels')).getByRole('button', { name: 'WhatsApp' }))
    fireEvent.change(within(drawer).getByLabelText('Planned budget'), {
      target: { value: '1.5 L' },
    })
    expect(within(drawer).getByText('₹1.5 L')).toBeInTheDocument()

    const count = within(drawer).getByRole('status', { name: 'Audience count' })
    expect(count).toHaveTextContent('Pick a list or segment to see who it reaches.')
    fireEvent.click(
      await within(group('Lists to include')).findByRole('button', {
        name: 'November Property Expo',
      }),
    )
    fireEvent.click(
      within(group('Segments to include')).getByRole('button', { name: 'Hot Google leads' }),
    )
    // A list that is included cannot also be left out.
    expect(
      within(group('Lists to leave out')).getByRole('button', { name: 'November Property Expo' }),
    ).toBeDisabled()

    await waitFor(() =>
      expect(count).toHaveTextContent(
        '771 picked · 120 were in more than one, counted once · 30 left out → 621 people',
      ),
    )
    expect(within(count).getByText('621 people')).toBeInTheDocument()
    const each = within(count).getAllByRole('listitem')
    expect(each[0]).toHaveTextContent('November Property Expo (list)')
    expect(each[0]).toHaveTextContent('500')
    expect(each[1]).toHaveTextContent('Hot Google leads (segment)')
    expect(each[1]).toHaveTextContent('271')
    expect(previews.at(-1)).toEqual(audience())

    fireEvent.click(within(drawer).getByRole('button', { name: 'Create campaign' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Diwali open house' }),
    ).toBeInTheDocument()
    expect(bodyOf(sent(calls, C)[0])).toEqual({
      name: 'Diwali open house',
      kind: 'engagement',
      objective: '',
      channels: ['whatsapp'],
      owner_id: null,
      budget: 150000,
      start_date: null,
      end_date: null,
      message: '',
      audience: audience(),
      repeat_every_days: null,
      repeat_until: null,
    })
    expect(window.location.pathname).toBe('/campaign/campaigns/c9')
    expect(
      screen.getByRole('heading', { name: 'Current audience (not fixed yet)' }),
    ).toBeInTheDocument()
    expect(await screen.findByText('Rahul Sharma')).toBeInTheDocument()
  })

  it('shows the leads and spend already carrying an acquisition campaign’s name', async () => {
    const tracked: unknown[] = []
    const { calls } = mockApi(
      campaignRoutes({
        [CAMPAIGNS]: { body: page([]) },
        [`${C}/tracking-preview`]: (init) => {
          tracked.push(JSON.parse(String(init.body)))
          return { body: { leads: 84, spend: '240000.00' } }
        },
        [C]: { status: 201, body: acquisition({ id: 'c8', status: 'draft', started_at: null }) },
        [`${C}/c8`]: {
          body: detail(
            { ...acquisition({ id: 'c8', status: 'draft', started_at: null }) },
            { people: 84, tracked_spend: '240000.00' },
          ),
        },
        [`${P}/leads?campaign_id=c8&limit=25`]: { body: leads([]) },
      }),
    )
    renderAt('/campaign/campaigns')
    fireEvent.click(await screen.findByRole('button', { name: /Create campaign/ }))
    const drawer = await screen.findByRole('dialog', { name: 'Create campaign' })
    fireEvent.click(within(drawer).getByRole('radio', { name: /Bring in new leads/ }))
    expect(
      within(drawer).queryByRole('group', { name: 'Lists to include' }),
    ).not.toBeInTheDocument()

    // Ad channels come first for a campaign that brings in new leads.
    const channels = within(drawer).getByRole('group', { name: 'Channels' })
    expect(within(channels).getAllByRole('button')[0]).toHaveTextContent('Google Ads')
    fireEvent.click(within(channels).getByRole('button', { name: 'Google Ads' }))
    fireEvent.change(within(drawer).getByLabelText(/Name/), {
      target: { value: 'Google Search Diwali' },
    })
    fireEvent.change(within(drawer).getByLabelText('Campaign name on incoming leads'), {
      target: { value: 'Diwali Search ' },
    })
    const already = within(drawer).getByRole('status', { name: 'Already tracked' })
    await waitFor(() =>
      expect(already).toHaveTextContent('84 leads and ₹2.4 L of spend already carry this name'),
    )
    expect(tracked.at(-1)).toEqual({ tracking_name: 'Diwali Search' })

    fireEvent.click(within(drawer).getByRole('button', { name: 'Create campaign' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Google Search Diwali' }),
    ).toBeInTheDocument()
    expect(bodyOf(sent(calls, C)[0])).toEqual({
      name: 'Google Search Diwali',
      kind: 'acquisition',
      objective: '',
      channels: ['google_ads'],
      owner_id: null,
      budget: null,
      start_date: null,
      end_date: null,
      message: '',
      tracking_name: 'Diwali Search',
      repeat_every_days: null,
      repeat_until: null,
    })
    expect(screen.getByRole('heading', { name: 'Leads from this campaign' })).toBeInTheDocument()
  })

  it('asks before starting, then sends the start with the version it showed', async () => {
    let current = detail()
    const { calls } = mockApi(
      campaignRoutes({
        [`${C}/c1/actions`]: () => {
          current = detail(
            { status: 'running', started_at: STARTED, version: 4 },
            { new_qualified: 0, new_site_visits: 0, new_converted: 0 },
          )
          return { body: current }
        },
        [`${C}/c1`]: () => ({ body: current }),
      }),
    )
    renderAt('/campaign/campaigns/c1')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Diwali open house' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Current audience (not fixed yet)' }),
    ).toBeInTheDocument()
    const sources = screen.getByRole('region', { name: 'Audience' })
    expect(within(sources).getByRole('link', { name: 'November Property Expo' })).toHaveAttribute(
      'href',
      '/campaign/lists/l1',
    )

    fireEvent.click(screen.getByRole('button', { name: 'Start' }))
    const modal = await screen.findByRole('dialog', { name: 'Start campaign' })
    expect(modal).toHaveTextContent(
      'Start now? The audience is fixed at 621 people. Leads who match later are not added.',
    )
    fireEvent.click(within(modal).getByRole('button', { name: 'Start now' }))

    expect(
      await screen.findByText('Campaign started. The audience is fixed at 621 people.'),
    ).toBeInTheDocument()
    expect(bodyOf(sent(calls, `${C}/c1/actions`)[0])).toEqual({ action: 'start', version: 3 })
    expect(await screen.findByRole('button', { name: /Mark complete/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'People in this campaign' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Start' })).not.toBeInTheDocument()
  })

  it('shows the server message and loads the campaign again when it changed meanwhile', async () => {
    let loads = 0
    mockApi(
      campaignRoutes({
        [`${C}/c1/actions`]: {
          status: 409,
          body: apiError('conflict', 'This campaign was changed by someone else.'),
        },
        [`${C}/c1`]: () => {
          loads += 1
          return {
            body:
              loads === 1
                ? detail({ status: 'running', started_at: STARTED })
                : detail({
                    status: 'completed',
                    started_at: STARTED,
                    completed_at: '2026-11-25T05:00:00Z',
                    version: 4,
                  }),
          }
        },
      }),
    )
    renderAt('/campaign/campaigns/c1')
    fireEvent.click(await screen.findByRole('button', { name: /Mark complete/ }))
    expect(
      await screen.findByText('This campaign was changed by someone else.'),
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /Mark complete/ })).not.toBeInTheDocument(),
    )
    expect(loads).toBe(2)
  })

  it('locks what a running campaign can no longer change and sends only what changed', async () => {
    let current = detail({ status: 'running', started_at: STARTED, version: 4 })
    const patches: unknown[] = []
    mockApi(
      campaignRoutes({
        [`${C}/c1`]: (init) => {
          if (init.method === 'PATCH') {
            patches.push(JSON.parse(String(init.body)))
            current = { ...current, message: 'Call before the weekend', version: 5 }
          }
          return { body: current }
        },
      }),
    )
    renderAt('/campaign/campaigns/c1')
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }))
    const drawer = await screen.findByRole('dialog', { name: 'Edit campaign' })
    expect(drawer).toHaveTextContent(
      'Running: the type and the audience were fixed when it started.',
    )
    expect(within(drawer).getByRole('radio', { name: /Bring in new leads/ })).toBeDisabled()
    const lists = within(drawer).getByRole('group', { name: 'Lists to include' })
    expect(
      await within(lists).findByRole('button', { name: 'November Property Expo' }),
    ).toBeDisabled()
    expect(within(drawer).queryByRole('status', { name: 'Audience count' })).not.toBeInTheDocument()
    expect(within(drawer).getByText('Fixed at 621 people when it started.')).toBeInTheDocument()

    fireEvent.change(within(drawer).getByLabelText('Message, script or notes'), {
      target: { value: 'Call before the weekend' },
    })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Campaign saved')).toBeInTheDocument()
    expect(patches).toEqual([{ version: 4, message: 'Call before the weekend' }])
  })

  it('records results by hand and works out the rates from them', async () => {
    let current = detail(
      { status: 'running', started_at: STARTED, version: 4 },
      {
        contacted: 400,
        qualified: 90,
        site_visits: 30,
        converted: 10,
        new_qualified: 12,
        new_site_visits: 5,
        new_converted: 2,
      },
    )
    const patches: unknown[] = []
    mockApi(
      campaignRoutes({
        [`${C}/c1`]: (init) => {
          if (init.method === 'PATCH') {
            patches.push(JSON.parse(String(init.body)))
            current = {
              ...current,
              recorded: { sent: 1000, delivered: 950, responded: 120, actual_spend: '50000.00' },
              version: 5,
            }
          }
          return { body: current }
        },
      }),
    )
    renderAt('/campaign/campaigns/c1')
    const results = await screen.findByRole('region', { name: 'Results' })
    expect(within(results).getByText('Automatic')).toBeInTheDocument()
    expect(within(results).getByText('+12 since start')).toBeInTheDocument()
    expect(within(results).getByText('+5 since start')).toBeInTheDocument()

    const recorded = screen.getByRole('region', { name: 'Recorded results' })
    expect(within(recorded).getByText('Entered by hand')).toBeInTheDocument()
    fireEvent.click(within(recorded).getByRole('button', { name: /Enter results/ }))
    fireEvent.change(within(recorded).getByLabelText('Sent'), { target: { value: '1000' } })
    fireEvent.change(within(recorded).getByLabelText('Delivered'), { target: { value: '1200' } })
    fireEvent.click(within(recorded).getByRole('button', { name: 'Save results' }))
    expect(within(recorded).getByRole('alert')).toHaveTextContent(
      'Delivered cannot be more than sent.',
    )
    expect(patches).toHaveLength(0)

    fireEvent.change(within(recorded).getByLabelText('Delivered'), { target: { value: '950' } })
    fireEvent.change(within(recorded).getByLabelText('Responded'), { target: { value: '120' } })
    fireEvent.change(within(recorded).getByLabelText('Actual spend'), {
      target: { value: '50000' },
    })
    fireEvent.click(within(recorded).getByRole('button', { name: 'Save results' }))
    expect(await screen.findByText('Results saved')).toBeInTheDocument()
    expect(patches).toEqual([
      {
        version: 4,
        recorded: { sent: 1000, delivered: 950, responded: 120, actual_spend: 50000 },
      },
    ])
    expect(await within(recorded).findByText('Response rate')).toBeInTheDocument()
    expect(within(recorded).getByText('12%')).toBeInTheDocument()
    expect(within(recorded).getByText('95%')).toBeInTheDocument()
    // ₹50,000 over the 12 leads qualified since the start.
    expect(within(recorded).getByText('₹4,167')).toBeInTheDocument()
  })

  it('offers no changes to a role without marketing:campaign', async () => {
    signInWith(['marketing:view', 'sales:view'])
    mockApi(
      campaignRoutes({
        [`${C}/c1`]: {
          body: detail({
            status: 'running',
            started_at: STARTED,
            recorded: { sent: 1000, delivered: null, responded: 120, actual_spend: null },
          }),
        },
      }),
    )
    renderAt('/campaign/campaigns')
    const cards = await screen.findByRole('region', { name: 'Campaigns' })
    expect(screen.queryByRole('button', { name: /Create campaign/ })).not.toBeInTheDocument()

    fireEvent.click(within(cards).getByRole('link', { name: 'Diwali open house' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Diwali open house' }),
    ).toBeInTheDocument()
    const recorded = screen.getByRole('region', { name: 'Recorded results' })
    expect(within(recorded).getByText('12%')).toBeInTheDocument()
    for (const name of [
      /Schedule/,
      /Start/,
      /Mark complete/,
      /Edit/,
      /Cancel campaign/,
      /Delete/,
      /Enter results/,
    ]) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
    }
    const members = await screen.findByRole('region', { name: 'Leads' })
    expect(await within(members).findByText('Rahul Sharma')).toBeInTheDocument()
    expect(within(members).queryByRole('checkbox')).not.toBeInTheDocument()
  })
})
