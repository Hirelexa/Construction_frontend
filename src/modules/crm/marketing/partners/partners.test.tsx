import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../../../app/App'
import AppProviders from '../../../../app/AppProviders'
import { startSession } from '../../../../shared/auth/session'
import { resetProject } from '../../../../shared/project/project'
import { apiError, bodyOf, mockApi, type Call } from '../../../../test/mockApi'

const ALL = ['dashboard:view', 'partners:view', 'partners:manage', 'partners:approve']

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
  signInWith(ALL)
})

function renderAt(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

const row = (over: Record<string, unknown>) => ({
  status: 'active',
  company_name: null,
  email: null,
  phone_e164: null,
  ...over,
})
const PAGE = {
  items: [
    row({
      id: 'p1',
      name: 'Ravi Kumar',
      partner_code: 'BON002',
      status: 'pending',
      company_name: 'Ravi Realty',
      phone_e164: '+919876543210',
    }),
    row({ id: 'p2', name: 'Meera Shah', partner_code: 'BON001', email: 'meera@example.com' }),
  ],
  total: 2,
  page: 1,
  rows: 20,
}
const FACETS = {
  labels: ['Top performer'],
  source_managers: [{ id: 'u1', name: 'Praveena K' }],
  localities: ['Whitefield'],
  postal_codes: ['560066'],
}
const detail = (over: Record<string, unknown> = {}) => ({
  id: 'p1',
  partner_code: 'BON002',
  name: 'Ravi Kumar',
  company_name: 'Ravi Realty',
  phone_e164: '+919876543210',
  email: null,
  labels: [],
  source_manager: null,
  address_line: null,
  locality: 'Whitefield',
  city: 'Bengaluru',
  state: null,
  postal_code: '560066',
  rera_number: null,
  gst_number: null,
  pan_last4: '234F',
  tds_percent: '0.00',
  bank: null,
  status: 'pending',
  status_reason: null,
  approved_at: null,
  version: 3,
  created_at: '2026-11-01T05:00:00Z',
  updated_at: '2026-11-02T05:00:00Z',
  projects: [],
  ...over,
})
const PROJECTS = {
  items: [{ id: 'pid', name: 'Cedar', code: 'CED', city: null }],
  total: 1,
  limit: 100,
  offset: 0,
}
const RULE = {
  id: 'r1',
  project_id: 'pid',
  name: 'Standard 2%',
  rate_percent: '2.00',
  basis: 'agreement_value',
  gst_percent: '18.00',
  is_default: true,
  effective_from: '2026-04-01',
  effective_to: null,
  tranches: [
    {
      seq: 1,
      label: 'On booking',
      trigger: 'booking',
      trigger_value: null,
      share_percent: '40.00',
    },
    {
      seq: 2,
      label: 'On agreement',
      trigger: 'agreement',
      trigger_value: null,
      share_percent: '60.00',
    },
  ],
  created_at: '2026-04-01T00:00:00Z',
  updated_at: '2026-04-01T00:00:00Z',
}
const rulesPage = (items: unknown[]) => ({
  body: { items, total: items.length, limit: 100, offset: 0 },
})

type Routes = NonNullable<Parameters<typeof mockApi>[0]>
/** Defaults, with `over` replacing or adding routes (a route matches the end of the URL). */
const routes = (over: Routes = {}): Routes => ({
  '/partners?page=1&rows=20': { body: PAGE },
  '/partners/facets': { body: FACETS },
  '/partners/p1': { body: detail() },
  '/projects?limit=100&offset=0': { body: PROJECTS },
  '/projects/pid/commission-rules?limit=100&offset=0': rulesPage([RULE]),
  ...over,
})

const sent = (calls: Call[], suffix: string, method = 'POST') =>
  calls.filter((c) => c.url.endsWith(suffix) && (c.init.method ?? 'GET') === method)

describe('Partners navigation', () => {
  it('opens Channel Partners as a top-level rail item and redirects old links', async () => {
    mockApi(routes())
    renderAt('/partners')
    const nav = screen.getByRole('navigation', { name: 'Main navigation' })
    expect(
      within(nav)
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual(['Dashboards', 'Channel Partners', 'Reports & Admin'])
    expect(within(nav).getByRole('link', { name: 'Channel Partners' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    const areas = screen.getByRole('navigation', { name: 'Partners sections' })
    expect(within(areas).getByRole('link', { name: 'Partner list' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(await screen.findByText('Ravi Kumar')).toBeInTheDocument()
  })

  it('hides Partners from roles without partners:view', () => {
    signInWith(['dashboard:view'])
    mockApi(routes())
    renderAt('/partners')
    const nav = screen.getByRole('navigation', { name: 'Main navigation' })
    expect(within(nav).queryByRole('link', { name: 'Partners' })).toBeNull()
    expect(screen.getByText('You do not have access to partners')).toBeInTheDocument()
  })
})

describe('Partner list', () => {
  it('shows the server page with the list columns and the total', async () => {
    const { calls } = mockApi(routes())
    renderAt('/partners')
    expect(await screen.findByText('Ravi Kumar')).toBeInTheDocument()
    expect(screen.getByText('BON002')).toBeInTheDocument()
    expect(screen.getByText('Ravi Realty')).toBeInTheDocument()
    expect(screen.getByText('+91 98765 43210')).toBeInTheDocument()
    expect(screen.getByText('meera@example.com')).toBeInTheDocument()
    expect(within(screen.getByRole('table')).getByText('Pending')).toBeInTheDocument()
    expect(screen.getByText('Showing 1 to 2 of 2 results')).toBeInTheDocument()
    expect(sent(calls, '/partners?page=1&rows=20', 'GET')).toHaveLength(1)
  })

  it('sends the status filter and the search to the server', async () => {
    const { calls } = mockApi(
      routes({
        '/partners?status=pending&page=1&rows=20': {
          body: { ...PAGE, items: [PAGE.items[0]], total: 1 },
        },
        '/partners?q=ravi&status=pending&page=1&rows=20': {
          body: { ...PAGE, items: [PAGE.items[0]], total: 1 },
        },
      }),
    )
    renderAt('/partners')
    await screen.findByText('Ravi Kumar')
    fireEvent.click(screen.getByRole('button', { name: 'Filter by status' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Pending' }))
    await waitFor(() =>
      expect(sent(calls, '/partners?status=pending&page=1&rows=20', 'GET')).toHaveLength(1),
    )
    fireEvent.change(screen.getByLabelText('Search partners'), { target: { value: 'ravi' } })
    await waitFor(() =>
      expect(sent(calls, '/partners?q=ravi&status=pending&page=1&rows=20', 'GET')).toHaveLength(1),
    )
  })

  it('points out the Add partner button for ?highlight=add, without opening the form', async () => {
    mockApi(routes())
    renderAt('/partners?highlight=add')
    expect(await screen.findByText('Click here to add a partner')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Add partner/ })).toHaveClass('nudge-ring')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(window.location.search).toBe('')
    fireEvent.click(screen.getByRole('button', { name: /Add partner/ }))
    expect(screen.getByRole('dialog', { name: 'Add partner' })).toBeInTheDocument()
    expect(screen.queryByText('Click here to add a partner')).not.toBeInTheDocument()
  })

  it('stops pointing out the button at the first click elsewhere', async () => {
    mockApi(routes())
    renderAt('/partners?highlight=add')
    expect(await screen.findByText('Click here to add a partner')).toBeInTheDocument()
    fireEvent.pointerDown(screen.getByRole('heading', { name: 'Partner list' }))
    expect(screen.queryByText('Click here to add a partner')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Add partner/ })).not.toHaveClass('nudge-ring')
  })

  it('does not point it out to a role that cannot add partners', async () => {
    signInWith(['partners:view'])
    mockApi(routes())
    renderAt('/partners?highlight=add')
    await screen.findByText('Ravi Kumar')
    expect(screen.queryByText('Click here to add a partner')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Add partner/ })).not.toBeInTheDocument()
  })

  it('hides Add partner and bulk actions from a read-only role', async () => {
    signInWith(['partners:view'])
    mockApi(routes())
    renderAt('/partners')
    await screen.findByText('Ravi Kumar')
    expect(screen.queryByRole('button', { name: /Add partner/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Bulk actions/ })).toBeNull()
  })

  it('adds a label to the selected partners and lists the ones the server skipped', async () => {
    const { calls } = mockApi(
      routes({
        '/partners/actions': {
          body: {
            action: 'add_label',
            changed: 1,
            skipped: 1,
            changed_partners: [{ id: 'p1', partner_code: 'BON002' }],
            skipped_partners: [
              { id: 'p2', partner_code: 'BON001', reason: 'Already has this label.' },
            ],
          },
        },
      }),
    )
    renderAt('/partners')
    await screen.findByText('Ravi Kumar')
    fireEvent.click(screen.getByLabelText('Select row p1'))
    fireEvent.click(screen.getByLabelText('Select row p2'))
    fireEvent.click(screen.getByRole('button', { name: /Bulk actions/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Add label' }))
    const dialog = screen.getByRole('dialog', { name: 'Add label' })
    fireEvent.change(within(dialog).getByLabelText('Label'), { target: { value: 'Top performer' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add label' }))
    expect(await within(dialog).findByText('Already has this label.')).toBeInTheDocument()
    expect(within(dialog).getByText('1 changed, 1 skipped.')).toBeInTheDocument()
    expect(bodyOf(sent(calls, '/partners/actions')[0])).toEqual({
      action: 'add_label',
      partner_ids: ['p1', 'p2'],
      label: 'Top performer',
    })
  })
})

describe('Add partner', () => {
  it('needs a mobile number or an email before it asks the server', async () => {
    const { calls } = mockApi(routes())
    renderAt('/partners')
    await screen.findByText('Ravi Kumar')
    fireEvent.click(screen.getByRole('button', { name: /Add partner/ }))
    const drawer = screen.getByRole('dialog', { name: 'Add partner' })
    fireEvent.change(within(drawer).getByLabelText('Name'), { target: { value: 'Anil Rao' } })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Add partner' }))
    expect(within(drawer).getByText('Enter a mobile number or an email')).toBeInTheDocument()
    expect(sent(calls, '/partners')).toHaveLength(0)
  })

  it('sends the mobile in E.164 and the PAN in capitals, then opens the new profile', async () => {
    const { calls } = mockApi(
      routes({
        '/partners': {
          status: 201,
          body: detail({ id: 'p9', partner_code: 'BON009', name: 'Anil Rao' }),
        },
        '/partners/p9': { body: detail({ id: 'p9', partner_code: 'BON009', name: 'Anil Rao' }) },
      }),
    )
    renderAt('/partners')
    await screen.findByText('Ravi Kumar')
    fireEvent.click(screen.getByRole('button', { name: /Add partner/ }))
    const drawer = screen.getByRole('dialog', { name: 'Add partner' })
    fireEvent.change(within(drawer).getByLabelText('Name'), { target: { value: ' Anil Rao ' } })
    fireEvent.change(within(drawer).getByLabelText('Mobile'), { target: { value: '98765 01234' } })
    fireEvent.change(within(drawer).getByLabelText('PAN'), { target: { value: 'abcde1234f' } })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Add partner' }))
    expect(await screen.findByRole('heading', { name: 'Anil Rao' })).toBeInTheDocument()
    expect(bodyOf(sent(calls, '/partners')[0])).toEqual({
      name: 'Anil Rao',
      phone_e164: '+919876501234',
      pan: 'ABCDE1234F',
    })
  })

  it('shows the server’s reason when it refuses', async () => {
    mockApi(
      routes({
        '/partners': {
          status: 409,
          body: apiError('conflict', 'Another partner already has this PAN.'),
        },
      }),
    )
    renderAt('/partners')
    await screen.findByText('Ravi Kumar')
    fireEvent.click(screen.getByRole('button', { name: /Add partner/ }))
    const drawer = screen.getByRole('dialog', { name: 'Add partner' })
    fireEvent.change(within(drawer).getByLabelText('Name'), { target: { value: 'Anil Rao' } })
    fireEvent.change(within(drawer).getByLabelText('Email'), {
      target: { value: 'anil@example.com' },
    })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Add partner' }))
    expect(await within(drawer).findByRole('alert')).toHaveTextContent(
      'Another partner already has this PAN.',
    )
  })
})

describe('Partner profile', () => {
  it('shows what approval still needs, and approves', async () => {
    const { calls } = mockApi(
      routes({
        '/partners/p1/actions': {
          body: detail({ status: 'active', approved_at: '2026-11-20T09:00:00Z' }),
        },
      }),
    )
    renderAt('/partners/p1')
    expect(await screen.findByRole('heading', { name: 'Ravi Kumar' })).toBeInTheDocument()
    expect(screen.getByText('Before approval, add the missing details')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
    const dialog = screen.getByRole('dialog', { name: 'Approve Ravi Kumar?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(bodyOf(sent(calls, '/partners/p1/actions')[0])).toEqual({ action: 'approve' })
    expect(screen.getAllByText('Active').length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: 'Suspend' })).toBeInTheDocument()
  })

  it('asks for a reason before suspending', async () => {
    const { calls } = mockApi(
      routes({
        '/partners/p1': { body: detail({ status: 'active' }) },
        '/partners/p1/actions': {
          body: detail({ status: 'suspended', status_reason: 'KYC lapsed' }),
        },
      }),
    )
    renderAt('/partners/p1')
    fireEvent.click(await screen.findByRole('button', { name: 'Suspend' }))
    const dialog = screen.getByRole('dialog', { name: 'Suspend Ravi Kumar?' })
    const confirm = within(dialog).getByRole('button', { name: 'Suspend' })
    expect(confirm).toBeDisabled()
    fireEvent.change(within(dialog).getByLabelText('Reason'), { target: { value: 'KYC lapsed' } })
    fireEvent.click(confirm)
    expect(await screen.findByText('Suspended: KYC lapsed')).toBeInTheDocument()
    expect(bodyOf(sent(calls, '/partners/p1/actions')[0])).toEqual({
      action: 'suspend',
      reason: 'KYC lapsed',
    })
  })

  it('reveals the PAN only for roles allowed to, through the audited action', async () => {
    signInWith([...ALL, 'partners:reveal_bank'])
    const { calls } = mockApi(
      routes({ '/partners/p1/actions': { body: { field: 'pan', value: 'ABCDE1234F' } } }),
    )
    renderAt('/partners/p1')
    expect(await screen.findByText('••••234F')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Reveal PAN' }))
    expect(await screen.findByText('ABCDE1234F')).toBeInTheDocument()
    expect(bodyOf(sent(calls, '/partners/p1/actions')[0])).toEqual({ action: 'reveal_pan' })
  })

  it('has no reveal for roles without partners:reveal_bank', async () => {
    mockApi(routes())
    renderAt('/partners/p1')
    expect(await screen.findByText('••••234F')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reveal PAN' })).toBeNull()
  })

  it('edits by sending only the changed fields with the version read', async () => {
    const { calls } = mockApi(routes())
    renderAt('/partners/p1')
    fireEvent.click(await screen.findByRole('button', { name: /Edit$/ }))
    const drawer = screen.getByRole('dialog', { name: 'Edit Ravi Kumar' })
    fireEvent.change(within(drawer).getByLabelText('City'), { target: { value: 'Mysuru' } })
    fireEvent.change(within(drawer).getByLabelText('Email'), {
      target: { value: 'ravi@example.com' },
    })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(sent(calls, '/partners/p1', 'PATCH')).toHaveLength(1))
    expect(bodyOf(sent(calls, '/partners/p1', 'PATCH')[0])).toEqual({
      version: 3,
      city: 'Mysuru',
      email: 'ravi@example.com',
    })
  })

  it('empanels the partner for a project with its default rule', async () => {
    const { calls } = mockApi(
      routes({
        '/partners/p1/projects': {
          body: detail({
            projects: [{ project_id: 'pid', commission_rule_id: null, is_active: true }],
          }),
        },
      }),
    )
    renderAt('/partners/p1')
    fireEvent.click(await screen.findByRole('button', { name: 'Edit projects' }))
    const dialog = await screen.findByRole('dialog', { name: 'Empanelled projects' })
    fireEvent.click(within(dialog).getByLabelText('Empanel for Cedar'))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(bodyOf(sent(calls, '/partners/p1/projects', 'PUT')[0])).toEqual({
      projects: [{ project_id: 'pid', commission_rule_id: null, is_active: true }],
    })
    expect(screen.getByText('Project default rule')).toBeInTheDocument()
  })

  it('says so when the partner does not exist', async () => {
    mockApi(
      routes({
        '/partners/zz': { status: 404, body: apiError('not_found', 'Partner not found.') },
      }),
    )
    renderAt('/partners/zz')
    expect(await screen.findByText('Partner not found')).toBeInTheDocument()
  })
})

describe('Commission rules', () => {
  it('lists the project’s rules with their tranches', async () => {
    mockApi(routes())
    renderAt('/partners/commission-rules')
    const card = await screen.findByLabelText('Rule Standard 2%')
    expect(within(card).getByText('Default')).toBeInTheDocument()
    expect(within(card).getByText('2%')).toBeInTheDocument()
    expect(within(card).getByText('On booking', { selector: 'span.truncate' })).toBeInTheDocument()
    expect(within(card).getByText('60%')).toBeInTheDocument()
  })

  it('creates a rule only when the tranche shares add up to 100', async () => {
    const { calls } = mockApi(
      routes({
        '/projects/pid/commission-rules': {
          status: 201,
          body: { ...RULE, id: 'r2', name: 'Launch 3%' },
        },
      }),
    )
    renderAt('/partners/commission-rules')
    await screen.findByLabelText('Rule Standard 2%')
    fireEvent.click(screen.getByRole('button', { name: /New rule/ }))
    const drawer = screen.getByRole('dialog', { name: 'New commission rule' })
    fireEvent.change(within(drawer).getByLabelText('Rule name'), { target: { value: 'Launch 3%' } })
    fireEvent.change(within(drawer).getByLabelText('Commission %'), { target: { value: '3' } })
    fireEvent.change(within(drawer).getByLabelText('Effective from'), {
      target: { value: '2026-12-01' },
    })
    fireEvent.change(within(drawer).getByLabelText('Tranche 2 share %'), {
      target: { value: '40' },
    })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Create rule' }))
    expect(within(drawer).getByText('The shares must add up to exactly 100%')).toBeInTheDocument()
    expect(sent(calls, '/projects/pid/commission-rules')).toHaveLength(0)

    fireEvent.change(within(drawer).getByLabelText('Tranche 2 share %'), {
      target: { value: '50' },
    })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Create rule' }))
    await waitFor(() => expect(sent(calls, '/projects/pid/commission-rules')).toHaveLength(1))
    expect(bodyOf(sent(calls, '/projects/pid/commission-rules')[0])).toEqual({
      name: 'Launch 3%',
      rate_percent: '3',
      basis: 'agreement_value',
      gst_percent: '18',
      is_default: false,
      effective_from: '2026-12-01',
      tranches: [
        { label: 'On booking', trigger: 'booking', trigger_value: null, share_percent: '50' },
        { label: 'On agreement', trigger: 'agreement', trigger_value: null, share_percent: '50' },
      ],
    })
  })
})

describe('adding a lead from a partner’s page', () => {
  const live = (over: Routes = {}): Routes =>
    routes({
      '/partners/p1': { body: detail({ status: 'active' }) },
      '/auth/me': { body: { id: 'u1', name: 'Praveena K' } },
      '/projects/pid/leads?limit=100': { body: { items: [], next_cursor: null } },
      '/projects/pid/opportunities?view=board': { body: { columns: [] } },
      '/projects/pid/opportunities?limit=100': { body: { items: [], next_cursor: null } },
      '/projects/pid/bookings?limit=100': { body: { items: [], next_cursor: null } },
      '/projects/pid/lead-campaigns/options': { body: { items: [] } },
      '/lead-sources': {
        body: {
          items: [
            {
              id: 's1',
              name: 'Channel partners',
              kind: 'offline',
              is_active: true,
              sub_sources: [],
            },
          ],
        },
      },
      '/projects/pid/leads': {
        status: 201,
        body: { outcome: 'created', lead_id: 'l1', lead_number: 'LD-000001' },
      },
      ...over,
    })

  beforeEach(() => signInWith([...ALL, 'sales:view', 'sales:edit']))

  it('saves it on the server when the page was opened directly', async () => {
    const { calls } = mockApi(live())
    renderAt('/partners/p1')
    fireEvent.click(await screen.findByRole('button', { name: 'Add lead' }))
    const drawer = within(await screen.findByRole('dialog'))
    fireEvent.change(drawer.getByLabelText(/First name/i), { target: { value: 'Asha' } })
    fireEvent.change(drawer.getByLabelText(/Mobile/i), { target: { value: '9876500301' } })
    const save = drawer.getAllByRole('button', { name: /^(Add lead|Save)$/ }).at(-1)!
    await waitFor(() => expect(save).toBeEnabled())
    fireEvent.click(save)
    await waitFor(() => expect(sent(calls, '/projects/pid/leads')).toHaveLength(1))
    expect(bodyOf(sent(calls, '/projects/pid/leads')[0])).toMatchObject({
      first_name: 'Asha',
      source_id: 's1',
      partner_id: 'p1',
    })
  })

  it('says so when the project’s leads cannot be loaded, and opens no form', async () => {
    mockApi(live({ '/projects/pid/leads?limit=100': { status: 500, body: apiError('x', 'No.') } }))
    renderAt('/partners/p1')
    fireEvent.click(await screen.findByRole('button', { name: 'Add lead' }))
    expect(await screen.findByText(/so a lead cannot be added now/)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
