import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../../app/App'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { resetProject } from '../../../shared/project/project'
import { apiError, bodyOf, mockApi, type Call } from '../../../test/mockApi'

const P = '/projects/pid'
const A = `${P}/automations`
const T = `${P}/message-templates`
const PROJECTS = '/projects?limit=20&offset=0'
const ALL = '?limit=20&offset=0'
const LIST = `${A}?limit=50&offset=0`
const RUNS = `${A}/a1/runs?limit=25&offset=0`

type Routes = NonNullable<Parameters<typeof mockApi>[0]>

const page = (items: unknown[], total = items.length) => ({ items, total, limit: 50, offset: 0 })

const automation = (over: Record<string, unknown> = {}) => ({
  id: 'a1',
  name: 'Welcome new leads on WhatsApp',
  description: '',
  active: false,
  activated_at: null,
  trigger_type: 'lead_created',
  trigger_config: {},
  conditions: null,
  actions: [
    { type: 'send_message', channel: 'whatsapp', template_id: 't1' },
    { type: 'assign_owner', user_id: 'u9' },
  ],
  include_existing: false,
  last_run_at: null,
  runs_last_7_days: 14,
  created_by_name: 'Praveena K',
  created_at: '2026-11-20T05:00:00Z',
  updated_at: '2026-11-24T05:00:00Z',
  version: 3,
  ...over,
})

const template = (id: string, name: string, channel: string) => ({
  id,
  name,
  channel,
  subject: null,
  body: 'Hi {first_name}',
  provider_template_id: null,
  archived: false,
  created_by_name: 'Praveena K',
  created_at: '2026-11-20T05:00:00Z',
  updated_at: '2026-11-24T05:00:00Z',
  version: 1,
})

const preview = (over: Record<string, unknown> = {}) => ({
  count: 0,
  more: false,
  already_matching: 0,
  last_7_days: null,
  leads: [],
  actions: [],
  ...over,
})

const run = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  lead_id: `lead-${id}`,
  lead_number: `LD-00000${id.slice(-1)}`,
  lead_name: 'Asha Rao',
  trigger_type: 'lead_created',
  trigger_key: 'created',
  status: 'done',
  outcome: [
    { action: 'send_message', result: 'ok', reason: null },
    { action: 'assign_owner', result: 'ok', reason: null },
  ],
  error: null,
  ran_at: '2026-11-24T05:00:00Z',
  ...over,
})

const routes = (over: Routes = {}): Routes => ({
  [PROJECTS]: { body: page([{ id: 'pid', name: 'Cedar' }]) },
  '/lead-sources': {
    body: { items: [{ id: 's1', name: 'Google Ads', is_active: true, sub_sources: [] }] },
  },
  '/admin/users?limit=20&offset=0': {
    body: {
      items: [
        { id: 'u9', name: 'Ravi Kumar' },
        { id: 'u8', name: 'Meera S' },
      ],
    },
  },
  [`${P}/lead-lists${ALL}`]: {
    body: page([
      {
        id: 'l1',
        name: 'Re-engage',
        category: 'other',
        description: '',
        member_count: 0,
        created_by_name: null,
        created_at: '2026-11-20T05:00:00Z',
        updated_at: '2026-11-20T05:00:00Z',
        version: 1,
      },
    ]),
  },
  [`${P}/lead-segments${ALL}`]: { body: page([]) },
  [`${T}?limit=20&offset=0`]: {
    body: page([template('t2', 'Weekend SMS', 'sms'), template('t1', 'Welcome', 'whatsapp')]),
  },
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

describe('Automations list', () => {
  it('shows each automation in plain words and switches it on with its version', async () => {
    const twoHoursAgo = new Date(Date.now() - 2 * 3600_000).toISOString()
    const caller = automation({
      id: 'a2',
      name: 'Call when no response in 24 hours',
      active: true,
      trigger_type: 'no_response',
      trigger_config: { hours: 24 },
      actions: [{ type: 'ai_call' }],
      last_run_at: twoHoursAgo,
      runs_last_7_days: 1,
      version: 5,
    })
    const activations: unknown[] = []
    const { calls } = mockApi(
      routes({
        [LIST]: { body: page([automation(), caller]) },
        [`${A}/a1/activate`]: (init) => {
          activations.push(JSON.parse(String(init.body)))
          return {
            body: automation({ active: true, activated_at: '2026-11-25T05:00:00Z', version: 4 }),
          }
        },
        [`${A}/a2/deactivate`]: {
          status: 409,
          body: apiError('conflict', 'Someone else changed this automation meanwhile.'),
        },
      }),
    )
    renderAt('/campaign/automations')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Automations' }),
    ).toBeInTheDocument()
    const tabs = screen.getByRole('navigation', { name: 'Campaign sections' })
    expect(within(tabs).getByRole('link', { name: 'Automations' })).toHaveAttribute(
      'aria-current',
      'page',
    )

    const cards = await screen.findByRole('region', { name: 'Automations' })
    expect(
      within(cards).getByRole('link', { name: 'Welcome new leads on WhatsApp' }),
    ).toHaveAttribute('href', '/crm/campaign/automations/a1')
    expect(within(cards).getByText('When a new lead arrives')).toBeInTheDocument()
    expect(within(cards).getByText('Send WhatsApp · Assign owner')).toBeInTheDocument()
    expect(
      within(cards).getByText('Last run: never · 14 runs in the last 7 days'),
    ).toBeInTheDocument()
    expect(within(cards).getByText('When a lead gets no response in 24 hours')).toBeInTheDocument()
    expect(within(cards).getByText('AI call')).toBeInTheDocument()
    expect(
      within(cards).getByText('Last run: 2 h ago · 1 run in the last 7 days'),
    ).toBeInTheDocument()

    const welcome = within(cards).getByRole('switch', { name: 'Welcome new leads on WhatsApp' })
    expect(welcome).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(welcome)
    await waitFor(() => expect(welcome).toHaveAttribute('aria-checked', 'true'))
    expect(activations).toEqual([{ version: 3 }])
    expect(await screen.findByText('“Welcome new leads on WhatsApp” is on')).toBeInTheDocument()

    // Someone changed it meanwhile: the message shows and the list loads again.
    const callerSwitch = within(cards).getByRole('switch', {
      name: 'Call when no response in 24 hours',
    })
    expect(callerSwitch).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(callerSwitch)
    expect(await within(cards).findByRole('alert')).toHaveTextContent(
      'Someone else changed this automation meanwhile.',
    )
    await waitFor(() => expect(sent(calls, LIST, 'GET')).toHaveLength(2))
    expect(bodyOf(sent(calls, `${A}/a2/deactivate`)[0]!)).toEqual({ version: 5 })
  })
})

describe('Building an automation', () => {
  it('starts from "Welcome new leads on WhatsApp", shows the live preview and creates it off', async () => {
    const previews: unknown[] = []
    const created: unknown[] = []
    let list: unknown[] = []
    mockApi(
      routes({
        [LIST]: () => ({ body: page(list) }),
        [`${A}/preview`]: (init) => {
          previews.push(JSON.parse(String(init.body)))
          return {
            body: preview({
              last_7_days: 34,
              actions: [
                {
                  type: 'send_message',
                  will_do: 31,
                  skipped: [{ reason: 'No WhatsApp consent', count: 3 }],
                },
              ],
            }),
          }
        },
        [A]: (init) => {
          const body = JSON.parse(String(init.body)) as { name: string }
          created.push(body)
          const made = automation({
            id: 'a9',
            name: body.name,
            actions: [{ type: 'send_message', channel: 'whatsapp', template_id: 't1' }],
            runs_last_7_days: 0,
            version: 1,
          })
          list = [made]
          return { status: 201, body: made }
        },
      }),
    )
    renderAt('/campaign/automations')
    expect(await screen.findByText('No automations yet')).toBeInTheDocument()
    const createButton = screen.getByRole('button', { name: /New automation/ })
    expect(screen.getAllByRole('button', { name: /New automation/ })).toHaveLength(1)
    fireEvent.click(createButton)

    const drawer = await screen.findByRole('dialog', { name: 'New automation' })
    const starters = await within(drawer).findByRole('list', { name: 'Starting points' })
    expect(within(starters).getAllByRole('button')).toHaveLength(6)
    fireEvent.click(within(starters).getByRole('button', { name: /Welcome new leads on WhatsApp/ }))

    expect(within(drawer).getByLabelText(/Name/)).toHaveValue('Welcome new leads on WhatsApp')
    expect(within(drawer).getByLabelText('When this happens')).toHaveValue('A new lead arrives')
    const action = within(drawer).getByRole('region', { name: 'Action 1' })
    expect(within(action).getByLabelText('Do this')).toHaveValue('Send a message')
    expect(within(action).getByLabelText('Template')).toHaveValue('Welcome')
    // Not a state trigger: nothing already matches, so nothing to include.
    expect(
      within(drawer).queryByLabelText('Also apply to leads who already match'),
    ).not.toBeInTheDocument()

    const box = within(drawer).getByRole('status', { name: 'Who it would catch' })
    expect(
      await within(box).findByText('Would have caught 34 leads in the last 7 days.'),
    ).toBeInTheDocument()
    expect(box).toHaveTextContent('Send WhatsApp: 3 skipped: No WhatsApp consent')
    expect(previews.at(-1)).toEqual({
      trigger_type: 'lead_created',
      trigger_config: {},
      conditions: null,
      actions: [{ type: 'send_message', channel: 'whatsapp', template_id: 't1' }],
      include_existing: false,
    })

    fireEvent.click(within(drawer).getByRole('button', { name: 'Create automation' }))
    expect(
      await screen.findByText(
        'Automation "Welcome new leads on WhatsApp" created. Switch it on when it is ready.',
      ),
    ).toBeInTheDocument()
    expect(created).toEqual([
      {
        name: 'Welcome new leads on WhatsApp',
        description: '',
        trigger_type: 'lead_created',
        trigger_config: {},
        conditions: null,
        actions: [{ type: 'send_message', channel: 'whatsapp', template_id: 't1' }],
        include_existing: false,
      },
    ])
    const cards = await screen.findByRole('region', { name: 'Automations' })
    expect(
      within(cards).getByRole('switch', { name: 'Welcome new leads on WhatsApp' }),
    ).toHaveAttribute('aria-checked', 'false')
  })

  it('starts from "Multi-channel lead outreach" without duplicate campaign condition fields', async () => {
    mockApi(
      routes({
        [LIST]: { body: page([]) },
        [`${A}/preview`]: { body: preview({ count: 5 }) },
      }),
    )
    renderAt('/campaign/automations')
    fireEvent.click(await screen.findByRole('button', { name: /New automation/ }))

    const drawer = await screen.findByRole('dialog', { name: 'New automation' })
    const starters = await within(drawer).findByRole('list', { name: 'Starting points' })
    fireEvent.click(within(starters).getByRole('button', { name: /Multi-channel lead outreach/ }))

    expect(within(drawer).getByLabelText(/Name/)).toHaveValue('Multi-channel lead outreach')
    expect(within(drawer).queryByLabelText('Campaign name contains')).not.toBeInTheDocument()
    expect(
      within(drawer).queryByRole('group', { name: 'Member of campaign' }),
    ).not.toBeInTheDocument()
    expect(within(drawer).getByRole('group', { name: 'Combine lists' })).toBeInTheDocument()
    expect(within(drawer).getByRole('region', { name: 'Action 1' })).toBeInTheDocument()
    expect(within(drawer).getByRole('region', { name: 'Action 2' })).toBeInTheDocument()
    expect(within(drawer).getByRole('region', { name: 'Action 3' })).toBeInTheDocument()
  })

  it('hands high scorers to sales once a person is picked, with conditions and existing leads', async () => {
    const previews: { include_existing: boolean; conditions: unknown }[] = []
    const created: unknown[] = []
    mockApi(
      routes({
        [LIST]: { body: page([automation()]) },
        [`${A}/preview`]: (init) => {
          const body = JSON.parse(String(init.body)) as (typeof previews)[number]
          previews.push(body)
          return {
            body: body.include_existing
              ? preview({
                  count: 12,
                  leads: [
                    { lead_id: 'x1', lead_number: 'LD-000001', lead_name: 'Asha Rao' },
                    { lead_id: 'x2', lead_number: 'LD-000002', lead_name: null },
                  ],
                })
              : preview({ already_matching: 12 }),
          }
        },
        [A]: (init) => {
          created.push(JSON.parse(String(init.body)))
          if (created.length === 1)
            return {
              status: 409,
              body: apiError('conflict', 'An automation with this name already exists.'),
            }
          return { status: 201, body: automation({ id: 'a9', name: 'High scorers', version: 1 }) }
        },
      }),
    )
    renderAt('/campaign/automations')
    fireEvent.click(await screen.findByRole('button', { name: /New automation/ }))
    const drawer = await screen.findByRole('dialog', { name: 'New automation' })
    fireEvent.click(
      await within(drawer).findByRole('button', { name: /Hand high scorers to sales/ }),
    )

    expect(within(drawer).getByLabelText('Score reaches')).toHaveValue(70)
    const assign = within(drawer).getByRole('region', { name: 'Action 1' })
    const followUp = within(drawer).getByRole('region', { name: 'Action 2' })
    expect(within(followUp).getByLabelText('Follow-up')).toHaveValue('Call this high-scoring lead')
    expect(within(followUp).getByLabelText('Due in (hours)')).toHaveValue(4)

    // The person is still to pick: the preview asks about the follow-up alone.
    const box = within(drawer).getByRole('status', { name: 'Who it would catch' })
    expect(await within(box).findByText('Would catch no leads now.')).toBeInTheDocument()
    expect(box).toHaveTextContent('12 leads already match and will be left alone.')
    expect(previews.at(-1)).toMatchObject({
      trigger_type: 'score_reached',
      trigger_config: { min_score: 70 },
      actions: [
        { type: 'create_follow_up', title: 'Call this high-scoring lead', due_in_hours: 4 },
      ],
    })

    fireEvent.click(within(drawer).getByLabelText('Also apply to leads who already match'))
    expect(
      await within(box).findByText('Would catch 12 leads now: Asha Rao, LD-000002 …'),
    ).toBeInTheDocument()

    fireEvent.click(within(drawer).getByRole('button', { name: /Add conditions/ }))
    fireEvent.click(
      within(within(drawer).getByRole('group', { name: 'Rating' })).getByRole('button', {
        name: 'Hot',
      }),
    )
    await waitFor(() => expect(previews.at(-1)?.conditions).toEqual({ rating: ['Hot'] }))

    fireEvent.click(within(drawer).getByRole('button', { name: 'Create automation' }))
    expect(within(drawer).getByRole('alert')).toHaveTextContent('Action 1: Pick a person.')
    expect(created).toHaveLength(0)

    fireEvent.change(within(assign).getByLabelText('Person'), { target: { value: 'Ravi Kumar' } })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Create automation' }))
    expect(await within(drawer).findByRole('alert')).toHaveTextContent(
      'An automation with this name already exists.',
    )
    fireEvent.change(within(drawer).getByLabelText(/Name/), { target: { value: 'High scorers' } })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Create automation' }))
    expect(await screen.findByText(/Automation "High scorers" created/)).toBeInTheDocument()
    expect(created.at(-1)).toEqual({
      name: 'High scorers',
      description: '',
      trigger_type: 'score_reached',
      trigger_config: { min_score: 70 },
      conditions: { rating: ['Hot'] },
      actions: [
        { type: 'assign_owner', user_id: 'u9' },
        { type: 'create_follow_up', title: 'Call this high-scoring lead', due_in_hours: 4 },
      ],
      include_existing: true,
    })
  })
})

describe('Automation page', () => {
  it('sums it up, shows the saved preview, runs it now and pages through the history', async () => {
    let runNow = 0
    const { calls } = mockApi(
      routes({
        [`${A}/a1`]: {
          body: automation({
            active: true,
            activated_at: '2026-11-22T05:00:00Z',
            conditions: { rating: ['Hot'] },
          }),
        },
        [`${A}/a1/preview`]: {
          body: preview({
            last_7_days: 5,
            actions: [
              { type: 'send_message', will_do: 4, skipped: [{ reason: 'No phone', count: 1 }] },
              { type: 'assign_owner', will_do: 5, skipped: [] },
            ],
          }),
        },
        [RUNS]: {
          body: page(
            [
              run('r1'),
              run('r2', {
                lead_name: null,
                status: 'partial',
                outcome: [
                  {
                    action: 'send_message',
                    result: 'skipped',
                    reason: 'The lead has not opted in to WhatsApp.',
                  },
                  { action: 'assign_owner', result: 'ok', reason: null },
                ],
              }),
              run('r3', {
                status: 'skipped',
                outcome: [],
                error: 'The lead was archived before the run.',
              }),
            ],
            4,
          ),
        },
        [`${A}/a1/runs?limit=25&offset=3`]: {
          body: page(
            [
              run('r4', {
                lead_name: 'Bala Iyer',
                status: 'failed',
                outcome: [
                  { action: 'send_message', result: 'failed', reason: 'WhatsApp did not answer.' },
                ],
              }),
            ],
            4,
          ),
        },
        [`${A}/a1/runs?status=failed&limit=25&offset=0`]: {
          body: page([run('r4', { lead_name: 'Bala Iyer', status: 'failed' })]),
        },
        [`${A}/a1/run-now`]: () => {
          runNow += 1
          return { body: { handled: 3, done: 2, partial: 0, failed: 1, skipped: 0 } }
        },
      }),
    )
    renderAt('/campaign/automations/a1')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Welcome new leads on WhatsApp' }),
    ).toBeInTheDocument()

    const how = screen.getByRole('region', { name: 'How it works' })
    expect(how).toHaveTextContent('When a new lead arrives')
    expect(within(how).getByText('Rating: Hot')).toBeInTheDocument()
    const steps = within(how).getByRole('list', { name: 'Actions' })
    expect(
      await within(steps).findByText('Send the WhatsApp template “Welcome”'),
    ).toBeInTheDocument()
    expect(within(steps).getByText('Assign to Ravi Kumar')).toBeInTheDocument()

    const box = screen.getByRole('status', { name: 'Who it would catch now' })
    expect(
      await within(box).findByText('Would have caught 5 leads in the last 7 days.'),
    ).toBeInTheDocument()
    expect(box).toHaveTextContent('Send WhatsApp: 1 skipped: No phone')

    const history = screen.getByRole('region', { name: 'Run history' })
    expect(await within(history).findAllByRole('link', { name: 'Asha Rao' })).toHaveLength(2)
    expect(within(history).getAllByText('New lead')).toHaveLength(3)
    expect(within(history).getByText('LD-000002')).toBeInTheDocument()
    expect(within(within(history).getByRole('table')).getByText('Partly done')).toBeInTheDocument()
    expect(history).toHaveTextContent(
      'Send WhatsApp: Skipped — The lead has not opted in to WhatsApp.',
    )
    expect(within(history).getByText('The lead was archived before the run.')).toBeInTheDocument()
    expect(within(history).getByText('Showing 3 of 4')).toBeInTheDocument()

    fireEvent.click(within(history).getByRole('button', { name: 'Load more' }))
    expect(await within(history).findByText(/WhatsApp did not answer\./)).toBeInTheDocument()
    expect(within(history).queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()

    fireEvent.click(
      within(within(history).getByRole('group', { name: 'Run status' })).getByText('Failed'),
    )
    await waitFor(() =>
      expect(within(history).queryAllByRole('link', { name: 'Asha Rao' })).toHaveLength(0),
    )
    expect(within(history).getByRole('link', { name: 'Bala Iyer' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Run now' }))
    const modal = await screen.findByRole('dialog', { name: 'Run now' })
    fireEvent.click(within(modal).getByRole('button', { name: 'Run now' }))
    expect(await screen.findByRole('status', { name: 'Ran now' })).toHaveTextContent(
      'Ran now. Handled 3 leads: 2 done, 1 failed.',
    )
    expect(runNow).toBe(1)
    await waitFor(() => expect(sent(calls, `${A}/a1/preview`)).toHaveLength(2))
  })

  it('edits it, sending only what changed with the version', async () => {
    const patches: unknown[] = []
    let current = automation()
    mockApi(
      routes({
        [`${A}/a1`]: (init) => {
          if (init.method === 'PATCH') {
            patches.push(JSON.parse(String(init.body)))
            current = automation({
              name: 'Nudge quiet leads',
              trigger_type: 'no_response',
              trigger_config: { hours: 48 },
              version: 4,
            })
          }
          return { body: current }
        },
        [`${A}/a1/preview`]: { body: preview() },
        [`${A}/preview`]: { body: preview({ already_matching: 3 }) },
        [RUNS]: { body: page([]) },
      }),
    )
    renderAt('/campaign/automations/a1')
    fireEvent.click(await screen.findByRole('button', { name: /Edit/ }))
    const drawer = await screen.findByRole('dialog', { name: 'Edit automation' })
    expect(within(drawer).queryByRole('list', { name: 'Starting points' })).not.toBeInTheDocument()
    fireEvent.change(within(drawer).getByLabelText(/Name/), {
      target: { value: 'Nudge quiet leads' },
    })
    fireEvent.change(within(drawer).getByLabelText('When this happens'), {
      target: { value: 'A lead gets no response' },
    })
    fireEvent.change(within(drawer).getByLabelText('Hours without a response'), {
      target: { value: '48' },
    })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Automation saved')).toBeInTheDocument()
    expect(patches).toEqual([
      {
        version: 3,
        name: 'Nudge quiet leads',
        trigger_type: 'no_response',
        trigger_config: { hours: 48 },
      },
    ])
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Nudge quiet leads' }),
    ).toBeInTheDocument()
  })

  it('offers Run now only once it is switched on', async () => {
    mockApi(
      routes({
        [`${A}/a1`]: { body: automation() },
        [`${A}/a1/preview`]: { body: preview({ last_7_days: 0 }) },
        [RUNS]: { body: page([]) },
      }),
    )
    renderAt('/campaign/automations/a1')
    expect(await screen.findByRole('button', { name: 'Run now' })).toBeDisabled()
    expect(screen.getByRole('switch', { name: 'Welcome new leads on WhatsApp' })).toHaveAttribute(
      'aria-checked',
      'false',
    )
    expect(await screen.findByText('It has not acted on any lead yet.')).toBeInTheDocument()
  })
})

describe('Read-only', () => {
  it('shows automations, their preview and history, but no way to change or run them', async () => {
    signInWith(['marketing:view', 'sales:view'])
    mockApi(
      routes({
        [LIST]: { body: page([automation({ active: true })]) },
        [`${A}/a1`]: { body: automation({ active: true }) },
        [`${A}/a1/preview`]: { body: preview({ last_7_days: 7 }) },
        [RUNS]: { body: page([run('r1')]) },
      }),
    )
    renderAt('/campaign/automations')
    const cards = await screen.findByRole('region', { name: 'Automations' })
    expect(within(cards).getByText('On')).toBeInTheDocument()
    expect(within(cards).queryByRole('switch')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /New automation/ })).not.toBeInTheDocument()

    fireEvent.click(within(cards).getByRole('link', { name: 'Welcome new leads on WhatsApp' }))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Welcome new leads on WhatsApp' }),
    ).toBeInTheDocument()
    expect(
      await screen.findByText('Would have caught 7 leads in the last 7 days.'),
    ).toBeInTheDocument()
    const history = screen.getByRole('region', { name: 'Run history' })
    expect(await within(history).findByRole('link', { name: 'Asha Rao' })).toBeInTheDocument()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Run now' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Edit/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Delete/ })).not.toBeInTheDocument()
  })
})

describe('AI call results and the newer actions', () => {
  it('acts on a completed AI call: fills its answers, qualifies, and cleans up lists and labels', async () => {
    const created: unknown[] = []
    mockApi(
      routes({
        [LIST]: { body: page([]) },
        [`${A}/preview`]: { body: preview() },
        [A]: (init) => {
          created.push(JSON.parse(String(init.body)))
          return { status: 201, body: automation({ id: 'a9', name: 'After the call' }) }
        },
      }),
    )
    renderAt('/campaign/automations')
    fireEvent.click(await screen.findByRole('button', { name: /New automation/ }))
    const drawer = await screen.findByRole('dialog', { name: 'New automation' })
    fireEvent.click(await within(drawer).findByRole('button', { name: /Start from scratch/ }))
    fireEvent.change(within(drawer).getByLabelText(/Name/), { target: { value: 'After the call' } })
    fireEvent.change(within(drawer).getByLabelText('When this happens'), {
      target: { value: 'An AI call is completed' },
    })
    expect(within(drawer).getByText('None picked: any outcome or disposition.')).toBeInTheDocument()
    const outcomes = within(drawer).getByRole('group', { name: 'Call outcome (optional)' })
    fireEvent.click(within(outcomes).getByRole('button', { name: 'Connected' }))
    const dispositions = within(drawer).getByRole('group', { name: 'Lead disposition (optional)' })
    fireEvent.click(within(dispositions).getByRole('button', { name: 'Hot lead' }))
    fireEvent.click(within(dispositions).getByRole('button', { name: 'Warm lead' }))

    const doThis = (n: number, value: string) =>
      fireEvent.change(
        within(within(drawer).getByRole('region', { name: `Action ${n}` })).getByLabelText(
          'Do this',
        ),
        { target: { value } },
      )
    doThis(1, 'Fill in answers from the AI call')
    const fill = within(drawer).getByRole('region', { name: 'Action 1' })
    expect(within(fill).getByText(/Only empty fields are filled/)).toBeInTheDocument()
    fireEvent.click(within(fill).getByLabelText('Replace what is already filled in'))
    expect(within(fill).getByText(/replace what the sales team entered/)).toBeInTheDocument()

    const add = () => fireEvent.click(within(drawer).getByRole('button', { name: /Add an action/ }))
    add()
    doThis(2, 'Set the qualification')
    fireEvent.change(
      within(within(drawer).getByRole('region', { name: 'Action 2' })).getByLabelText(
        'Qualification',
      ),
      { target: { value: 'Qualified' } },
    )
    add()
    doThis(3, 'Remove from a list')
    fireEvent.change(
      within(within(drawer).getByRole('region', { name: 'Action 3' })).getByLabelText('List'),
      { target: { value: 'Re-engage' } },
    )
    add()
    doThis(4, 'Remove a label')
    fireEvent.click(within(drawer).getByRole('button', { name: 'Create automation' }))
    expect(within(drawer).getByRole('alert')).toHaveTextContent('Action 4: Write the label.')
    fireEvent.change(
      within(within(drawer).getByRole('region', { name: 'Action 4' })).getByLabelText('Label'),
      { target: { value: 'Cold' } },
    )
    fireEvent.click(within(drawer).getByRole('button', { name: 'Create automation' }))
    await waitFor(() => expect(created).toHaveLength(1))
    expect(created[0]).toEqual({
      name: 'After the call',
      description: '',
      trigger_type: 'ai_call_completed',
      trigger_config: { outcomes: ['connected'], dispositions: ['hot_lead', 'warm_lead'] },
      conditions: null,
      actions: [
        { type: 'apply_call_answers', overwrite: true },
        { type: 'set_qualification', qualification: 'Qualified' },
        { type: 'remove_from_list', list_id: 'l1' },
        { type: 'remove_label', label: 'Cold' },
      ],
      include_existing: false,
    })
  })

  it('tells a site-visit message which visit placeholders it can use', async () => {
    mockApi(routes({ [LIST]: { body: page([]) }, [`${A}/preview`]: { body: preview() } }))
    renderAt('/campaign/automations')
    fireEvent.click(await screen.findByRole('button', { name: /New automation/ }))
    const drawer = await screen.findByRole('dialog', { name: 'New automation' })
    fireEvent.click(await within(drawer).findByRole('button', { name: /Start from scratch/ }))
    const action = within(drawer).getByRole('region', { name: 'Action 1' })
    expect(within(action).queryByText(/\{visit_date\}/)).not.toBeInTheDocument()
    fireEvent.change(within(drawer).getByLabelText('When this happens'), {
      target: { value: 'A site visit is coming up' },
    })
    expect(
      within(action).getByText(/\{visit_date\}, \{visit_time\} and \{visit_host\}/),
    ).toBeInTheDocument()
  })

  it('describes the new trigger and actions in plain words on its page', async () => {
    mockApi(
      routes({
        [`${A}/a1`]: {
          body: automation({
            trigger_type: 'ai_call_completed',
            trigger_config: { outcomes: ['no_answer', 'busy'], dispositions: [] },
            actions: [
              { type: 'apply_call_answers', overwrite: false },
              { type: 'remove_from_list', list_id: 'l1' },
              { type: 'remove_label', label: 'Cold' },
              { type: 'set_qualification', qualification: 'Unqualified' },
            ],
          }),
        },
        [`${A}/a1/preview`]: { body: preview() },
        [RUNS]: { body: { items: [], total: 0 } },
      }),
    )
    renderAt('/campaign/automations/a1')
    expect(
      await screen.findByText('When an AI call is completed (no answer or busy)'),
    ).toBeInTheDocument()
    expect(
      await screen.findByText(
        'Fill in budget, BHK and timeline from the latest AI call, where they are empty',
      ),
    ).toBeInTheDocument()
    expect(screen.getByText('Remove from the list “Re-engage”')).toBeInTheDocument()
    expect(screen.getByText('Remove the label “Cold”')).toBeInTheDocument()
    expect(screen.getByText('Set the qualification to Unqualified')).toBeInTheDocument()
  })
})
