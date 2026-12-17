import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../../app/App'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { resetProject } from '../../../shared/project/project'
import { bodyOf, mockApi, type Call } from '../../../test/mockApi'
import { describeConditions, labelChoices, matchingText } from './rules'

const P = '/projects/pid'
const PROJECTS = '/projects?limit=100&offset=0'
const ALL = '?limit=100&offset=0'

const segment = (over: Record<string, unknown> = {}) => ({
  id: 'g1',
  name: 'Hot Google leads',
  description: 'From the expo',
  rules: { rating: ['Hot'], groups: [{ match: 'any', booking: 'yes', nri: 'yes' }] },
  member_count: 271,
  created_by_name: 'Praveena K',
  created_at: '2026-11-20T05:00:00Z',
  updated_at: '2026-11-24T05:00:00Z',
  version: 1,
  ...over,
})
const campaign = (id: string, name: string) => ({
  id,
  name,
  kind: 'engagement',
  status: 'active',
  objective: '',
  channels: [],
  owner_id: null,
  owner_name: null,
  budget: null,
  start_date: null,
  end_date: null,
  message: '',
  tracking_name: null,
  audience: {},
  recorded: { sent: 0, delivered: 0, responded: 0, actual_spend: null },
  audience_size: 0,
  started_at: null,
  completed_at: null,
  created_by_name: null,
  created_at: '2026-11-20T05:00:00Z',
  updated_at: '2026-11-20T05:00:00Z',
  version: 1,
})
const page = (items: unknown[]) => ({ items, total: items.length, limit: 100, offset: 0 })

type Routes = NonNullable<Parameters<typeof mockApi>[0]>
// The Lists and Segments screens read a page of 50; pickers and lookups read every list (100 a page).
const PAGE = '?limit=50&offset=0'
const withPages = (r: Routes): Routes => {
  const out = { ...r }
  for (const [path, reply] of Object.entries(r)) {
    if (path.endsWith(`lead-lists${ALL}`) || path.endsWith(`lead-segments${ALL}`)) {
      out[path.replace(ALL, PAGE)] ??= reply
    }
  }
  return out
}

const routes = (over: Routes = {}): Routes =>
  withPages({
    [PROJECTS]: { body: page([{ id: 'pid', name: 'Cedar' }]) },
    [`${P}/lead-lists${ALL}`]: { body: page([]) },
    [`${P}/lead-segments${ALL}`]: { body: page([]) },
    [`${P}/lead-segments/options`]: {
      body: {
        labels: [
          { label: 'Hot', leads: 40 },
          { label: 'Expo walk-in', leads: 12 },
        ],
        opportunity_stages: ['Negotiation', 'Agreement'],
      },
    },
    [`${P}/lead-campaigns?limit=20&offset=0`]: {
      body: { items: [campaign('c1', 'Diwali offer')], total: 1 },
    },
    '/lead-sources': { body: { items: [] } },
    '/admin/users?limit=100': { body: { items: [] } },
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

const press = (scope: HTMLElement, group: string, button: string) =>
  fireEvent.click(
    within(within(scope).getByRole('group', { name: group })).getByRole('button', {
      name: button,
    }),
  )

beforeEach(() => {
  window.localStorage.clear()
  resetProject()
  startSession(
    {
      id: 'u1',
      name: 'Praveena K',
      email: 'praveena@example.com',
      roleLabel: 'Administrator',
      organization: 'Demo Constructions',
      projects: 'All projects',
      permissions: ['marketing:view', 'marketing:campaign', 'sales:view'],
    },
    'test-access-token',
    900,
  )
})

describe('Segment builder: pipeline and engagement conditions', () => {
  const openBuilder = async (over: Routes = {}) => {
    const previews: { rules: Record<string, unknown> }[] = []
    const api = mockApi(
      routes({
        [`${P}/lead-segments/preview`]: (init) => {
          previews.push(JSON.parse(String(init.body)) as { rules: Record<string, unknown> })
          return { body: { count: 271, of_total: 6000 } }
        },
        ...over,
      }),
    )
    renderAt('/campaign/segments')
    fireEvent.click(await screen.findByRole('button', { name: /Create segment/ }))
    const drawer = await screen.findByRole('dialog', { name: 'Create segment' })
    return { drawer, previews, calls: api.calls }
  }

  it('offers labels in use, stages and campaigns, and sends the new conditions', async () => {
    const { drawer, previews } = await openBuilder()
    const labels = within(drawer).getByRole('group', { name: 'Label' })
    expect(await within(labels).findByRole('button', { name: 'Expo walk-in' })).toBeVisible()
    // "Hot" is a fixed label and in use: offered once.
    expect(within(labels).getAllByRole('button', { name: 'Hot' })).toHaveLength(1)
    fireEvent.change(within(drawer).getByLabelText('Other label'), {
      target: { value: 'Referral' },
    })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Add label' }))

    press(drawer, 'Rating', 'Not rated')
    press(drawer, 'Buying timeline', 'Not recorded')
    press(drawer, 'Site visit', 'Missed')
    press(drawer, 'Budget recorded', 'Not recorded')
    press(drawer, 'Opportunity stage', 'Negotiation')
    press(drawer, 'Booking', 'Has a booking')
    press(drawer, 'Email reply', 'Replied')
    press(drawer, 'AI call outcome', 'No answer')
    press(drawer, 'AI call result', 'Callback requested')
    press(drawer, 'Member of campaign', 'Diwali offer')
    press(drawer, 'Message channel', 'WhatsApp')
    expect(within(drawer).getByRole('alert')).toHaveTextContent(/what happened to the messages/)
    press(drawer, 'Message status', 'Failed')

    await waitFor(() =>
      expect(previews.at(-1)).toEqual({
        rules: {
          rating: ['Unknown'],
          labels: ['Referral'],
          purchase_timeline: ['unknown'],
          opportunity_stage: ['Negotiation'],
          ai_call_outcome: ['no_answer'],
          ai_call_disposition: ['callback_requested'],
          in_campaigns: ['c1'],
          message_status: ['failed'],
          budget_known: 'no',
          booking: 'yes',
          email_replied: 'yes',
          message_channel: 'whatsapp',
          site_visit: 'missed',
        },
      }),
    )
    expect(await within(drawer).findByText('271 leads · 4.5% of leads')).toBeInTheDocument()
  })

  it('refuses a message channel without a status', async () => {
    const { drawer, calls } = await openBuilder()
    press(drawer, 'Rating', 'Hot')
    press(drawer, 'Message channel', 'Email')
    fireEvent.change(within(drawer).getByLabelText(/Name/), { target: { value: 'Emailed' } })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Create segment' }))
    expect(
      await within(drawer).findByText(/messages on the channel you picked/),
    ).toBeInTheDocument()
    expect(sent(calls, `${P}/lead-segments`)).toHaveLength(0)
  })
})

describe('Duplicate a segment', () => {
  it('opens the builder with the rules and "Copy of" the name, and creates a new one', async () => {
    const copy = segment({ id: 'g2', name: 'Copy of Hot Google leads' })
    const { calls } = mockApi(
      routes({
        [`${P}/lead-segments/g1`]: { body: segment() },
        [`${P}/lead-segments/g2`]: { body: copy },
        [`${P}/leads?segment_id=g1&limit=25`]: { body: { items: [], next_cursor: null } },
        [`${P}/leads?segment_id=g2&limit=25`]: { body: { items: [], next_cursor: null } },
        [`${P}/lead-segments/preview`]: { body: { count: 271, of_total: 0 } },
        [`${P}/lead-segments`]: { status: 201, body: copy },
      }),
    )
    renderAt('/campaign/segments/g1')
    fireEvent.click(await screen.findByRole('button', { name: /Duplicate/ }))
    const drawer = await screen.findByRole('dialog', { name: 'Create segment' })
    expect(within(drawer).getByLabelText(/Name/)).toHaveValue('Copy of Hot Google leads')
    const group = within(drawer).getByRole('region', { name: 'Group 1' })
    expect(
      within(within(group).getByRole('group', { name: 'Booking' })).getByRole('button', {
        name: 'Has a booking',
      }),
    ).toHaveAttribute('aria-pressed', 'true')
    expect(await within(drawer).findByText('271 leads')).toBeInTheDocument()

    fireEvent.click(within(drawer).getByRole('button', { name: 'Create segment' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Copy of Hot Google leads' }),
    ).toBeInTheDocument()
    expect(bodyOf(sent(calls, `${P}/lead-segments`)[0]!)).toEqual({
      name: 'Copy of Hot Google leads',
      description: 'From the expo',
      rules: { rating: ['Hot'], groups: [{ match: 'any', booking: 'yes', nri: 'yes' }] },
    })
    expect(sent(calls, `${P}/lead-segments/g1`, 'PATCH')).toHaveLength(0)
  })
})

describe('Segment rule text', () => {
  const none = { sources: [], owners: [], lists: [] }
  it('spells out the new conditions', () => {
    expect(
      describeConditions(
        {
          rating: ['Hot', 'Unknown'],
          purchase_timeline: ['unknown'],
          site_visit: 'scheduled',
          property_type_known: 'no',
          opportunity_stage: ['Negotiation'],
          booking: 'no',
          email_replied: 'yes',
          ai_call_outcome: ['busy'],
          ai_call_disposition: ['dnc'],
          in_campaigns: ['c1'],
          message_status: ['delivered'],
        },
        { ...none, campaigns: [{ id: 'c1', name: 'Diwali offer' }] },
      ),
    ).toEqual([
      'Rating: Hot, Not rated',
      'Timeline: Not recorded',
      'Site visit scheduled',
      'No property type recorded',
      'No booking',
      'Replied to an email',
      'Stage: Negotiation',
      'AI call: Busy',
      'AI call result: Do not call',
      'In campaign: Diwali offer',
      'Message: Delivered',
    ])
    expect(
      describeConditions({ message_channel: 'sms', message_status: ['failed'] }, none),
    ).toEqual(['SMS message: Failed'])
    expect(
      describeConditions(
        { in_lists: ['l1', 'l2'] },
        {
          ...none,
          lists: [
            { id: 'l1', name: 'Expo A' },
            { id: 'l2', name: 'Digital B' },
          ],
        },
      ),
    ).toEqual(['In lists: Expo A, Digital B'])
  })

  it('counts with the share of all leads, and offers each label once', () => {
    expect(matchingText(1, 0)).toBe('1 lead')
    expect(matchingText(3000, 6000)).toBe('3,000 leads · 50% of leads')
    expect(labelChoices(['Hot', 'VIP'], ['Typed'])).toContain('VIP')
    expect(labelChoices(['Hot'], []).filter((l) => l === 'Hot')).toHaveLength(1)
  })
})
