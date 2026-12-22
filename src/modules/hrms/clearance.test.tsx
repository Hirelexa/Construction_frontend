import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { endSession, startSession } from '../../shared/auth/session'
import { resetProject, setProjects } from '../../shared/project/project'
import { addDays } from '../../shared/utils/format'
import { bodyOf, mockApi, type Call } from '../../test/mockApi'
import ClearancePanel from './ClearancePanel'
import { localDate } from './portals/site/today'

function renderAt(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

function signInAs(roleLabel: string, permissions: string[]) {
  startSession(
    {
      id: 'u1',
      name: 'Test User',
      email: 'test@acme.test',
      organization: 'Acme Builders',
      roleLabel,
      projects: 'All projects',
      permissions: [],
      modules: ['hrms'],
      modulePermissions: { crm: [], hrms: permissions },
    },
    'tok',
    600,
  )
}

const SITE_MANAGER = [
  'hrms:attendance_record',
  'hrms:allocation_manage',
  'hrms:muster_generate',
  'hrms:clearance_manage',
]
const CONTRACTOR = ['hrms:worker_submit', 'hrms:invoice_submit']

const page = <T,>(items: T[]) => ({
  items,
  total: items.length,
  limit: 100,
  offset: 0,
  // The readiness matrix also counts everyone in view.
  deployed: items.length,
  cleared: items.filter((i) => (i as { readiness?: string }).readiness === 'cleared').length,
})
const PROJECTS = page([{ id: 'p1', code: 'CED', name: 'Cedar', city: 'Pune', status: 'active' }])
const sent = (calls: Call[], suffix: string, method: string) =>
  calls.filter((c) => c.url.includes(suffix) && (c.init.method ?? 'GET') === method)

const today = localDate()
const MATRIX = '/hrms/workforce/clearances?only_warnings=false&limit=20&offset=0'

const clearance = (overrides: Record<string, unknown> = {}) => ({
  worker_id: 'w1',
  worker_code: 'W-000001',
  worker_name: 'Ravi Kumar',
  contractor_id: 'c1',
  contractor_name: 'Apex Masonry',
  project_id: 'p1',
  project_name: 'Cedar',
  document_compliance: 'compliant',
  induction_status: 'pending',
  induction_date: null,
  medical_fitness: 'pending',
  medical_valid_to: null,
  ppe_issued: false,
  ppe_items: [],
  ppe_issued_at: null,
  verified_by: null,
  verified_at: null,
  readiness: 'warning',
  warnings: ['induction_pending', 'medical_pending', 'ppe_not_issued'],
  gate_pass: null,
  ...overrides,
})

const gatePass = (overrides: Record<string, unknown> = {}) => ({
  id: 'g1',
  pass_number: 'GP-000001',
  qr_token: 'token-abc',
  worker_id: 'w1',
  worker_code: 'W-000001',
  worker_name: 'Ravi Kumar',
  contractor_id: 'c1',
  contractor_name: 'Apex Masonry',
  trade_name: 'Mason',
  project_id: 'p1',
  project_name: 'Cedar',
  work_site_id: 's1',
  work_site_name: 'Gate 1',
  valid_from: today,
  valid_to: addDays(today, 30),
  status: 'active',
  issued_by: 'u1',
  created_at: '2026-12-10T08:00:00Z',
  revoked_at: null,
  revoke_reason: null,
  readiness: 'warning',
  warnings: ['induction_pending'],
  ...overrides,
})

const SCOPE = {
  as_of: today,
  assignments: [
    {
      project_id: 'p1',
      project_code: 'CED',
      project_name: 'Cedar',
      site_id: null,
      site_name: null,
      role: 'site_manager',
      valid_from: '2026-12-01',
      valid_to: null,
    },
  ],
}
const OPTIONS = {
  sites: [{ id: 's1', name: 'Gate 1' }],
  workers: [],
  shifts: [],
  locations: [{ id: 'l1', label: 'Tower A / 3' }],
  activities: [],
}

describe('Safety clearances, gate passes and zone checklists', () => {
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
    vi.unstubAllGlobals()
  })

  it('shows the readiness matrix and records a worker clearance', async () => {
    signInAs('Member', SITE_MANAGER)
    let saved = false
    const { calls } = mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      [MATRIX]: () => ({
        body: page([
          saved
            ? clearance({
                induction_status: 'passed',
                readiness: 'warning',
                warnings: ['medical_pending', 'ppe_not_issued'],
              })
            : clearance(),
        ]),
      }),
      '/hrms/workforce/workers/w1/clearance': () => {
        saved = true
        return { body: clearance({ induction_status: 'passed' }) }
      },
    })
    renderAt('/hrms/site/clearance')

    expect(await screen.findByText('Ravi Kumar')).toBeInTheDocument()
    expect(screen.getByText('0 of 1 deployed workers cleared')).toBeInTheDocument()
    expect(screen.getByText('3 to fix')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Update clearance' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Safety induction'), {
      target: { value: 'passed' },
    })
    fireEvent.click(within(dialog).getByLabelText('PPE issued'))
    fireEvent.click(within(dialog).getByLabelText('Gloves'))
    fireEvent.click(screen.getByRole('button', { name: 'Save clearance' }))

    await waitFor(() =>
      expect(sent(calls, '/hrms/workforce/workers/w1/clearance', 'PUT')).toHaveLength(1),
    )
    const body = bodyOf(sent(calls, '/hrms/workforce/workers/w1/clearance', 'PUT')[0])
    expect(body).toMatchObject({
      project_id: 'p1',
      induction_status: 'passed',
      induction_date: today,
      medical_fitness: 'pending',
      ppe_issued: true,
      ppe_items: ['Helmet', 'Safety shoes', 'Gloves'],
    })
    expect(await screen.findByText('2 to fix')).toBeInTheDocument()
  })

  it('issues a gate pass despite warnings, shows it, and revokes it', async () => {
    signInAs('Member', SITE_MANAGER)
    let issued = false
    let revoked = false
    const { calls } = mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      [MATRIX]: () => ({
        body: page([
          issued
            ? clearance({
                gate_pass: {
                  id: 'g1',
                  pass_number: 'GP-000001',
                  valid_from: today,
                  valid_to: addDays(today, 30),
                  status: revoked ? 'revoked' : 'active',
                },
              })
            : clearance(),
        ]),
      }),
      '/hrms/workforce/gate-passes': () => {
        issued = true
        return { status: 201, body: gatePass() }
      },
      '/hrms/workforce/gate-passes?worker_id=w1&project_id=p1&pass_status=active&limit=20&offset=0':
        {
          body: page([gatePass()]),
        },
      '/hrms/workforce/gate-passes/g1/revoke': () => {
        revoked = true
        return { body: gatePass({ status: 'revoked', revoke_reason: 'Left the site.' }) }
      },
    })
    renderAt('/hrms/site/clearance')

    fireEvent.click(await screen.findByRole('button', { name: 'Issue gate pass' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/Not fully cleared/)).toHaveTextContent('Induction pending')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Issue pass' }))

    await waitFor(() => expect(sent(calls, '/hrms/workforce/gate-passes', 'POST')).toHaveLength(1))
    expect(bodyOf(sent(calls, '/hrms/workforce/gate-passes', 'POST')[0])).toMatchObject({
      worker_id: 'w1',
      project_id: 'p1',
      valid_from: today,
      valid_to: addDays(today, 30),
    })
    const passDialog = await screen.findByRole('dialog', { name: /Gate pass GP-000001/ })
    expect(within(passDialog).getByText('Ravi Kumar · W-000001')).toBeInTheDocument()
    fireEvent.click(within(passDialog).getByRole('button', { name: 'Done' }))

    fireEvent.click(await screen.findByRole('button', { name: 'View pass' }))
    expect(await screen.findByRole('dialog', { name: /Gate pass GP-000001/ })).toBeInTheDocument()
    const opened = vi.fn()
    vi.stubGlobal('open', opened)
    fireEvent.click(screen.getByRole('button', { name: 'Open gate check' }))
    expect(opened).toHaveBeenCalledWith(
      `${window.location.origin}/hrms/gate-pass/token-abc`,
      '_blank',
      'noopener',
    )
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }))
    expect(await screen.findByText('Gate check link copied.')).toBeInTheDocument()
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/hrms/gate-pass/token-abc`)
    writeText.mockRejectedValueOnce(new Error('denied'))
    fireEvent.click(screen.getByRole('button', { name: 'Copy link' }))
    expect(await screen.findByText(/Could not copy the link/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))

    fireEvent.click(screen.getByRole('button', { name: 'Revoke pass' }))
    const revokeDialog = await screen.findByRole('dialog', { name: /Revoke gate pass/ })
    fireEvent.change(within(revokeDialog).getByLabelText(/Reason/), {
      target: { value: 'Left the site.' },
    })
    fireEvent.click(within(revokeDialog).getByRole('button', { name: 'Revoke pass' }))
    await waitFor(() =>
      expect(sent(calls, '/hrms/workforce/gate-passes/g1/revoke', 'POST')).toHaveLength(1),
    )
    expect(bodyOf(sent(calls, '/hrms/workforce/gate-passes/g1/revoke', 'POST')[0])).toEqual({
      reason: 'Left the site.',
    })
    expect(await screen.findByRole('button', { name: 'Issue gate pass' })).toBeInTheDocument()
  })

  it('lists gate passes by status', async () => {
    signInAs('Member', SITE_MANAGER)
    mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      [MATRIX]: { body: page([clearance()]) },
      '/hrms/workforce/gate-passes?pass_status=active&limit=20&offset=0': {
        body: page([gatePass()]),
      },
      '/hrms/workforce/gate-passes?pass_status=revoked&limit=20&offset=0': { body: page([]) },
    })
    renderAt('/hrms/site/clearance')
    fireEvent.click(await screen.findByRole('button', { name: 'Gate passes' }))
    expect(await screen.findByText('GP-000001')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'View' }))
    expect(await screen.findByRole('dialog', { name: /Gate pass GP-000001/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    fireEvent.change(screen.getByLabelText('Filter by pass status'), {
      target: { value: 'revoked' },
    })
    expect(await screen.findByText('No gate passes')).toBeInTheDocument()
  })

  it('logs a zone checklist with an owner for each failure', async () => {
    signInAs('Member', SITE_MANAGER)
    const from = addDays(today, -30)
    const listUrl = `/hrms/safety/checklists?date_from=${from}&date_to=${today}&limit=20&offset=0`
    const saved = {
      id: 'k1',
      project_id: 'p1',
      project_name: 'Cedar',
      work_site_id: 's1',
      work_site_name: 'Gate 1',
      location_id: 'l1',
      location_label: 'Tower A / 3',
      check_date: today,
      checklist_title: 'Daily safety walk',
      items: [
        { item: 'Edge protection and guardrails in place', status: 'pass' },
        {
          item: 'Floor openings and shafts covered',
          status: 'fail',
          owner: 'Suresh',
          corrective_action: 'Cover lift shaft by noon',
        },
      ],
      overall_status: 'action_required',
      failed_items: 1,
      submitted_by: 'u1',
      submitted_by_name: 'Test User',
      created_at: '2026-12-10T08:00:00Z',
    }
    let created = false
    const { calls } = mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      [listUrl]: () => ({ body: page(created ? [saved] : []) }),
      '/hrms/site/me/scope': { body: SCOPE },
      [`/hrms/site/attendance-options?project_id=p1&work_date=${today}`]: { body: OPTIONS },
      [`/hrms/site/attendance-options?project_id=p1&work_date=${today}&work_site_id=s1`]: {
        body: OPTIONS,
      },
      '/hrms/safety/checklists': () => {
        created = true
        return { status: 201, body: saved }
      },
    })
    renderAt('/hrms/site/safety-checklists')

    expect(await screen.findByText('No checklists in this period')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'New checklist' }))
    const dialog = await screen.findByRole('dialog')
    expect(
      await within(dialog).findByRole('option', { name: 'Cedar · Gate 1' }),
    ).toBeInTheDocument()
    expect(await within(dialog).findByRole('option', { name: 'Tower A / 3' })).toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText('Tower / floor / zone'), {
      target: { value: 'l1' },
    })
    const third = within(dialog).getByRole('group', { name: 'Result for item 3' })
    fireEvent.click(within(third).getByRole('button', { name: 'Fail' }))
    fireEvent.change(within(dialog).getByLabelText('Owner for item 3'), {
      target: { value: 'Suresh' },
    })
    fireEvent.change(within(dialog).getByLabelText('Corrective action for item 3'), {
      target: { value: 'Cover lift shaft by noon' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove item 7' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add item' }))
    fireEvent.change(within(dialog).getByLabelText('Item 7'), {
      target: { value: 'Barricades at the hoist' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit checklist' }))

    await waitFor(() => expect(sent(calls, '/hrms/safety/checklists', 'POST')).toHaveLength(1))
    const body = bodyOf(sent(calls, '/hrms/safety/checklists', 'POST')[0]) as {
      items: { item: string; status: string; owner: string | null }[]
    }
    expect(body).toMatchObject({
      project_id: 'p1',
      work_site_id: 's1',
      location_id: 'l1',
      check_date: today,
      checklist_title: 'Daily safety walk',
    })
    expect(body.items).toHaveLength(7)
    expect(body.items[2]).toEqual({
      item: 'Floor openings and shafts covered',
      status: 'fail',
      owner: 'Suresh',
      corrective_action: 'Cover lift shaft by noon',
    })
    expect(body.items[6]).toMatchObject({
      item: 'Barricades at the hoist',
      status: 'pass',
      owner: null,
    })

    const row = await screen.findByRole('button', { name: /Daily safety walk/ })
    expect(within(row).getByText('1 to fix')).toBeInTheDocument()
    fireEvent.click(row)
    expect(await screen.findByText(/Owner: Suresh/)).toBeInTheDocument()
  })

  it('shows the contractor which workers are cleared and their passes', async () => {
    signInAs('Member', CONTRACTOR)
    mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      '/hrms/contractor/clearances?limit=20&offset=0': {
        body: page([
          clearance({ readiness: 'cleared', warnings: [] }),
          clearance({ worker_id: 'w2', worker_name: 'Mohan Lal', worker_code: 'W-000002' }),
        ]),
      },
      '/hrms/contractor/gate-passes?limit=20&offset=0': { body: page([gatePass()]) },
    })
    renderAt('/hrms/contractor/gate-passes')

    expect(await screen.findByText('1 of 2 deployed workers cleared')).toBeInTheDocument()
    expect(screen.getByText('Mohan Lal')).toBeInTheDocument()
    expect(screen.getAllByText('PPE not issued').length).toBeGreaterThan(0)
    expect(screen.getByText('GP-000001')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Print' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Issue gate pass' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'View' }))
    expect(await screen.findByRole('dialog', { name: /Gate pass GP-000001/ })).toBeInTheDocument()
  })

  it('tells the gate whether to let the worker in', async () => {
    signInAs('Member', SITE_MANAGER)
    mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      '/hrms/workforce/gate-passes/scan/token-abc': { body: gatePass() },
      '/hrms/workforce/gate-passes/scan/token-old': {
        body: gatePass({ status: 'revoked', revoke_reason: 'Left the site.' }),
      },
    })
    const first = renderAt('/hrms/gate-pass/token-abc')
    expect(await screen.findByText('Valid pass: allow entry')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/hrms/gate-pass/token-abc')
    // Opened fresh (a scanned QR or a new tab): nothing to go back to, so it offers HRMS.
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Go to HRMS' })).toBeInTheDocument()
    first.unmount()

    // Reached from inside the app, there is somewhere to go back to.
    window.history.pushState({ idx: 1 }, '', '/hrms/gate-pass/token-old')
    render(
      <AppProviders>
        <App />
      </AppProviders>,
    )
    expect(await screen.findByText('Do not allow entry: pass revoked')).toBeInTheDocument()
    expect(screen.getByText('Revoked: Left the site.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Back' })).toBeInTheDocument()
  })

  it('leaves the gate check for HRMS when the page was opened in a new tab', async () => {
    signInAs('Member', SITE_MANAGER)
    mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      '/hrms/workforce/gate-passes/scan/token-abc': { body: gatePass() },
      '/hrms/site/me/scope': { body: SCOPE },
      [`/hrms/site/home/summary?work_date=${today}`]: {
        body: {
          work_date: today,
          deployed_workers: 0,
          attendance_recorded: 0,
          present: 0,
          absent: 0,
          half_day: 0,
          not_yet_marked: 0,
          overtime_pending_hr: 0,
          attendance_exceptions: 0,
          musters_to_submit: 0,
          musters_returned: 0,
          replacements_open: 0,
          invoices_to_verify: 0,
        },
      },
    })
    renderAt('/hrms/gate-pass/token-abc')
    fireEvent.click(await screen.findByRole('button', { name: 'Go to HRMS' }))
    await waitFor(() => expect(window.location.pathname).toBe('/hrms/site/home'))
  })

  it('keeps "N of M cleared" true when only the workers with warnings are listed', async () => {
    signInAs('Member', SITE_MANAGER)
    mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      [MATRIX]: { body: { ...page([clearance()]), deployed: 5, cleared: 4 } },
      '/hrms/workforce/clearances?only_warnings=true&limit=20&offset=0': {
        body: { ...page([clearance()]), deployed: 5, cleared: 4 },
      },
    })
    renderAt('/hrms/site/clearance')
    expect(await screen.findByText('4 of 5 deployed workers cleared')).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Only workers with warnings'))
    expect(
      await screen.findByText('4 of 5 deployed workers cleared · 1 needs attention'),
    ).toBeInTheDocument()
  })

  it('drops the medical valid-to date when the worker is no longer fit', async () => {
    signInAs('Member', SITE_MANAGER)
    const fit = clearance({ medical_fitness: 'fit', medical_valid_to: '2027-06-01' })
    const { calls } = mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      [MATRIX]: { body: page([fit]) },
      '/hrms/workforce/workers/w1/clearance': { body: fit },
    })
    renderAt('/hrms/site/clearance')
    const save = async (status: string) => {
      fireEvent.click(await screen.findByRole('button', { name: 'Update clearance' }))
      const dialog = await screen.findByRole('dialog')
      fireEvent.change(within(dialog).getByLabelText('Medical fitness'), {
        target: { value: status },
      })
      fireEvent.click(within(dialog).getByRole('button', { name: 'Save clearance' }))
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    }
    for (const status of ['unfit', 'pending', 'expired', 'fit']) await save(status)
    const sentDates = sent(calls, '/hrms/workforce/workers/w1/clearance', 'PUT').map(
      (c) => (bodyOf(c) as { medical_valid_to: string | null }).medical_valid_to,
    )
    expect(sentDates).toEqual([null, null, '2027-06-01', '2027-06-01'])
  })

  it('lets HR filter the matrix by project', async () => {
    signInAs('HR Manager', [
      'hrms:view',
      'hrms:manage',
      'hrms:worker_verify',
      'hrms:safety',
      'hrms:clearance_manage',
    ])
    mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      [MATRIX]: { body: page([clearance({ readiness: 'cleared', warnings: [] })]) },
      '/hrms/workforce/clearances?project_id=p1&only_warnings=false&limit=20&offset=0': {
        body: page([]),
      },
    })
    render(
      <AppProviders>
        <ClearancePanel canManage projects={[{ value: 'p1', label: 'Cedar' }]} />
      </AppProviders>,
    )
    expect(await screen.findByText('1 of 1 deployed workers cleared')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Filter by project'), { target: { value: 'p1' } })
    expect(await screen.findByText('No workers deployed today')).toBeInTheDocument()
  })
})
