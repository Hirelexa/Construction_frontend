import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { endSession, startSession } from '../../shared/auth/session'
import { resetProject, setProjects } from '../../shared/project/project'
import { bodyOf, mockApi, type Call } from '../../test/mockApi'
import { localDate } from './portals/site/today'

const page = <T,>(items: T[]) => ({ items, total: items.length, limit: 100, offset: 0 })
const PROJECTS = page([{ id: 'p1', code: 'CED', name: 'Cedar', city: 'Pune', status: 'active' }])
const sent = (calls: Call[], path: string, method: string) =>
  calls.filter((c) => c.url.endsWith(path) && (c.init.method ?? 'GET') === method)

function signIn(hrms: string[]) {
  startSession(
    {
      id: 'u1',
      name: 'Test User',
      email: 'user@acme.test',
      organization: 'Acme Builders',
      roleLabel: 'Member',
      projects: 'All projects',
      permissions: [],
      modules: ['hrms'],
      modulePermissions: { crm: [], hrms },
    },
    'tok',
    600,
  )
}

function renderAt(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

const LINE = {
  id: 'plan1',
  project_id: 'p1',
  project_name: 'Cedar',
  work_site_id: 's1',
  work_site_name: 'Gate 1',
  activity_id: null,
  activity_name: null,
  trade_id: 't1',
  trade_name: 'Mason',
  skill_level: null,
  required_count: 5,
  start_date: '2026-12-01',
  end_date: null,
  shift_id: null,
  shift_name: null,
  estimated_daily_cost: null,
  status: 'active',
  created_at: '2026-12-01T00:00:00Z',
}
const COVERAGE = {
  on: '2026-12-10',
  required: 5,
  deployed: 3,
  present: 2,
  shortage: 2,
  trades: [
    { trade_id: 't1', trade_name: 'Mason', planned: 5, deployed: 3, present: 2, shortage: 2 },
  ],
  items: [{ ...LINE, deployed: 3, present: 2, shortage: 2 }],
  total: 1,
  limit: 100,
  offset: 0,
}
const REQUISITION = {
  id: 'r1',
  project_id: 'p1',
  project_name: 'Cedar',
  work_site_id: 's1',
  work_site_name: 'Gate 1',
  activity_id: null,
  activity_name: null,
  trade_id: 't1',
  trade_name: 'Mason',
  skill_level: null,
  required_count: 4,
  needed_from: '2026-12-12',
  duration_days: 10,
  priority: 'urgent',
  fulfillment_mode: 'contractor',
  justification: 'Slab casting next week',
  status: 'pending',
  requested_by_account: 'a2',
  decided_at: null,
  decision_note: null,
  fulfilled_at: null,
  created_at: '2026-12-10T00:00:00Z',
  can_cancel: true,
}
const TRANSFER = {
  id: 'x1',
  worker_id: 'w1',
  worker_code: 'W-000001',
  worker_name: 'Ravi Kumar',
  from_allocation_id: 'a1',
  to_allocation_id: null,
  from_project_name: 'Cedar',
  to_project_name: 'Oak',
  from_site_name: 'Gate 1',
  to_site_name: 'Oak gate',
  from_work_order_no: 'WO-001',
  to_work_order_id: 'wo2',
  to_work_order_no: 'WO-002',
  effective_date: '2026-12-15',
  reason: 'Oak needs masons',
  status: 'requested',
  requested_by_account: 'a2',
  decided_at: null,
  decision_note: null,
  created_at: '2026-12-10T00:00:00Z',
  can_cancel: true,
}
const WORKFORCE = {
  '/hrms/manpower-plans/projects': { body: [{ id: 'p1', name: 'Cedar' }] },
  '/projects?limit=20&offset=0': { body: PROJECTS },
  '/hrms/workforce/workers?limit=20&offset=0': { body: page([]) },
  '/hrms/workforce/work-orders?limit=20&offset=0': { body: page([]) },
  '/hrms/workforce/allocations?limit=20&offset=0': { body: page([]) },
  '/hrms/workforce/trades?limit=20&offset=0': {
    body: page([{ id: 't1', code: 'MASON', name: 'Mason', status: 'active' }]),
  },
  '/hrms/labour/contractors?limit=20&offset=0': { body: page([]) },
  '/work-sites': { body: [] },
  '/hrms/workforce/inbox-counts': {
    body: {
      workers_to_verify: 0,
      muster_rolls_to_verify: 0,
      overtime_to_verify: 0,
      documents_expiring: 0,
      invoices_to_verify: 0,
    },
  },
}

describe('Manpower planning, requests and transfers', () => {
  beforeEach(() => {
    endSession()
    setProjects([{ id: 'p1', name: 'Cedar', subtitle: 'Pune' }])
    resetProject()
    window.localStorage.clear()
  })
  afterEach(() => {
    endSession()
    setProjects([])
    resetProject()
    window.localStorage.clear()
  })

  it('shows HR planned, deployed and shortage per trade', async () => {
    signIn(['hrms:worker_verify', 'hrms:manpower_plan', 'hrms:manpower_request'])
    mockApi({
      ...WORKFORCE,
      '/hrms/manpower-plans/coverage?limit=20&offset=0': { body: COVERAGE },
      '/hrms/manpower-plans?plan_status=active&limit=20&offset=0': { body: page([LINE]) },
    })
    renderAt('/hrms/workforce')
    fireEvent.click(await screen.findByRole('tab', { name: /Manpower plan/ }))

    const meters = await screen.findByRole('list', {
      name: 'Planned, deployed and shortage by trade',
    })
    expect(within(meters).getByText('Mason')).toBeInTheDocument()
    const bar = (name: string) => within(meters).getByRole('progressbar', { name })
    expect(bar('Mason planned')).toHaveAttribute('aria-valuenow', '5')
    expect(bar('Mason deployed')).toHaveAttribute('aria-valuenow', '3')
    expect(bar('Mason shortage')).toHaveAttribute('aria-valuenow', '2')
    expect(within(meters).getByText('Shortage')).toBeInTheDocument()
  })

  it('lets HR add a plan line with a site, activity and shift', async () => {
    signIn(['hrms:worker_verify', 'hrms:manpower_plan', 'hrms:manpower_request'])
    const { calls } = mockApi({
      ...WORKFORCE,
      '/hrms/manpower-plans/coverage?limit=20&offset=0': {
        body: { ...COVERAGE, trades: [], items: [], total: 0 },
      },
      '/hrms/manpower-plans?plan_status=active&limit=20&offset=0': { body: page([]) },
      '/hrms/manpower-plans/options?project_id=p1': {
        body: {
          sites: [{ id: 's1', name: 'Gate 1' }],
          activities: [{ id: 'act1', code: 'SLAB', name: 'Slab casting' }],
          shifts: [{ id: 'sh1', name: 'Day' }],
        },
      },
      '/hrms/manpower-plans': { status: 201, body: LINE },
    })
    renderAt('/hrms/workforce')
    fireEvent.click(await screen.findByRole('tab', { name: /Manpower plan/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Add plan line' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add plan line' })
    await within(dialog).findByRole('option', { name: 'SLAB · Slab casting' })
    fireEvent.change(within(dialog).getByLabelText('Plan site'), { target: { value: 's1' } })
    fireEvent.change(within(dialog).getByLabelText('Plan activity'), { target: { value: 'act1' } })
    fireEvent.change(within(dialog).getByLabelText('Plan shift'), { target: { value: 'sh1' } })
    fireEvent.change(within(dialog).getByLabelText('Plan trade'), { target: { value: 't1' } })
    fireEvent.change(within(dialog).getByLabelText('Required workers'), { target: { value: '5' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(sent(calls, '/hrms/manpower-plans', 'POST')).toHaveLength(1))
    expect(bodyOf(sent(calls, '/hrms/manpower-plans', 'POST')[0])).toMatchObject({
      project_id: 'p1',
      work_site_id: 's1',
      activity_id: 'act1',
      shift_id: 'sh1',
      trade_id: 't1',
      required_count: 5,
      start_date: localDate(),
    })
  })

  it('lets HR approve a requisition with a note and requires a reason to reject a transfer', async () => {
    signIn(['hrms:worker_verify', 'hrms:manpower_plan', 'hrms:manpower_request'])
    const { calls } = mockApi({
      ...WORKFORCE,
      '/hrms/manpower-requisitions?requisition_status=pending&limit=20&offset=0': {
        body: page([REQUISITION]),
      },
      '/hrms/manpower-requisitions/r1/decision': { body: { ...REQUISITION, status: 'approved' } },
      '/hrms/workforce/transfers?transfer_status=requested&limit=20&offset=0': {
        body: page([TRANSFER]),
      },
      '/hrms/workforce/transfers/x1/decision': { body: { ...TRANSFER, status: 'rejected' } },
    })
    renderAt('/hrms/workforce')

    fireEvent.click(await screen.findByRole('tab', { name: /Requisitions/ }))
    expect(await screen.findByText('Slab casting next week')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
    fireEvent.change(screen.getByLabelText('Note for approve'), { target: { value: 'Use Apex' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm approve' }))
    await waitFor(() =>
      expect(sent(calls, '/hrms/manpower-requisitions/r1/decision', 'POST')).toHaveLength(1),
    )
    expect(bodyOf(sent(calls, '/hrms/manpower-requisitions/r1/decision', 'POST')[0])).toEqual({
      decision: 'approve',
      note: 'Use Apex',
    })

    fireEvent.click(screen.getByRole('tab', { name: /Transfers/ }))
    expect(await screen.findByText('Oak needs masons')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }))
    expect(screen.getByLabelText('Note for reject')).toBeRequired()
    fireEvent.change(screen.getByLabelText('Note for reject'), {
      target: { value: 'Gate is short too' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm reject' }))
    await waitFor(() =>
      expect(bodyOf(sent(calls, '/hrms/workforce/transfers/x1/decision', 'POST')[0])).toEqual({
        decision: 'reject',
        note: 'Gate is short too',
      }),
    )
  })

  it('lets a site manager request a transfer for a deployed worker', async () => {
    signIn(['hrms:attendance_record', 'hrms:allocation_manage', 'hrms:manpower_request'])
    const { calls } = mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      '/hrms/workforce/transfers/deployed?limit=20&offset=0': {
        body: page([
          {
            allocation_id: 'a1',
            worker_id: 'w1',
            worker_code: 'W-000001',
            worker_name: 'Ravi Kumar',
            trade_name: 'Mason',
            project_id: 'p1',
            project_name: 'Cedar',
            work_site_id: 's1',
            work_site_name: 'Gate 1',
            work_order_id: 'wo1',
            work_order_no: 'WO-001',
            start_date: '2026-12-01',
            end_date: null,
            transfer_open: false,
          },
        ]),
      },
      '/hrms/workforce/transfers/targets?allocation_id=a1': {
        body: [
          {
            work_order_id: 'wo2',
            work_order_no: 'WO-002',
            project_id: 'p2',
            project_name: 'Oak',
            start_date: '2026-11-01',
            end_date: null,
            sites: [{ id: 's9', name: 'Oak gate' }],
          },
        ],
      },
      '/hrms/workforce/transfers?limit=20&offset=0': { body: page([]) },
      '/hrms/workforce/transfers': { status: 201, body: TRANSFER },
    })
    renderAt('/hrms/site/transfers')

    expect(await screen.findByText('Ravi Kumar')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Request transfer' }))
    const dialog = await screen.findByRole('dialog', { name: 'Transfer Ravi Kumar' })
    await within(dialog).findByRole('option', { name: 'WO-002 · Oak' })
    fireEvent.change(within(dialog).getByLabelText('Target work order'), {
      target: { value: 'wo2' },
    })
    fireEvent.change(within(dialog).getByLabelText('Target site'), { target: { value: 's9' } })
    fireEvent.change(within(dialog).getByLabelText('Transfer reason'), {
      target: { value: 'Oak needs masons' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send to HR' }))
    await waitFor(() => expect(sent(calls, '/hrms/workforce/transfers', 'POST')).toHaveLength(1))
    expect(bodyOf(sent(calls, '/hrms/workforce/transfers', 'POST')[0])).toEqual({
      from_allocation_id: 'a1',
      to_work_order_id: 'wo2',
      to_site_id: 's9',
      effective_date: localDate(),
      reason: 'Oak needs masons',
    })
  })

  it('shows a site manager their shortages and sends a manpower request', async () => {
    signIn(['hrms:attendance_record', 'hrms:allocation_manage', 'hrms:manpower_request'])
    const { calls } = mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      '/hrms/manpower-plans/coverage?limit=20&offset=0': { body: COVERAGE },
      '/hrms/site/me/scope': {
        body: {
          as_of: '2026-12-10',
          assignments: [
            {
              project_id: 'p1',
              project_code: 'CED',
              project_name: 'Cedar',
              site_id: 's1',
              site_name: 'Gate 1',
              role: 'site_manager',
              valid_from: '2026-12-01',
              valid_to: null,
            },
          ],
        },
      },
      '/hrms/workforce/trades?limit=20&offset=0': {
        body: page([{ id: 't1', code: 'MASON', name: 'Mason', status: 'active' }]),
      },
      '/hrms/manpower-plans/options?project_id=p1': {
        body: { sites: [{ id: 's1', name: 'Gate 1' }], activities: [], shifts: [] },
      },
      '/hrms/manpower-requisitions?limit=20&offset=0': { body: page([]) },
      '/hrms/manpower-requisitions': { status: 201, body: REQUISITION },
    })
    renderAt('/hrms/site/manpower')

    expect(await screen.findByRole('progressbar', { name: 'Mason shortage' })).toHaveAttribute(
      'aria-valuenow',
      '2',
    )
    fireEvent.click(screen.getByRole('button', { name: 'Request workers' }))
    const dialog = await screen.findByRole('dialog', { name: 'Request workers' })
    await within(dialog).findByRole('option', { name: 'Mason' })
    fireEvent.change(within(dialog).getByLabelText('Request trade'), { target: { value: 't1' } })
    fireEvent.change(within(dialog).getByLabelText('Workers needed'), { target: { value: '4' } })
    fireEvent.change(within(dialog).getByLabelText('Request priority'), {
      target: { value: 'urgent' },
    })
    fireEvent.change(within(dialog).getByLabelText('Justification'), {
      target: { value: 'Slab casting next week' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send request' }))
    await waitFor(() => expect(sent(calls, '/hrms/manpower-requisitions', 'POST')).toHaveLength(1))
    expect(bodyOf(sent(calls, '/hrms/manpower-requisitions', 'POST')[0])).toMatchObject({
      project_id: 'p1',
      work_site_id: 's1',
      trade_id: 't1',
      required_count: 4,
      priority: 'urgent',
      justification: 'Slab casting next week',
    })
  })

  it('filters the plan lines by the chosen project and marks an ended line', async () => {
    signIn(['hrms:worker_verify', 'hrms:manpower_plan', 'hrms:manpower_request'])
    const ended = { ...LINE, id: 'plan2', start_date: '2026-01-01', end_date: '2026-01-31' }
    const { calls } = mockApi({
      ...WORKFORCE,
      '/hrms/manpower-plans/coverage?limit=20&offset=0': { body: COVERAGE },
      '/hrms/manpower-plans/coverage?project_id=p1&limit=20&offset=0': { body: COVERAGE },
      '/hrms/manpower-plans?plan_status=active&limit=20&offset=0': { body: page([LINE]) },
      '/hrms/manpower-plans?plan_status=active&project_id=p1&limit=20&offset=0': {
        body: page([LINE, ended]),
      },
    })
    renderAt('/hrms/workforce')
    fireEvent.click(await screen.findByRole('tab', { name: /Manpower plan/ }))
    const picker = await screen.findByLabelText('Coverage project')
    await within(picker).findByRole('option', { name: 'Cedar' })
    fireEvent.change(picker, { target: { value: 'p1' } })
    await waitFor(() =>
      expect(
        sent(
          calls,
          '/hrms/manpower-plans?plan_status=active&project_id=p1&limit=20&offset=0',
          'GET',
        ),
      ).toHaveLength(1),
    )
    expect(await screen.findByText('Ended')).toBeInTheDocument()
  })

  it('resets the add-plan form each time it opens', async () => {
    signIn(['hrms:worker_verify', 'hrms:manpower_plan', 'hrms:manpower_request'])
    mockApi({
      ...WORKFORCE,
      '/hrms/manpower-plans/coverage?limit=20&offset=0': {
        body: { ...COVERAGE, trades: [], items: [], total: 0 },
      },
      '/hrms/manpower-plans?plan_status=active&limit=20&offset=0': { body: page([]) },
      '/hrms/manpower-plans/options?project_id=p1': {
        body: { sites: [], activities: [], shifts: [] },
      },
    })
    renderAt('/hrms/workforce')
    fireEvent.click(await screen.findByRole('tab', { name: /Manpower plan/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Add plan line' }))
    let dialog = await screen.findByRole('dialog', { name: 'Add plan line' })
    await within(dialog).findByRole('option', { name: 'Mason' })
    fireEvent.change(within(dialog).getByLabelText('Plan trade'), { target: { value: 't1' } })
    fireEvent.change(within(dialog).getByLabelText('Plan skill level'), {
      target: { value: 'skilled' },
    })
    fireEvent.change(within(dialog).getByLabelText('Required workers'), { target: { value: '9' } })
    fireEvent.change(within(dialog).getByLabelText('Plan end date'), {
      target: { value: '2027-01-31' },
    })
    fireEvent.change(within(dialog).getByLabelText('Estimated daily cost'), {
      target: { value: '900' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    fireEvent.click(screen.getByRole('button', { name: 'Add plan line' }))
    dialog = await screen.findByRole('dialog', { name: 'Add plan line' })
    expect(within(dialog).getByLabelText('Plan project')).toHaveValue('p1')
    expect(within(dialog).getByLabelText('Plan trade')).toHaveValue('')
    expect(within(dialog).getByLabelText('Plan skill level')).toHaveValue('')
    expect(within(dialog).getByLabelText('Required workers')).toHaveValue(1)
    expect(within(dialog).getByLabelText('Plan start date')).toHaveValue(localDate())
    expect(within(dialog).getByLabelText('Plan end date')).toHaveValue('')
    expect(within(dialog).getByLabelText('Estimated daily cost')).toHaveValue('')
  })

  it('opens the tab named in the link from an HR notification', async () => {
    signIn(['hrms:worker_verify', 'hrms:manpower_plan', 'hrms:manpower_request'])
    mockApi({
      ...WORKFORCE,
      '/hrms/manpower-requisitions?requisition_status=pending&limit=20&offset=0': {
        body: page([REQUISITION]),
      },
    })
    renderAt('/hrms/workforce?tab=requisitions')
    expect(await screen.findByText('Slab casting next week')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Requisitions/ })).toHaveAttribute(
      'aria-selected',
      'true',
    )
  })

  it('offers a site manager Cancel only on the requests they may cancel', async () => {
    signIn(['hrms:attendance_record', 'hrms:allocation_manage', 'hrms:manpower_request'])
    mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      '/hrms/manpower-plans/coverage?limit=20&offset=0': { body: COVERAGE },
      '/hrms/site/me/scope': { body: { as_of: '2026-12-10', assignments: [] } },
      '/hrms/workforce/trades?limit=20&offset=0': { body: page([]) },
      '/hrms/manpower-requisitions?limit=20&offset=0': {
        body: page([
          REQUISITION,
          { ...REQUISITION, id: 'r2', justification: 'Asked by someone else', can_cancel: false },
        ]),
      },
    })
    renderAt('/hrms/site/manpower')

    const own = (await screen.findByText('Slab casting next week')).closest('li') as HTMLElement
    const other = screen.getByText('Asked by someone else').closest('li') as HTMLElement
    expect(within(own).getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
    expect(within(other).queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument()
  })
})
