import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@shared/components'
import { startSession } from '../../../../shared/auth/session'
import { apiError } from '../../../../test/mockApi'
import type { Row } from '@modules/admin/foundation/foundationApi'
import ConstructionPlanningPage from './ConstructionPlanningPage'
import { daysBetween, nextVersion, sequenceOf, wbsRef } from './constructionApi'

type Fields = Record<string, unknown>
type Call = { method: string; path: string; query: URLSearchParams; body: unknown }
type Refusal = { status: number; code: string; message: string }

const summary = {
  property_inventory: { status: 'not_started', records: 0 },
  construction_planning: { status: 'in_progress', records: 5 },
  feasibility_budget: { status: 'not_started', records: 0 },
  cost_codes_finance: { status: 'not_started', records: 0 },
  commercial_mortgage: { status: 'not_started', records: 0 },
}

const WBS: Row[] = [
  {
    id: 'w1',
    number: 1,
    code: 'WBS-001',
    wbs_code: '2',
    name: 'Substructure',
    parent_id: null,
    parent_code: null,
    cost_code_id: 'c1',
    cost_code: '4100',
    owner: 'Daniel Wilson',
    status: 'approved',
    sort_order: 0,
  },
  {
    id: 'w2',
    number: 2,
    code: 'WBS-002',
    wbs_code: '2.1',
    name: 'Excavation',
    parent_id: 'w1',
    parent_code: '2',
    cost_code_id: null,
    cost_code: null,
    owner: null,
    status: 'draft',
    sort_order: 1,
  },
]
const ACTIVITIES: Row[] = [
  {
    id: 'a1',
    number: 1,
    code: 'ACT-001',
    name: 'Site handover',
    wbs_package_id: 'w1',
    wbs_code: '2',
    planned_start: '2027-01-01',
    planned_finish: '2027-01-10',
    duration_days: 10,
    responsible_person: null,
    is_milestone: true,
    external_predecessor: 'Land possession',
    predecessors: [],
    sort_order: 0,
    status: 'complete',
  },
  {
    id: 'a2',
    number: 2,
    code: 'ACT-002',
    name: 'Excavation',
    wbs_package_id: 'w2',
    wbs_code: '2.1',
    planned_start: '2027-01-11',
    planned_finish: '2027-01-30',
    duration_days: 20,
    responsible_person: 'Daniel Wilson',
    is_milestone: false,
    external_predecessor: null,
    predecessors: [
      {
        activity_id: 'a1',
        dependency_type: 'FS',
        lag_days: 0,
        code: 'ACT-001',
        name: 'Site handover',
      },
    ],
    sort_order: 1,
    status: 'planned',
  },
]
const MILESTONES: Row[] = [
  {
    id: 'm2',
    number: 2,
    code: 'MS-002',
    name: 'Excavation done',
    phase: 'Phase 1',
    target_date: '2027-01-30',
    owner: null,
    status: 'planned',
    sort_order: 2,
    linked_activity_id: 'a2',
    linked_activity: 'Excavation',
    achieved_on: null,
  },
  {
    id: 'm1',
    number: 1,
    code: 'MS-001',
    name: 'Site mobilization',
    phase: 'Phase 1',
    target_date: '2027-01-01',
    owner: 'Daniel Wilson',
    status: 'achieved',
    sort_order: 1,
    linked_activity_id: null,
    linked_activity: null,
    achieved_on: '2027-01-02',
  },
]

function server(
  options: {
    baselines?: Fields[]
    refuse?: Record<string, Refusal>
  } = {},
) {
  const data: Record<string, Row[]> = {
    'wbs-packages': WBS.map((r) => ({ ...r })),
    'schedule-activities': ACTIVITIES.map((r) => ({ ...r })),
    'schedule-milestones': MILESTONES.map((r) => ({ ...r })),
    'cost-codes': [{ id: 'c1', code: '4100', name: 'Earthwork' }],
  }
  const baselines = options.baselines ?? []
  const calls: Call[] = []
  const send = (status: number, body: unknown) =>
    new Response(status === 204 ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = new URL(String(input))
      const method = init.method ?? 'GET'
      const path = url.pathname.replace('/api/v1/projects/p1', '')
      const body = init.body ? (JSON.parse(String(init.body)) as unknown) : undefined
      calls.push({ method, path, query: url.searchParams, body })
      const refused = options.refuse?.[`${method} ${path}`]
      if (refused) return send(refused.status, apiError(refused.code, refused.message))

      if (path === '/planning-summary') return send(200, summary)
      if (path === '/schedule-baselines') {
        if (method === 'POST') {
          const row = { id: 'b-new', status: 'draft', ...(body as Fields) }
          baselines.unshift(row)
          return send(201, row)
        }
        return send(200, baselines)
      }
      const action = /^\/schedule-baselines\/(\w[\w-]*)\/(submit|approve)$/.exec(path)
      if (action) {
        const found = baselines.find((b) => b.id === action[1])
        if (found) found.status = action[2] === 'submit' ? 'awaiting_approval' : 'approved'
        return send(200, found)
      }

      const m = /^\/([a-z-]+)(?:\/(\w+))?$/.exec(path)
      const rows = m ? data[m[1]] : undefined
      if (!m || !rows) throw new Error(`Unexpected request: ${method} ${url.pathname}`)
      if (method === 'POST') {
        const row = { id: `new${rows.length}`, code: 'NEW-001', ...(body as Fields) }
        rows.push(row)
        return send(201, row)
      }
      if (method === 'PUT') return send(200, { id: m[2], ...(body as Fields) })
      if (method === 'DELETE') return send(204, null)
      const limit = Number(url.searchParams.get('limit') ?? 10)
      const offset = Number(url.searchParams.get('offset') ?? 0)
      return send(200, {
        items: rows.slice(offset, offset + limit),
        total: rows.length,
        limit,
        offset,
      })
    }),
  )
  return calls
}

const where = (calls: Call[], method: string, path: string) =>
  calls.filter((c) => c.method === method && c.path === path)

function renderPage() {
  return render(
    <ToastProvider>
      <ConstructionPlanningPage projectId="p1" />
    </ToastProvider>,
  )
}

beforeEach(() => {
  startSession(
    {
      id: 'u1',
      name: 'Ada Admin',
      email: 'ada@acme.test',
      roleLabel: 'Administrator',
      organization: 'Acme',
      projects: 'All projects',
      permissions: ['roles:manage'],
    },
    'admin-token',
    900,
  )
})

describe('Construction planning helpers', () => {
  it('formats WBS references, versions and durations', () => {
    expect(wbsRef('2.1')).toBe('WBS-02.1')
    expect(wbsRef('10')).toBe('WBS-10')
    expect(nextVersion([])).toBe('V1.0')
    expect(nextVersion([{ version: 'V1.0' } as never, { version: 'V2.1' } as never])).toBe('V3.0')
    expect(daysBetween('2027-01-01', '2027-01-20')).toBe(20)
    expect(daysBetween('2027-01-20', '2027-01-01')).toBeNull()
  })

  it('orders the sequence and marks the first step not achieved as current', () => {
    const { steps } = sequenceOf(MILESTONES)
    expect(steps.map((s) => [s.row.id, s.state])).toEqual([
      ['m1', 'done'],
      ['m2', 'current'],
    ])
  })
})

describe('Construction Planning & WBS page', () => {
  it('shows the figures, the sequence and the work packages', async () => {
    server({ baselines: [{ id: 'b1', version: 'V1.0', status: 'awaiting_approval' }] })
    renderPage()
    expect(
      await screen.findByRole('heading', { name: 'Construction Planning & WBS' }),
    ).toBeInTheDocument()
    expect((await screen.findAllByText(/V1\.0/)).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Awaiting approval').length).toBeGreaterThan(0)
    expect(screen.getByText('Project scope baseline')).toBeInTheDocument()
    expect(screen.getByText('In progress', { selector: 'span' })).toBeInTheDocument()

    const sequence = screen.getByRole('list', { name: 'Baseline activity sequence' })
    const steps = within(sequence).getAllByRole('listitem')
    expect(steps[0]).toHaveTextContent('Site mobilization')
    expect(steps[1]).toHaveAttribute('aria-current', 'step')

    const table = await screen.findByRole('table', { name: 'Work breakdown structure' })
    expect(within(table).getByText('2.1 • Excavation')).toBeInTheDocument()
    expect(within(table).getByText('WBS-02.1')).toBeInTheDocument()
    expect(within(table).getByText('Project')).toBeInTheDocument()
    expect(within(table).getByText('4100')).toBeInTheDocument()
    expect(
      screen.getByText(/Proposed planning baseline structure: link WBS packages to cost codes/),
    ).toBeInTheDocument()
  })

  it('adds a work package under a parent with a cost code', async () => {
    const calls = server()
    renderPage()
    await screen.findByRole('table', { name: 'Work breakdown structure' })
    fireEvent.click(screen.getByRole('button', { name: /Add work package/ }))
    fireEvent.change(await screen.findByLabelText(/WBS code/), { target: { value: '2.2' } })
    fireEvent.change(screen.getByLabelText(/^Work package/), { target: { value: 'Piling' } })
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText(/^Parent/), {
      target: { value: '2 • Substructure' },
    })
    fireEvent.change(within(dialog).getByLabelText(/^Cost code/), {
      target: { value: '4100 • Earthwork' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save work package' }))
    expect(await screen.findByText('Work package added')).toBeInTheDocument()
    expect(where(calls, 'POST', '/wbs-packages')[0].body).toMatchObject({
      wbs_code: '2.2',
      name: 'Piling',
      parent_id: 'w1',
      cost_code_id: 'c1',
      status: 'draft',
      sort_order: '0',
    })
  })

  it('shows the activities with their predecessors and adds one with a dependency', async () => {
    const calls = server()
    renderPage()
    fireEvent.click(await screen.findByRole('tab', { name: 'Activity baseline' }))
    const table = await screen.findByRole('table', { name: 'Activity baseline' })
    expect(within(table).getByText('Land possession')).toBeInTheDocument()
    expect(within(table).getAllByText('Site handover')).toHaveLength(2)
    expect(within(table).getAllByText('ACT-001').length).toBe(2)
    expect(within(table).getByText('WBS-02.1')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Add activity/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Save activity' }))
    expect(await screen.findByText('Enter activity.')).toBeInTheDocument()
    expect(where(calls, 'POST', '/schedule-activities')).toHaveLength(0)

    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText(/^Activity/), {
      target: { value: 'Foundation' },
    })
    fireEvent.change(within(dialog).getByLabelText(/^WBS package/), {
      target: { value: '2.1 • Excavation' },
    })
    fireEvent.change(within(dialog).getByLabelText(/^Planned start/), {
      target: { value: '2027-02-01' },
    })
    fireEvent.change(within(dialog).getByLabelText(/^Planned finish/), {
      target: { value: '2027-02-20' },
    })
    expect(within(dialog).getByLabelText(/^Duration \(days\)/)).toHaveValue('20')
    fireEvent.change(within(dialog).getByLabelText(/^Milestone/), { target: { value: 'Yes' } })
    fireEvent.click(within(dialog).getByRole('button', { name: /Add predecessor/ }))
    fireEvent.change(within(dialog).getByLabelText('Predecessor 1'), {
      target: { value: 'ACT-002 • Excavation' },
    })
    fireEvent.change(within(dialog).getByLabelText('Dependency type 1'), {
      target: { value: 'Start-to-start' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save activity' }))
    expect(await screen.findByText('Activity added')).toBeInTheDocument()
    expect(where(calls, 'POST', '/schedule-activities')[0].body).toEqual({
      name: 'Foundation',
      wbs_package_id: 'w2',
      planned_start: '2027-02-01',
      planned_finish: '2027-02-20',
      duration_days: 20,
      responsible_person: null,
      is_milestone: true,
      external_predecessor: null,
      predecessors: [{ activity_id: 'a2', dependency_type: 'SS', lag_days: 0 }],
      sort_order: 0,
      status: 'planned',
    })
  })

  it('keeps the predecessors when an activity is changed', async () => {
    const calls = server()
    renderPage()
    fireEvent.click(await screen.findByRole('tab', { name: 'Activity baseline' }))
    fireEvent.click(await screen.findByRole('button', { name: 'View or edit activity ACT-002' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByLabelText('Dependency type 1')).toHaveValue('Finish-to-start')
    fireEvent.change(within(dialog).getByLabelText(/^Responsible person/), {
      target: { value: 'Asha' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Activity saved')).toBeInTheDocument()
    expect(where(calls, 'PUT', '/schedule-activities/a2')[0].body).toMatchObject({
      responsible_person: 'Asha',
      predecessors: [{ activity_id: 'a1', dependency_type: 'FS', lag_days: 0 }],
    })
  })

  it('shows the milestones and links one to an activity', async () => {
    const calls = server()
    renderPage()
    fireEvent.click(await screen.findByRole('tab', { name: 'Milestones' }))
    const table = await screen.findByRole('table', { name: 'Milestones' })
    expect(within(table).getByText('MS-01')).toBeInTheDocument()
    expect(within(table).getByText('1 Jan 2027')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Add milestone/ }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText(/^Milestone/), { target: { value: 'Handover' } })
    fireEvent.change(within(dialog).getByLabelText(/^Target date/), {
      target: { value: '2028-06-01' },
    })
    fireEvent.change(within(dialog).getByLabelText(/^Linked activity/), {
      target: { value: 'ACT-001 • Site handover' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save milestone' }))
    expect(await screen.findByText('Milestone added')).toBeInTheDocument()
    expect(where(calls, 'POST', '/schedule-milestones')[0].body).toMatchObject({
      name: 'Handover',
      target_date: '2028-06-01',
      linked_activity_id: 'a1',
      status: 'planned',
    })
  })

  it('creates, submits and approves a baseline', async () => {
    const calls = server()
    renderPage()
    const submit = await screen.findByRole('button', { name: 'Submit baseline' })
    expect(submit).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Approve baseline' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Create baseline' }))
    expect(screen.getByLabelText('Baseline version')).toHaveValue('V1.0')
    fireEvent.click(screen.getByRole('button', { name: 'Save draft baseline' }))
    expect(await screen.findByText('Baseline V1.0 created')).toBeInTheDocument()
    expect(where(calls, 'POST', '/schedule-baselines')[0].body).toEqual({
      version: 'V1.0',
      status: 'draft',
      notes: null,
    })

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Submit baseline' })).toBeEnabled(),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Submit baseline' }))
    expect(await screen.findByText('Baseline V1.0 submitted')).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Approve baseline' })).toBeEnabled(),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Approve baseline' }))
    expect(await screen.findByText('Baseline V1.0 approved')).toBeInTheDocument()
    expect(where(calls, 'POST', '/schedule-baselines/b-new/approve')).toHaveLength(1)
  })

  it("shows the server's reason when a baseline cannot be submitted", async () => {
    server({
      baselines: [{ id: 'b1', version: 'V1.0', status: 'draft' }],
      refuse: {
        'POST /schedule-baselines/b1/submit': {
          status: 422,
          code: 'unprocessable',
          message: 'Schedule activity dependencies cannot contain a cycle.',
        },
      },
    })
    renderPage()
    const submit = await screen.findByRole('button', { name: 'Submit baseline' })
    await waitFor(() => expect(submit).toBeEnabled())
    fireEvent.click(submit)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Schedule activity dependencies cannot contain a cycle.',
    )
  })
})
