import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../../../../app/App'
import AppProviders from '../../../../app/AppProviders'
import type { rc4, rc4_3_2 } from '../../../../shared/api/planning'
import { setVerifiedOperationsForTests } from '../../../../shared/api/planning/capabilities'
import { startSession } from '../../../../shared/auth/session'
import { resetProject } from '../../../../shared/project/project'
import { mockApi } from '../../../../test/mockApi'

/** RC4.3.2 screens against fixtures typed with the proposed contract. They prove screen behaviour, not a running backend. */
const P = '/projects/pid/fpna'
const PERMS = [
  'fpna_access:view',
  'fpna_policy:view',
  'fpna_policy:manage',
  'fpna_setup:view',
  'fpna_setup:manage',
  'fpna_report:export',
  'fpna_cash:view',
]
const ctx = (permissions = PERMS): rc4.Rc4Context => ({
  project_id: 'pid',
  organization_id: 'org',
  fiscal_start_month: 4,
  currency: 'INR',
  timezone: 'Asia/Kolkata',
  permissions,
  feeds: [],
})
const shell = (permissions = PERMS) => ({
  '/projects?limit=20&offset=0': {
    body: { items: [{ id: 'pid', name: 'Cedar' }], total: 1, limit: 100, offset: 0 },
  },
  [`${P}/context`]: { body: ctx(permissions) },
  [`${P}/department-scopes/me`]: {
    body: { limited: false, all_departments_grant: true, departments: [], note: '' },
  },
})
const OPS = [
  'rc4GetContext',
  'rc43MyScope',
  'rc432ListApprovalPolicies',
  'rc432ListBudgetPolicies',
  'rc432ListPolicyApprovers',
  'rc432SimulateApproval',
  'rc432ValidateApprovalPolicy',
  'rc432SearchPeople',
  'rc432ListAccessRequests',
  'rc432ListExports',
  'rc4ListLookups',
  'rc43ListDepartmentScopes',
  'rc431ListAccessChanges',
]
function renderAt(path: string, permissions = PERMS) {
  window.history.pushState({}, '', path)
  startSession(
    {
      id: 'u1',
      name: 'Pat',
      email: 'p@x',
      roleLabel: 'Administrator',
      organization: 'D',
      projects: 'All',
      permissions,
    },
    'tok',
    900,
  )
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}
beforeEach(() => {
  window.localStorage.clear()
  resetProject()
  setVerifiedOperationsForTests(OPS)
})
afterEach(() => setVerifiedOperationsForTests(null))

const policy = (over: Partial<rc4_3_2.Rc432Policy> = {}): rc4_3_2.Rc432Policy => ({
  actions: ['activate'],
  activated_by: null,
  created_at: '2026-12-23T10:00:00Z',
  created_by: 'u2',
  currency: 'INR',
  delegation_allowed: false,
  department_id: null,
  effective_from: '2026-12-23',
  escalation: null,
  expires_on: null,
  id: 'pol1',
  project_id: null,
  levels: [{ name: 'Checker', order: 1, approver_user_id: 'u3' }],
  max_amount: null,
  min_amount: '0.00',
  mode: 'sequential',
  name: 'Routine movements',
  policy_key: 'k',
  required_count: 1,
  status: 'draft',
  transaction_type: 'budget_movement',
  version: 1,
  ...over,
})
const emptyPage = { body: { items: [], next_cursor: null } }

describe('Approval policies (proposed RC4.3.2)', () => {
  it('lists policies with their range, levels, status and version, and never invents a limit', async () => {
    mockApi({
      ...shell(),
      [`${P}/approval-policies?limit=100`]: {
        body: { items: [policy({ max_amount: null })], next_cursor: null },
      },
      [`${P}/budget-policies?limit=100`]: emptyPage,
    })
    renderAt('/crm/finance/fpna/approval-policies')
    expect(await screen.findByText('Routine movements')).toBeInTheDocument()
    expect(screen.getByText('No maximum')).toBeInTheDocument()
    expect(screen.getAllByText('Budget movement').length).toBeGreaterThan(0)
    expect(screen.getByText(/1 \(sequential\): Checker/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Activate' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'New policy' })).toBeInTheDocument()
  })

  it('offers no Activate or New policy to a person who can only view', async () => {
    const view = ['fpna_access:view', 'fpna_policy:view']
    mockApi({
      ...shell(view),
      [`${P}/approval-policies?limit=100`]: { body: { items: [policy()], next_cursor: null } },
      [`${P}/budget-policies?limit=100`]: emptyPage,
    })
    renderAt('/crm/finance/fpna/approval-policies', view)
    await screen.findByText('Routine movements')
    expect(screen.queryByRole('button', { name: 'Activate' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'New policy' })).toBeNull()
  })

  it('says it is waiting for the server when the backend does not serve the operations yet', async () => {
    mockApi({
      ...shell(),
      [`${P}/approval-policies?limit=100`]: {
        status: 404,
        body: {
          error: { code: 'not_found', message: 'Not Found', details: null, request_id: 'r' },
        },
      },
      [`${P}/budget-policies?limit=100`]: {
        status: 404,
        body: {
          error: { code: 'not_found', message: 'Not Found', details: null, request_id: 'r' },
        },
      },
    })
    renderAt('/crm/finance/fpna/approval-policies')
    expect((await screen.findAllByText(/is waiting for the server/)).length).toBeGreaterThan(0)
    expect(screen.queryByText(/do not have access/i)).toBeNull()
  })

  it('previews the approval path for an illustrative amount and says nothing is created', async () => {
    const sim: rc4_3_2.Rc432Simulation = {
      blockers: [],
      coverage: 'covered',
      explanation: 'Policy "Routine movements" applies.',
      levels: [
        {
          name: 'Checker',
          order: 1,
          approvers: [
            { eligible: true, name: 'Asha', user_id: 'u3', reason: null },
            { eligible: false, name: 'Pat', user_id: 'u1', reason: 'prepared it' },
          ],
        },
      ],
      mode: 'sequential',
      required_count: 1,
      policy_id: 'pol1',
      policy_version: 1,
    }
    const { calls } = mockApi({
      ...shell(),
      [`${P}/approval-policies?limit=100`]: emptyPage,
      [`${P}/budget-policies?limit=100`]: emptyPage,
      [`${P}/approval-policies/simulate`]: { body: sim },
    })
    renderAt('/crm/finance/fpna/approval-policies')
    await screen.findByText('Preview the approval path')
    expect(screen.getByText(/no transaction is\s+created/i)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/Illustrative amount/), { target: { value: '250000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }))
    expect(await screen.findByText('A policy covers this amount')).toBeInTheDocument()
    expect(screen.getByText(/Pat \(not eligible: prepared it\)/)).toBeInTheDocument()
    const sent = JSON.parse(String(calls.find((c) => c.url.endsWith('/simulate'))!.init.body))
    expect(sent).toMatchObject({
      amount: '250000.00',
      project_id: 'pid',
      transaction_type: 'budget_movement',
    })
  })
  it('explains the band rule and offers only approvers the server lists for the chosen type', async () => {
    const { calls } = mockApi({
      ...shell(),
      [`${P}/approval-policies?limit=100`]: emptyPage,
      [`${P}/budget-policies?limit=100`]: emptyPage,
      [`${P}/lookups?kind=department&limit=100`]: emptyPage,
      [`${P}/approval-policy-approvers?transaction_type=budget_movement&limit=20`]: {
        body: {
          items: [
            { id: 'u3', kind: 'user', label: 'Asha Checker' },
            { id: 'r1', kind: 'role', label: 'Finance Head' },
          ],
          next_cursor: null,
        },
      },
    })
    renderAt('/crm/finance/fpna/approval-policies')
    fireEvent.click(await screen.findByRole('button', { name: 'New policy' }))
    const dialog = await screen.findByRole('dialog')
    expect(
      within(dialog).getByText(/minimum is not included and the maximum is included/i),
    ).toBeInTheDocument()
    expect(within(dialog).getByText(/start it at the previous maximum/i)).toBeInTheDocument()
    fireEvent.focus(within(dialog).getByRole('combobox', { name: 'Level 1 approver' }))
    expect(await within(dialog).findByRole('option', { name: /Asha Checker/ })).toBeInTheDocument()
    expect(within(dialog).getByRole('option', { name: /Finance Head/ })).toBeInTheDocument()
    expect(
      calls.some((c) =>
        c.url.includes('/approval-policy-approvers?transaction_type=budget_movement'),
      ),
    ).toBe(true)
    fireEvent.mouseDown(within(dialog).getByRole('option', { name: /Asha Checker/ }))
    expect(await within(dialog).findByText('Asha Checker')).toBeInTheDocument()
  })
})

describe('Unused-budget policies: listing needs fpna_budget:view, creating needs fpna_policy:manage', () => {
  const budgetPolicy: rc4_3_2.Rc432BudgetPolicy = {
    id: 'bp1',
    version: 1,
    status: 'draft',
    name: 'Carry within the year',
    project_id: 'pid',
    department_id: null,
    eligible_category_ids: [],
    actions_allowed: ['carry_forward'],
    carry_cap_percent: null,
    carry_cap_amount: null,
    expiry_months: null,
    same_year_only: true,
    max_months_ahead: null,
    effective_from: '2026-12-23',
    expires_on: null,
    created_by: 'u2',
    actions: ['activate'],
  }
  const listCalls = (calls: { url: string }[]) =>
    calls.filter((c) => c.url.includes('/fpna/budget-policies'))

  it('keeps the create button for a policy manager without budget view, and says in place why the list is not shown', async () => {
    const { calls } = mockApi({
      ...shell(),
      [`${P}/approval-policies?limit=100`]: emptyPage,
      [`${P}/lookups?kind=department&limit=100`]: emptyPage,
    })
    renderAt('/crm/finance/fpna/approval-policies')
    const note = await screen.findByText(/may create unused-budget policies, but may not list/)
    expect(note).toHaveTextContent(/A draft you save will not appear here/)
    // The refused list is never asked for.
    expect(listCalls(calls)).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'New unused-budget policy' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/will not appear on this page/)).toBeInTheDocument()
  })

  it('offers a viewer of policies without budget view neither the list nor the create button', async () => {
    const view = ['fpna_access:view', 'fpna_policy:view']
    const { calls } = mockApi({
      ...shell(view),
      [`${P}/approval-policies?limit=100`]: emptyPage,
    })
    renderAt('/crm/finance/fpna/approval-policies', view)
    const note = await screen.findByText(/may not list them/)
    expect(note).not.toHaveTextContent(/draft you save/)
    expect(screen.queryByRole('button', { name: 'New unused-budget policy' })).toBeNull()
    expect(listCalls(calls)).toHaveLength(0)
  })

  it('lists the policies, with the actions the server offers, for a policy manager who can view budgets', async () => {
    const both = [...PERMS, 'fpna_budget:view']
    mockApi({
      ...shell(both),
      [`${P}/approval-policies?limit=100`]: emptyPage,
      [`${P}/budget-policies?limit=100`]: { body: { items: [budgetPolicy], next_cursor: null } },
    })
    renderAt('/crm/finance/fpna/approval-policies', both)
    expect(await screen.findByText('Carry within the year')).toBeInTheDocument()
    expect(screen.queryByText(/may not list/)).toBeNull()
    expect(screen.getByRole('button', { name: 'New unused-budget policy' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Activate' })).toBeInTheDocument()
  })
})

describe('Employee register and access requests (proposed RC4.3.2)', () => {
  const person: rc4_3_2.Rc432Person = {
    access_status: 'active',
    assigned_projects: [{ id: 'pid', name: 'Cedar' }],
    department: { id: 'd1', name: 'Marketing' },
    designation: 'Head',
    display_name: 'Riya Sen',
    effective_mode: 'departments',
    employee_code: 'E-104',
    employee_id: 'e1',
    financial_roles: ['Marketing Head'],
    user_id: 'u4',
  }
  const req = (over: Partial<rc4_3_2.Rc432AccessRequest>): rc4_3_2.Rc432AccessRequest => ({
    actions: [],
    decided_at: null,
    decided_by: null,
    decision_reason: null,
    department_id: 'd1',
    department_name: 'Marketing',
    id: 'r1',
    project_id: null,
    reason: 'Needs the budgets',
    requested_at: '2026-12-23T10:00:00Z',
    requested_by: 'u1',
    scope: 'organization',
    status: 'pending',
    user_id: 'u4',
    user_name: 'Riya Sen',
    version: 1,
    ...over,
  })
  const base = (requests: rc4_3_2.Rc432AccessRequest[]) => ({
    ...shell(),
    [`${P}/department-scopes`]: emptyPage,
    [`${P}/department-scopes/changes?limit=100`]: emptyPage,
    [`${P}/lookups?kind=department&limit=100`]: emptyPage,
    [`${P}/lookups?kind=user&limit=100`]: emptyPage,
    [`${P}/access-people?limit=50`]: { body: { items: [person], next_cursor: null } },
    [`${P}/access-requests?status=pending&limit=50`]: {
      body: { items: requests, next_cursor: null },
    },
  })

  it('shows code, name, department, designation, roles, projects, scope and status from the lookup', async () => {
    mockApi(base([]))
    renderAt('/crm/finance/fpna/department-access')
    expect(await screen.findByText('E-104')).toBeInTheDocument()
    for (const t of [
      'Riya Sen',
      'Head',
      'Marketing Head',
      'Cedar',
      'Assigned departments',
      'active',
    ])
      expect(screen.getAllByText(t).length).toBeGreaterThan(0)
  })

  it('offers Approve only where the server lists it, so the requester sees that another person must decide', async () => {
    mockApi(
      base([
        req({}),
        req({ id: 'r2', actions: ['approve', 'reject'], requested_by: 'u9', user_name: 'Dev Rao' }),
      ]),
    )
    renderAt('/crm/finance/fpna/department-access')
    const waiting = await screen.findByText('Waiting for another person')
    expect(waiting).toBeInTheDocument()
    const mine = screen.getAllByText('Needs the budgets')[0].closest('tr') as HTMLElement
    expect(within(mine).queryByRole('button', { name: 'Approve' })).toBeNull()
    const theirs = screen.getByText('Dev Rao').closest('tr') as HTMLElement
    expect(within(theirs).getByRole('button', { name: 'Approve' })).toBeInTheDocument()
    expect(within(theirs).getByRole('button', { name: 'Reject' })).toBeInTheDocument()
  })
})

describe('Export register (proposed RC4.3.2)', () => {
  const file = (over: Partial<rc4_3_2.Rc432Export>): rc4_3_2.Rc432Export => ({
    can_download: true,
    created_at: '2026-12-23T10:00:00Z',
    created_by: 'u1',
    expires_at: '2026-12-24T10:00:00Z',
    file_id: 'f1',
    format: 'csv',
    id: 'e1',
    reason: null,
    report: 'budget',
    scope: 'project',
    status: 'ready',
    ...over,
  })
  it('shows a Download button only for a ready file the server says may be downloaded', async () => {
    mockApi({
      ...shell(),
      [`${P}/lookups?kind=bank_account&limit=5`]: emptyPage,
      [`${P}/exports?limit=50`]: {
        body: {
          items: [
            file({}),
            file({ id: 'e2', report: 'cash', status: 'expired' }),
            file({
              id: 'e3',
              report: 'loan',
              status: 'revoked',
              can_download: false,
              reason: 'Your access to this report was withdrawn.',
            }),
          ],
          next_cursor: null,
        },
      },
    })
    renderAt('/crm/finance/fpna/reports')
    expect(await screen.findByText('Your prepared reports')).toBeInTheDocument()
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Download' })).toHaveLength(1))
    expect(screen.getByText('The file has expired; prepare it again.')).toBeInTheDocument()
    expect(screen.getByText('Your access to this report was withdrawn.')).toBeInTheDocument()
  })
})
