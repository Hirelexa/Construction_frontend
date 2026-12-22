import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../../app/App'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { resetProject } from '../../../shared/project/project'
import { apiError, bodyOf, mockApi, type Call } from '../../../test/mockApi'

const P = '/projects/pid'
const T = `${P}/message-templates`
const A = `${P}/campaign-assets`
const S = `${P}/outreach-settings`
const PROJECTS = '/projects?limit=20&offset=0'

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
  approval: 'approved',
  approval_note: '',
  approved_by_name: null,
  approved_at: null,
  changed_by_name: 'Praveena K',
  uses_visit: false,
  asset_ids: [],
  ...over,
})

const asset = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  name: `Brochure ${id}`,
  kind: 'brochure',
  url: null,
  file_name: `${id}.pdf`,
  content_type: 'application/pdf',
  size_bytes: 2_500_000,
  scan_status: 'clean',
  archived: false,
  created_by_name: 'Praveena K',
  created_at: '2026-11-20T05:00:00Z',
  version: 1,
  ...over,
})

const settings = (over: Record<string, unknown> = {}) => ({
  version: 0,
  approval_required: false,
  cost_whatsapp: null,
  cost_sms: null,
  cost_email: null,
  cost_call: null,
  updated_at: null,
  updated_by_name: null,
  ...over,
})

const routes = (over: Routes = {}): Routes => ({
  [PROJECTS]: { body: page([{ id: 'pid', name: 'Cedar' }]) },
  [`${T}?limit=20&offset=0`]: { body: page([template()]) },
  [`${A}?archived=false&limit=20`]: { body: page([]) },
  [S]: { body: settings() },
  [`${T}/preview`]: { body: { subject: null, body: 'Preview', sample: true } },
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

describe('Template approval', () => {
  it('shows only the empty-state action when there are no templates', async () => {
    mockApi(routes({ [`${T}?limit=20&offset=0`]: { body: page([]) } }))
    renderAt('/campaign/templates')

    expect(await screen.findByText('No templates yet')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /New template/ })).toHaveLength(1)
  })

  it('shows the status and approves or rejects with a note; the writer is refused', async () => {
    let current = template({ approval: 'pending', changed_by_name: 'Ravi Kumar' })
    let tries = 0
    const { calls } = mockApi(
      routes({
        [`${T}?limit=20&offset=0`]: () => ({ body: page([current]) }),
        [`${T}/t1/approval`]: (init) => {
          const body = JSON.parse(String(init.body)) as { decision: string; note: string }
          tries += 1
          if (body.decision === 'approve' && tries === 1)
            return {
              status: 409,
              body: apiError(
                'conflict',
                'Someone other than the person who wrote this template has to approve it.',
              ),
            }
          current = template({
            approval: body.decision === 'approve' ? 'approved' : 'rejected',
            approval_note: body.note,
            approved_by_name: 'Asha Rao',
            approved_at: '2026-11-25T05:00:00Z',
            version: 2,
          })
          return { body: current }
        },
      }),
    )
    renderAt('/campaign/templates')
    const cards = await screen.findByRole('region', { name: 'Templates' })
    expect(await within(cards).findByText('Waiting for approval')).toBeInTheDocument()
    expect(within(cards).getByText(/Written by Ravi Kumar/)).toBeInTheDocument()

    fireEvent.click(within(cards).getByRole('button', { name: 'Approve Open house invite' }))
    expect(
      await screen.findByText(
        'Someone other than the person who wrote this template has to approve it.',
      ),
    ).toBeInTheDocument()

    fireEvent.click(within(cards).getByRole('button', { name: 'Reject Open house invite' }))
    const modal = await screen.findByRole('dialog', { name: 'Reject template' })
    fireEvent.change(within(modal).getByLabelText('Rejection note'), {
      target: { value: 'Add the RERA number.' },
    })
    fireEvent.click(within(modal).getByRole('button', { name: 'Reject' }))
    expect(await within(cards).findByText('Rejected')).toBeInTheDocument()
    expect(
      within(cards).getByText(/Rejected by Asha Rao.*Add the RERA number\./),
    ).toBeInTheDocument()
    expect(sent(calls, `${T}/t1/approval`).map(bodyOf)).toEqual([
      { version: 1, decision: 'approve', note: '' },
      { version: 1, decision: 'reject', note: 'Add the RERA number.' },
    ])
  })
})

describe('Sending settings', () => {
  it('saves approval and the cost per message, and checks the amounts first', async () => {
    const puts: unknown[] = []
    mockApi(
      routes({
        [S]: (init) => {
          if (init.method !== 'PUT') return { body: settings() }
          puts.push(JSON.parse(String(init.body)))
          return {
            body: settings({ version: 1, approval_required: true, cost_whatsapp: '0.80' }),
          }
        },
      }),
    )
    renderAt('/campaign/templates')
    const panel = await screen.findByRole('region', { name: 'Sending settings' })
    expect(await within(panel).findByText(/Never saved/)).toBeInTheDocument()
    fireEvent.click(within(panel).getByLabelText('Templates need approval'))
    fireEvent.change(within(panel).getByLabelText('Cost per WhatsApp message (₹)'), {
      target: { value: '0.805' },
    })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save settings' }))
    expect(within(panel).getByRole('alert')).toHaveTextContent('at most 2 decimals')
    expect(puts).toHaveLength(0)

    fireEvent.change(within(panel).getByLabelText('Cost per WhatsApp message (₹)'), {
      target: { value: '0.80' },
    })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save settings' }))
    expect(await screen.findByText('Sending settings saved')).toBeInTheDocument()
    expect(puts).toEqual([
      {
        version: 0,
        approval_required: true,
        cost_whatsapp: '0.80',
        cost_sms: null,
        cost_email: null,
        cost_call: null,
      },
    ])
  })
})

describe('Content library', () => {
  it('lists items, adds a link and a file, archives one and downloads a clean file', async () => {
    const items = [asset('a1'), asset('a2', { scan_status: 'pending', name: 'Floor plans' })]
    const created = vi.fn()
    URL.createObjectURL = vi.fn(() => 'blob:asset')
    URL.revokeObjectURL = vi.fn()
    const { calls } = mockApi(
      routes({
        [`${A}?archived=false&limit=20`]: () => ({ body: page(items) }),
        [`${A}/links`]: (init) => {
          const body = JSON.parse(String(init.body)) as Record<string, string>
          created(body)
          const made = asset('a3', { ...body, file_name: null, size_bytes: null })
          items.push(made)
          return { status: 201, body: made }
        },
        [`${A}/files`]: (init) => {
          const form = init.body as FormData
          created({ name: form.get('name'), kind: form.get('kind'), file: form.get('file') })
          return { status: 201, body: asset('a4', { scan_status: 'pending', name: 'Price list' }) }
        },
        [`${A}/a1/file`]: { body: {} },
        [`${A}/a1`]: { body: asset('a1', { archived: true, version: 2 }) },
      }),
    )
    renderAt('/campaign/templates')
    const content = await screen.findByRole('region', { name: 'Content' })
    expect(await within(content).findByText('Brochure a1')).toBeInTheDocument()
    expect(within(content).getByText('Waiting for virus scan')).toBeInTheDocument()
    expect(within(content).getByText('a1.pdf · 2.4 MB')).toBeInTheDocument()
    // A file still being scanned cannot be downloaded yet.
    expect(within(content).getAllByRole('button', { name: /^Download/ })).toHaveLength(1)

    fireEvent.click(within(content).getByRole('button', { name: 'Download Brochure a1' }))
    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled())

    fireEvent.click(within(content).getByRole('button', { name: /Add content/ }))
    let modal = await screen.findByRole('dialog', { name: 'Add content' })
    fireEvent.click(within(modal).getByRole('button', { name: 'Link' }))
    fireEvent.change(within(modal).getByLabelText('Link address'), {
      target: { value: 'youtube.com/x' },
    })
    fireEvent.change(within(modal).getByLabelText('Content name'), {
      target: { value: 'Walkthrough' },
    })
    fireEvent.change(within(modal).getByLabelText('Content kind'), { target: { value: 'Video' } })
    fireEvent.click(within(modal).getByRole('button', { name: 'Add' }))
    expect(within(modal).getByRole('alert')).toHaveTextContent('https://')
    fireEvent.change(within(modal).getByLabelText('Link address'), {
      target: { value: 'https://youtube.com/x' },
    })
    fireEvent.click(within(modal).getByRole('button', { name: 'Add' }))
    expect(await screen.findByText('"Walkthrough" added')).toBeInTheDocument()
    expect(created).toHaveBeenLastCalledWith({
      name: 'Walkthrough',
      kind: 'video',
      url: 'https://youtube.com/x',
    })

    fireEvent.click(within(content).getByRole('button', { name: /Add content/ }))
    modal = await screen.findByRole('dialog', { name: 'Add content' })
    const input = within(modal).getByTestId('file-input')
    fireEvent.change(input, {
      target: { files: [new File(['x'], 'notes.txt', { type: 'text/plain' })] },
    })
    expect(within(modal).getByRole('alert')).toHaveTextContent('Only PDF, PNG or JPEG')
    const pdf = new File(['%PDF'], 'Price list.pdf', { type: 'application/pdf' })
    fireEvent.change(input, { target: { files: [pdf] } })
    expect(within(modal).getByLabelText('Content name')).toHaveValue('Price list')
    fireEvent.change(within(modal).getByLabelText('Content kind'), {
      target: { value: 'Price list' },
    })
    fireEvent.click(within(modal).getByRole('button', { name: 'Add' }))
    expect(
      await screen.findByText('"Price list" added. It is waiting for the virus scan.'),
    ).toBeInTheDocument()
    expect(created).toHaveBeenLastCalledWith({ name: 'Price list', kind: 'price_list', file: pdf })

    fireEvent.click(within(content).getByRole('button', { name: 'Archive Brochure a1' }))
    expect(await screen.findByText('"Brochure a1" archived')).toBeInTheDocument()
    expect(bodyOf(sent(calls, `${A}/a1`, 'PATCH')[0])).toEqual({ version: 1, archived: true })
  })
})

describe('Template drawer content and placeholders', () => {
  it('offers the new placeholders and sends up to 3 content items', async () => {
    const previews: unknown[] = []
    const saved: unknown[] = []
    mockApi(
      routes({
        [`${A}?archived=false&limit=20`]: {
          body: page([
            asset('a1'),
            asset('a2'),
            asset('a3', { scan_status: 'pending' }),
            asset('a4'),
            asset('a5', { scan_status: 'infected' }),
          ]),
        },
        [`${T}/preview`]: (init) => {
          previews.push(JSON.parse(String(init.body)))
          return { body: { subject: null, body: 'Hi Asha', sample: true } }
        },
        [T]: (init) => {
          const body = JSON.parse(String(init.body)) as Record<string, unknown>
          saved.push(body)
          return { status: 201, body: template({ id: 't2', name: body.name }) }
        },
      }),
    )
    renderAt('/campaign/templates')
    fireEvent.click(await screen.findByRole('button', { name: /New template/ }))
    const drawer = await screen.findByRole('dialog', { name: 'New template' })
    const chips = within(drawer).getByRole('group', { name: 'Insert a placeholder' })
    for (const p of ['project_city', 'project_address', 'visit_date', 'visit_time', 'visit_host'])
      expect(within(chips).getByRole('button', { name: `{${p}}` })).toBeInTheDocument()
    expect(within(drawer).getByText(/filled only in automations/)).toBeInTheDocument()

    fireEvent.change(within(drawer).getByLabelText(/^Name/), { target: { value: 'Brochure' } })
    fireEvent.change(within(drawer).getByLabelText(/Message/), {
      target: { value: 'Hi {first_name} from {project_city}' },
    })
    expect(within(drawer).getByText(/own tracked link/)).toBeInTheDocument()
    expect(await within(drawer).findByText(/waiting for virus scan/)).toBeInTheDocument()
    expect(within(drawer).queryByLabelText('Send Brochure a5')).not.toBeInTheDocument()
    for (const id of ['a1', 'a2', 'a3'])
      fireEvent.click(within(drawer).getByLabelText(`Send Brochure ${id}`))
    expect(within(drawer).getByLabelText('Send Brochure a4')).toBeDisabled()
    await waitFor(() =>
      expect(previews.at(-1)).toEqual({
        channel: 'whatsapp',
        subject: null,
        body: 'Hi {first_name} from {project_city}',
        asset_ids: ['a1', 'a2', 'a3'],
      }),
    )
    fireEvent.click(within(drawer).getByRole('button', { name: 'Create template' }))
    expect(await screen.findByText('Template "Brochure" created')).toBeInTheDocument()
    expect(saved[0]).toMatchObject({ asset_ids: ['a1', 'a2', 'a3'] })
  })
})

describe('Bulk consent on a list', () => {
  const list = {
    id: 'l1',
    name: 'November Property Expo',
    category: 'event',
    description: '',
    member_count: 2,
    created_by_name: 'Praveena K',
    created_at: '2026-11-20T05:00:00Z',
    updated_at: '2026-11-24T05:00:00Z',
    version: 1,
  }
  const lead = (id: string, first: string) => ({
    id,
    lead_number: `LD-${id}`,
    first_name: first,
    last_name: 'Sharma',
    email: null,
    phone: '+919876500000',
    status: 'Interested',
    qualification_status: 'Qualified',
    rating: 'Hot',
    source_id: null,
    source_name: null,
    sub_source_id: null,
    sub_source_name: null,
    campaign: null,
    owner_id: null,
    owner_name: null,
    next_follow_up_at: null,
    site_visit_count: 0,
    labels: [],
    duplicate_count: 0,
    is_favourite: false,
    archived: false,
    created_at: '2026-11-21T05:00:00Z',
    activity_at: '2026-11-21T05:00:00Z',
  })

  it('records consent for the whole list or the selected leads', async () => {
    const { calls } = mockApi({
      [PROJECTS]: { body: page([{ id: 'pid', name: 'Cedar' }]) },
      [`${P}/lead-lists/l1`]: { body: list },
      [`${P}/leads?list_id=l1&limit=25`]: {
        body: { items: [lead('a1', 'Rahul'), lead('a2', 'Priya')], next_cursor: null },
      },
      [`${P}/lead-consents/bulk`]: { body: { changed: 1, unchanged: 1, skipped: 0 } },
    })
    renderAt('/campaign/lists/l1')
    const members = await screen.findByRole('region', { name: 'Leads' })
    await within(members).findByText('Rahul Sharma')

    fireEvent.click(screen.getByRole('button', { name: /Record consent/ }))
    let modal = await screen.findByRole('dialog', { name: 'Record consent' })
    expect(within(modal).getByText('For everyone in November Property Expo')).toBeInTheDocument()
    fireEvent.click(
      within(within(modal).getByRole('group', { name: 'Consent channel' })).getByText('SMS'),
    )
    fireEvent.change(within(modal).getByLabelText('Consent source'), { target: { value: 'Form' } })
    fireEvent.change(within(modal).getByLabelText('Consent note'), {
      target: { value: 'Expo form' },
    })
    fireEvent.click(within(modal).getByRole('button', { name: 'Record consent' }))
    expect(await screen.findByText('Consent: 1 recorded, 1 unchanged')).toBeInTheDocument()

    fireEvent.click(within(members).getByRole('checkbox', { name: 'Select row a2' }))
    const bar = screen.getByText('1 selected').parentElement as HTMLElement
    fireEvent.click(within(bar).getByRole('button', { name: 'Record consent' }))
    modal = await screen.findByRole('dialog', { name: 'Record consent' })
    expect(within(modal).getByText('For 1 selected lead')).toBeInTheDocument()
    fireEvent.click(
      within(within(modal).getByRole('group', { name: 'Consent' })).getByText('Opted out'),
    )
    expect(within(modal).queryByLabelText('Replace opt-outs')).not.toBeInTheDocument()
    fireEvent.click(within(modal).getByRole('button', { name: 'Record consent' }))
    await waitFor(() => expect(sent(calls, `${P}/lead-consents/bulk`)).toHaveLength(2))

    expect(sent(calls, `${P}/lead-consents/bulk`).map(bodyOf)).toEqual([
      {
        list_id: 'l1',
        channel: 'sms',
        status: 'opted_in',
        source: 'form',
        note: 'Expo form',
        replace_opt_outs: false,
      },
      {
        lead_ids: ['a2'],
        channel: 'whatsapp',
        status: 'opted_out',
        source: 'manual',
        note: '',
        replace_opt_outs: false,
      },
    ])
  })
})
