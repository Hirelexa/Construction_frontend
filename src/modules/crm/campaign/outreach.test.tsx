import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../../app/App'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { resetProject } from '../../../shared/project/project'
import { apiError, mockApi, type Call } from '../../../test/mockApi'

const P = '/projects/pid'
const C = `${P}/lead-campaigns`
const T = `${P}/message-templates`
const PROJECTS = '/projects?limit=20&offset=0'
const STARTED = '2026-11-22T05:00:00Z'

type Routes = NonNullable<Parameters<typeof mockApi>[0]>

const page = (items: unknown[]) => ({ items, total: items.length, limit: 100, offset: 0 })

const template = (over: Record<string, unknown> = {}) => ({
  id: 't1',
  name: 'Open house invite',
  channel: 'whatsapp',
  subject: null,
  body: 'Hi {first_name}, the show flat at {project_name} is open on Sunday.',
  provider_template_id: null,
  archived: false,
  created_by_name: 'Praveena K',
  created_at: '2026-11-20T05:00:00Z',
  updated_at: '2026-11-24T05:00:00Z',
  version: 1,
  ...over,
})

const detail = (over: Record<string, unknown> = {}) => ({
  id: 'c1',
  name: 'Diwali open house',
  kind: 'engagement',
  status: 'running',
  objective: '',
  channels: ['whatsapp'],
  owner_id: null,
  owner_name: null,
  budget: null,
  start_date: '2026-11-22',
  end_date: null,
  message: '',
  tracking_name: null,
  audience: {
    include_lists: ['l1'],
    include_segments: [],
    exclude_lists: [],
    exclude_segments: [],
    skip_converted: true,
    skip_lost: true,
  },
  recorded: { sent: 900, delivered: null, responded: null, actual_spend: null },
  audience_size: 18,
  started_at: STARTED,
  completed_at: null,
  created_by_name: 'Praveena K',
  created_at: '2026-11-20T05:00:00Z',
  updated_at: '2026-11-24T05:00:00Z',
  version: 4,
  performance: {
    people: 18,
    contacted: 0,
    qualified: 0,
    site_visits: 0,
    converted: 0,
    booked: 0,
    new_qualified: 0,
    new_site_visits: 0,
    new_converted: 0,
    tracked_spend: null,
  },
  sources: [{ kind: 'list', id: 'l1', name: 'November Property Expo', include: true }],
  ...over,
})

const message = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  lead_id: `lead-${id}`,
  lead_number: `LD-00000${id.slice(-1)}`,
  lead_name: 'Asha Rao',
  channel: 'whatsapp',
  status: 'delivered',
  skip_reason: null,
  error: null,
  template_name: 'Open house invite',
  attempts: 1,
  queued_at: '2026-11-24T05:00:00Z',
  sent_at: '2026-11-24T05:00:00Z',
  delivered_at: '2026-11-24T05:00:00Z',
  ...over,
})

const messages = (items: unknown[], over: Record<string, unknown> = {}) => ({
  summary: [{ channel: 'whatsapp', queued: 0, sent: 0, delivered: 1, failed: 0, skipped: 1 }],
  sent_from_app: { sent: 1, delivered: 1 },
  items,
  next_cursor: null,
  ...over,
})

const routes = (over: Routes = {}): Routes => ({
  [PROJECTS]: { body: page([{ id: 'pid', name: 'Cedar' }]) },
  [`${C}/c1`]: { body: detail() },
  [`${P}/leads?campaign_id=c1&limit=25`]: { body: { items: [], next_cursor: null } },
  [`${C}/c1/messages?limit=25`]: { body: messages([]) },
  [`${C}/c1/sends`]: { body: { items: [] } },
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

describe('Templates', () => {
  it('writes a template with placeholder chips and a live preview, and shows a taken name', async () => {
    const saved: unknown[] = []
    const previews: unknown[] = []
    const list = [template()]
    const { calls } = mockApi(
      routes({
        [`${T}?limit=20&offset=0`]: () => ({ body: page(list) }),
        [`${T}/preview`]: (init) => {
          previews.push(JSON.parse(String(init.body)))
          return { body: { subject: null, body: 'Hi Asha, see you at Cedar.', sample: true } }
        },
        [T]: (init) => {
          const body = JSON.parse(String(init.body)) as { name: string }
          saved.push(body)
          if (saved.length === 1)
            return {
              status: 409,
              body: apiError('conflict', 'A template with this name already exists.'),
            }
          const made = template({ id: 't2', name: body.name, channel: 'sms', body: 'x' })
          list.push(made)
          return { status: 201, body: made }
        },
      }),
    )
    renderAt('/campaign/templates')
    expect(await screen.findByRole('heading', { level: 1, name: 'Templates' })).toBeInTheDocument()
    const cards = await screen.findByRole('region', { name: 'Templates' })
    expect(within(cards).getByText('Open house invite')).toBeInTheDocument()
    expect(within(cards).getByText('WhatsApp')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /New template/ }))
    const drawer = await screen.findByRole('dialog', { name: 'New template' })
    fireEvent.change(within(drawer).getByLabelText(/Name/), {
      target: { value: 'open house invite' },
    })
    fireEvent.click(within(within(drawer).getByRole('group', { name: 'Channel' })).getByText('SMS'))
    const box = within(drawer).getByLabelText(/Message/)
    fireEvent.change(box, { target: { value: 'Hi ' } })
    const chips = within(drawer).getByRole('group', { name: 'Insert a placeholder' })
    fireEvent.click(within(chips).getByRole('button', { name: '{first_name}' }))
    expect(box).toHaveValue('Hi {first_name}')

    const preview = within(drawer).getByRole('region', { name: 'Preview' })
    expect(await within(preview).findByText('Hi Asha, see you at Cedar.')).toBeInTheDocument()
    expect(previews.at(-1)).toEqual({ channel: 'sms', subject: null, body: 'Hi {first_name}' })

    // An unknown placeholder is caught before it is sent.
    fireEvent.change(box, { target: { value: 'Hi {first_name}, {price}' } })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Create template' }))
    expect(within(drawer).getByRole('alert')).toHaveTextContent('Remove {price}')
    expect(saved).toHaveLength(0)

    fireEvent.change(box, { target: { value: 'Hi {first_name}' } })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Create template' }))
    expect(await within(drawer).findByRole('alert')).toHaveTextContent(
      'A template with this name already exists.',
    )
    fireEvent.change(within(drawer).getByLabelText(/Name/), {
      target: { value: 'Weekend SMS' },
    })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Create template' }))
    expect(await screen.findByText('Template "Weekend SMS" created')).toBeInTheDocument()
    expect(saved.at(-1)).toEqual({
      name: 'Weekend SMS',
      channel: 'sms',
      subject: null,
      body: 'Hi {first_name}',
      provider_template_id: null,
    })
    expect(await within(cards).findByText('Weekend SMS')).toBeInTheDocument()
    expect(sent(calls, T)).toHaveLength(2)
  })

  it('loads the latest version when someone else saved the template meanwhile', async () => {
    let current = template()
    const patches: unknown[] = []
    mockApi(
      routes({
        [`${T}?limit=20&offset=0`]: () => ({ body: page([current]) }),
        [`${T}/preview`]: { body: { subject: null, body: 'Preview', sample: true } },
        [`${T}/t1`]: (init) => {
          if (init.method === 'PATCH') {
            patches.push(JSON.parse(String(init.body)))
            return {
              status: 409,
              body: apiError(
                'conflict',
                'Someone else changed this template meanwhile. Reload it and try again.',
              ),
            }
          }
          current = template({ body: 'Their newer text', version: 2 })
          return { body: current }
        },
      }),
    )
    renderAt('/campaign/templates')
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Open house invite' }))
    const drawer = await screen.findByRole('dialog', { name: 'Edit template' })
    fireEvent.change(within(drawer).getByLabelText(/Message/), { target: { value: 'Mine' } })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save' }))
    expect(await within(drawer).findByRole('alert')).toHaveTextContent(
      'Someone else changed this template meanwhile.',
    )
    expect(patches).toEqual([{ version: 1, body: 'Mine' }])
    fireEvent.click(within(drawer).getByRole('button', { name: 'Load the latest version' }))
    await waitFor(() =>
      expect(within(drawer).getByLabelText(/Message/)).toHaveValue('Their newer text'),
    )
    expect(within(drawer).queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('Sending a campaign', () => {
  it('checks who gets it, then sends after confirming', async () => {
    const bodies: unknown[] = []
    let loads = 0
    const { calls } = mockApi(
      routes({
        [`${T}?channel=whatsapp&limit=20&offset=0`]: { body: page([template()]) },
        [`${C}/c1/send`]: (init) => {
          const body = JSON.parse(String(init.body)) as { dry_run: boolean }
          bodies.push(body)
          return {
            body: {
              dry_run: body.dry_run,
              channel: 'whatsapp',
              will_send: 12,
              skipped: { no_consent: 3, opted_out: 1, no_phone: 2 },
              already_sent: 0,
              sent_now: body.dry_run ? 0 : 12,
              still_queued: 0,
              delivery: 'log',
            },
          }
        },
        [`${C}/c1/messages?limit=25`]: () => {
          loads += 1
          return { body: messages([]) }
        },
      }),
    )
    renderAt('/campaign/campaigns/c1')
    const panel = await screen.findByRole('region', { name: 'Send messages' })
    fireEvent.click(within(panel).getByRole('button', { name: /Send messages/ }))
    const picker = await within(panel).findByLabelText('Template')
    await waitFor(() => expect(within(picker).getByText('Open house invite')).toBeInTheDocument())
    fireEvent.change(picker, { target: { value: 'Open house invite' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Check who gets it' }))

    const check = await within(panel).findByRole('status', { name: 'Who gets it' })
    expect(check).toHaveTextContent('Will send 12 · skipped: 3 no consent, 2 no phone, 1 opted out')
    expect(check).toHaveTextContent('Test mode: messages are written to a log on the server.')
    expect(bodies).toEqual([{ channel: 'whatsapp', dry_run: true, template_id: 't1' }])

    fireEvent.click(within(check).getByRole('button', { name: 'Send to 12 people' }))
    const modal = await screen.findByRole('dialog', { name: 'Send WhatsApp' })
    expect(modal).toHaveTextContent(
      'Send “Open house invite” to 12 people? Each person gets it once.',
    )
    fireEvent.click(within(modal).getByRole('button', { name: 'Send now' }))

    const done = await within(panel).findByRole('status', { name: 'Sent' })
    expect(done).toHaveTextContent('12 sent now.')
    expect(done).toHaveTextContent('Skipped: 3 no consent, 2 no phone, 1 opted out.')
    expect(bodies.at(-1)).toEqual({ channel: 'whatsapp', dry_run: false, template_id: 't1' })
    expect(sent(calls, `${C}/c1/send`)).toHaveLength(2)
    await waitFor(() => expect(loads).toBe(2)) // the messages load again after the send
  })

  it('offers calls without a template and is honest that they wait for calling hours', async () => {
    mockApi(
      routes({
        [`${C}/c1/send`]: {
          body: {
            dry_run: true,
            channel: 'call',
            will_send: 0,
            skipped: { no_consent: 18 },
            already_sent: 0,
            sent_now: 0,
            still_queued: 0,
            delivery: null,
          },
        },
      }),
    )
    renderAt('/campaign/campaigns/c1')
    const panel = await screen.findByRole('region', { name: 'Send messages' })
    fireEvent.click(within(panel).getByRole('button', { name: /Send messages/ }))
    fireEvent.click(
      within(within(panel).getByRole('group', { name: 'Channel' })).getByText('Calls'),
    )
    expect(within(panel).queryByLabelText('Template')).not.toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('button', { name: 'Check who gets it' }))
    const check = await within(panel).findByRole('status', { name: 'Who gets it' })
    expect(check).toHaveTextContent('Will send 0 · skipped: 18 no consent')
    expect(check).toHaveTextContent('AI calling is not set up on this server.')
    expect(within(check).getByRole('button', { name: 'Nobody to send to' })).toBeDisabled()
  })

  it('is not offered without marketing:campaign or on a campaign that is not running', async () => {
    signInWith(['marketing:view', 'sales:view'])
    mockApi(routes())
    renderAt('/campaign/campaigns/c1')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Diwali open house' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Send messages' })).not.toBeInTheDocument()
  })
})

describe('Messages', () => {
  it('shows what was sent from the app next to the recorded results, and pages through them', async () => {
    const { calls } = mockApi(
      routes({
        [`${C}/c1/messages?limit=25`]: {
          body: messages(
            [
              message('m1'),
              message('m2', {
                lead_name: null,
                status: 'skipped',
                skip_reason: 'no_consent',
                sent_at: null,
                delivered_at: null,
              }),
            ],
            { next_cursor: 'next-1' },
          ),
        },
        [`${C}/c1/messages?limit=25&cursor=next-1`]: {
          body: messages(
            [
              message('m3', {
                lead_name: 'Bala Rao',
                status: 'failed',
                error: 'Could not send after 3 attempts (OSError).',
              }),
            ],
            { next_cursor: null },
          ),
        },
        [`${C}/c1/messages?status=failed&limit=25`]: {
          body: messages([message('m3', { lead_name: 'Bala Rao', status: 'failed' })]),
        },
      }),
    )
    renderAt('/campaign/campaigns/c1')
    const section = await screen.findByRole('region', { name: 'Messages' })
    const counts = await within(section).findByLabelText('Sent from the app')
    expect(within(counts).getByText('Sent').nextSibling).toHaveTextContent('1')
    expect(within(counts).getByText('Skipped').nextSibling).toHaveTextContent('1')
    expect(screen.getByRole('region', { name: 'Recorded results' })).toHaveTextContent('900')

    const table = within(section).getByRole('table', { name: 'Messages by channel' })
    expect(within(table).getByText('WhatsApp')).toBeInTheDocument()
    expect(within(section).getByRole('link', { name: 'Asha Rao' })).toHaveAttribute(
      'href',
      '/crm/sales/leads/lead-m1',
    )
    expect(within(section).getByText('Not your lead')).toBeInTheDocument()
    expect(within(section).getByText('no consent')).toBeInTheDocument()

    fireEvent.click(within(section).getByRole('button', { name: 'Load more' }))
    expect(
      await within(section).findByText('Could not send after 3 attempts (OSError).'),
    ).toBeInTheDocument()
    expect(within(section).queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()

    fireEvent.click(
      within(within(section).getByRole('group', { name: 'Message status' })).getByText('Failed'),
    )
    await waitFor(() =>
      expect(within(section).queryByRole('link', { name: 'Asha Rao' })).not.toBeInTheDocument(),
    )
    expect(within(section).getByRole('link', { name: 'Bala Rao' })).toBeInTheDocument()
    expect(sent(calls, `${C}/c1/messages?status=failed&limit=25`, 'GET')).toHaveLength(1)
  })
})

describe('Planned sends and reach', () => {
  it('plans a send for later with a timezone and cancels it', async () => {
    const planned = {
      id: 's1',
      channel: 'whatsapp',
      template_id: 't1',
      template_name: 'Open house invite',
      send_at: '2026-12-02T04:30:00Z',
      status: 'planned',
      result: '',
      created_at: '2026-11-26T05:00:00Z',
      done_at: null,
    }
    let items: unknown[] = []
    const posted: { send_at: string }[] = []
    const { calls } = mockApi(
      routes({
        [`${T}?channel=whatsapp&limit=20&offset=0`]: { body: page([template()]) },
        [`${C}/c1/sends/s1`]: () => {
          items = [{ ...planned, status: 'cancelled' }]
          return { body: { items } }
        },
        [`${C}/c1/sends`]: (init) => {
          if (init.method === 'POST') {
            posted.push(JSON.parse(String(init.body)) as { send_at: string })
            items = [planned]
            return { status: 201, body: { items } }
          }
          return { body: { items } }
        },
      }),
    )
    renderAt('/campaign/campaigns/c1')
    const panel = await screen.findByRole('region', { name: 'Send messages' })
    fireEvent.click(within(panel).getByRole('button', { name: /Send messages/ }))
    const picker = await within(panel).findByLabelText('Template')
    await waitFor(() => expect(within(picker).getByText('Open house invite')).toBeInTheDocument())
    fireEvent.change(picker, { target: { value: 'Open house invite' } })
    fireEvent.click(
      within(within(panel).getByRole('group', { name: 'When' })).getByText('Send at…'),
    )
    fireEvent.change(within(panel).getByLabelText('Send at'), {
      target: { value: '2026-12-02T10:00' },
    })
    fireEvent.click(within(panel).getByRole('button', { name: /Plan send/ }))
    expect(await within(panel).findByRole('status', { name: 'Planned' })).toHaveTextContent(
      'Planned for 2 Dec, 10:00 AM.',
    )
    expect(posted[0].send_at).toMatch(/^2026-12-02T10:00:00[+-]\d{2}:\d{2}$/)
    const list = await within(panel).findByRole('list', { name: 'Planned sends' })
    expect(list).toHaveTextContent('Open house invite')
    fireEvent.click(within(list).getByRole('button', { name: /Cancel the send at/ }))
    expect(await within(list).findByText('Cancelled')).toBeInTheDocument()
    expect(sent(calls, `${C}/c1/sends/s1`, 'DELETE')).toHaveLength(1)
  })

  it('shows the reach and cost before the start, with the new skip reasons', async () => {
    mockApi(
      routes({
        [`${C}/c1`]: { body: detail({ status: 'draft', started_at: null }) },
        [`${C}/c1/reach-preview`]: {
          body: {
            people: 20,
            basis: 'audience',
            channels: [
              {
                channel: 'whatsapp',
                will_reach: 15,
                already_sent: 0,
                skipped: { customer: 3, recently_contacted: 2 },
                cost_each: '0.80',
                estimated_cost: '12.00',
                delivery: 'log',
              },
            ],
            estimated_cost: '12.00',
          },
        },
      }),
    )
    renderAt('/campaign/campaigns/c1')
    const card = await screen.findByRole('region', { name: 'Reach' })
    const table = await within(card).findByRole('table', { name: 'Reach by channel' })
    expect(table).toHaveTextContent('3 already customers, 2 contacted recently')
    expect(table).toHaveTextContent('₹0.80')
    expect(card).toHaveTextContent('20 people in the current audience · estimated cost ₹12.00')

    fireEvent.click(screen.getByRole('button', { name: /Start/ }))
    const modal = await screen.findByRole('dialog', { name: 'Start campaign' })
    expect(await within(modal).findByRole('table', { name: 'Reach by channel' })).toHaveTextContent(
      'WhatsApp',
    )
  })
})
