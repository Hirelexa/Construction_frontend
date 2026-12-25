import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../../../../app/App'
import AppProviders from '../../../../app/AppProviders'
import type { rc4, rc4_3, rc4_3_1 } from '../../../../shared/api/planning'
import { setVerifiedOperationsForTests } from '../../../../shared/api/planning/capabilities'
import { startSession } from '../../../../shared/auth/session'
import { resetProject } from '../../../../shared/project/project'
import { mockApi } from '../../../../test/mockApi'
import { accessModeOf } from './fpnaState'

/**
 * RC4.3.1 default-deny department access and bank-match ownership, against fixtures typed with the generated contract.
 * A person has exactly one state on a project (all, departments, none); "no row" is never "everything".
 */
const P = '/projects/pid/fpna'
const ME = 'u1'
const OTHER = 'u2'
const VIEW = [
  'fpna_access:view',
  'fpna_budget:view',
  'fpna_forecast:view',
  'fpna_setup:view',
  'fpna_bank:view',
  'fpna_bank:match',
]
const context = (permissions: string[]): rc4.Rc4Context => ({
  project_id: 'pid',
  organization_id: 'org',
  fiscal_start_month: 4,
  currency: 'INR',
  timezone: 'Asia/Kolkata',
  permissions,
  feeds: [],
})
const MKT = { id: 'd1', name: 'Marketing' }
const scope = (over: Partial<rc4_3.Rc43MyScope>): rc4_3.Rc43MyScope => ({
  limited: false,
  all_departments_grant: true,
  departments: [],
  note: '',
  ...over,
})
const OPS = [
  'rc4GetContext',
  'rc43MyScope',
  'rc43ListDepartmentScopes',
  'rc431GetEffectiveAccess',
  'rc431ListAccessChanges',
  'rc4ListLookups',
  'rc4ListMatches',
  'rc4ListBankRows',
  'rc431MatchHistory',
  'rc431ReassignMatch',
  'rc4ListBudgets',
  'rc4GetOverview',
]
const shell = (permissions: string[], me: Partial<rc4_3.Rc43MyScope> | 'fail') => ({
  '/projects?limit=20&offset=0': {
    body: { items: [{ id: 'pid', name: 'Cedar' }], total: 1, limit: 100, offset: 0 },
  },
  [`${P}/context`]: { body: context(permissions) },
  [`${P}/department-scopes/me`]:
    me === 'fail'
      ? {
          status: 500,
          body: { error: { code: 'x', message: 'Unavailable', details: null, request_id: 'r' } },
        }
      : { body: scope(me) },
})
function renderAt(path: string, permissions = VIEW) {
  window.history.pushState({}, '', path)
  startSession(
    {
      id: ME,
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

describe('access mode', () => {
  it('is all only for the role grant, none when limited with no departments', () => {
    expect(accessModeOf({ limited: false, departments: [] })).toBe('all')
    expect(accessModeOf({ limited: true, departments: [MKT] })).toBe('departments')
    expect(accessModeOf({ limited: true, departments: [] })).toBe('none')
  })
})

describe('default-deny shell', () => {
  it('shows one message and reads nothing financial for a person with no department assigned', async () => {
    const { calls } = mockApi(
      shell(VIEW, { limited: true, all_departments_grant: false, departments: [], note: 'none' }),
    )
    renderAt('/crm/finance/fpna/budgets')
    expect(
      await screen.findByText('No department is assigned to you on this project'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Financial planning sections' })).toBeNull()
    const lists = calls.filter(
      (c) => c.url.includes('/fpna/') && !/\/fpna\/(context|department-scopes\/me)/.test(c.url),
    )
    expect(lists).toHaveLength(0)
  })

  it('offers a person limited to a department only the screens that department can use', async () => {
    mockApi({
      ...shell(VIEW, {
        limited: true,
        all_departments_grant: false,
        departments: [MKT],
        note: 'x',
      }),
      [`${P}/budgets?fiscal_start=2027-04-01&limit=100`]: {
        body: { items: [], next_cursor: null },
      },
    })
    renderAt('/crm/finance/fpna/forecast')
    expect(await screen.findByText('This screen is closed to you')).toBeInTheDocument()
    const status = screen.getByRole('status', { name: '' })
    expect(status).toBeInTheDocument()
    expect(
      screen.getByText(/You see and prepare only Marketing on this project/),
    ).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Financial planning sections' })
    expect(within(nav).queryByRole('link', { name: 'Forecast history' })).toBeNull()
    expect(within(nav).getByRole('link', { name: 'Annual planner' })).toBeInTheDocument()
  })

  it('never falls back to "not limited" when the access answer cannot be read', async () => {
    const { calls } = mockApi(shell(VIEW, 'fail'))
    renderAt('/crm/finance/fpna/budgets')
    expect(await screen.findByRole('alert')).toHaveTextContent('Unavailable')
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Financial planning sections' })).toBeNull()
    expect(
      calls.filter(
        (c) => c.url.includes('/fpna/') && !/\/(context|department-scopes\/me)/.test(c.url),
      ),
    ).toHaveLength(0)
  })
})

describe('Department access', () => {
  const MANAGE = [...VIEW, 'fpna_setup:manage']
  const row = (user_id: string): rc4_3.Rc43Scope => ({
    id: 's1',
    user_id,
    department_id: 'd1',
    project_id: 'pid',
  })
  const effective = (over: Partial<rc4_3_1.Rc431Access>): rc4_3_1.Rc431Access => ({
    user_id: OTHER,
    mode: 'departments',
    all_departments_grant: false,
    departments: [MKT],
    assignments: [
      { scope_id: 's1', department_id: 'd1', department_name: 'Marketing', project_id: 'pid' },
    ],
    note: 'Marketing only',
    ...over,
  })
  const routes = (access: rc4_3_1.Rc431Access, perms = MANAGE) => ({
    ...shell(perms, {}),
    [`${P}/department-scopes`]: { body: { items: [row(OTHER)] } },
    [`${P}/department-scopes/changes?limit=100`]: {
      body: {
        items: [
          {
            id: 'c1',
            at: '2026-12-23T10:00:00Z',
            actor_id: ME,
            action: 'granted',
            scope_id: 's1',
            user_id: OTHER,
            department_id: 'd1',
            project_id: 'pid',
          },
        ],
      },
    },
    [`${P}/department-scopes/changes?user_id=${OTHER}&limit=50`]: {
      body: {
        items: [
          {
            id: 'c1',
            at: '2026-12-23T10:00:00Z',
            actor_id: ME,
            action: 'granted',
            scope_id: 's1',
            user_id: OTHER,
            department_id: 'd1',
            project_id: 'pid',
          },
        ],
      },
    },
    [`${P}/department-scopes/effective?user_id=${OTHER}`]: { body: access },
    [`${P}/lookups?kind=department&limit=100`]: {
      body: {
        items: [{ id: 'd1', kind: 'department', label: 'Marketing', active: true }],
        next_cursor: null,
      },
    },
    [`${P}/lookups?kind=user&limit=100`]: {
      body: {
        items: [{ id: OTHER, kind: 'user', label: 'Riya', active: true }],
        next_cursor: null,
      },
    },
  })

  it('lists who has a department and shows the effective access the server applies', async () => {
    mockApi(routes(effective({})))
    renderAt('/crm/finance/fpna/department-access', MANAGE)
    expect(await screen.findByText('People with a department assigned')).toBeInTheDocument()
    expect((await screen.findAllByText('Riya')).length).toBeGreaterThan(0)
    fireEvent.click(await screen.findByRole('button', { name: 'Effective access' }))
    expect(await screen.findByText('Assigned departments only')).toBeInTheDocument()
    expect(screen.getByText('Access change history')).toBeInTheDocument()
    expect(screen.getByText('Assigned')).toBeInTheDocument()
  })

  it('says a person with nothing assigned sees nothing, never everything', async () => {
    mockApi(
      routes(
        effective({
          mode: 'none',
          departments: [],
          assignments: [],
          note: 'No department is assigned',
        }),
      ),
    )
    renderAt('/crm/finance/fpna/department-access', MANAGE)
    fireEvent.click(await screen.findByRole('button', { name: 'Effective access' }))
    expect(await screen.findByText('No department assigned')).toBeInTheDocument()
    expect(screen.getByText(/They are not unrestricted/)).toBeInTheDocument()
  })

  it('warns that an all-departments grant comes from the role and is not changed here', async () => {
    mockApi(
      routes(
        effective({ mode: 'all', all_departments_grant: true, assignments: [], departments: [] }),
      ),
    )
    renderAt('/crm/finance/fpna/department-access', MANAGE)
    fireEvent.click(await screen.findByRole('button', { name: 'Effective access' }))
    expect(await screen.findByText(/All-departments access\./)).toBeInTheDocument()
    expect(screen.getByText(/does not change it/)).toBeInTheDocument()
  })

  it('warns, when the last assignment is removed, that the person then has no departmental access', async () => {
    mockApi(routes(effective({})))
    renderAt('/crm/finance/fpna/department-access', MANAGE)
    fireEvent.click(await screen.findByRole('button', { name: 'Effective access' }))
    fireEvent.click(await screen.findByRole('button', { name: /Remove/ }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/no departmental access at all/)).toBeInTheDocument()
  })

  it('offers no Assign button without the manage grant', async () => {
    mockApi(routes(effective({}), VIEW))
    renderAt('/crm/finance/fpna/department-access', VIEW)
    await screen.findByText('People with a department assigned')
    expect(screen.queryByRole('button', { name: /Assign a department/ })).toBeNull()
  })
})

describe('Bank match ownership', () => {
  const draft = (id: string, reason: string): rc4.Rc4Match => ({
    id,
    project_id: 'pid',
    version: 2,
    status: 'draft',
    approval_id: null,
    actions: [],
    data: {
      bank_row_id: 'b1',
      bank_version: 1,
      allocations: [{ cash_id: 'c1', version: 1, amount: '100.00' }],
      reason,
    },
  })
  const history = (id: string, owner: string): rc4_3_1.Rc431History => ({
    match_id: id,
    status: 'draft',
    version: 2,
    owner_id: owner,
    created_by: owner,
    submitted_by: null,
    entries: [
      {
        version: 1,
        action: 'created',
        actor_id: owner,
        to_owner_id: null,
        reason: null,
        at: '2026-12-23T10:00:00Z',
      },
      {
        version: 2,
        action: 'assigned',
        actor_id: ME,
        to_owner_id: owner,
        reason: 'Covering leave',
        at: '2026-12-23T11:00:00Z',
      },
    ],
  })
  const today = new Date().toISOString().slice(0, 10)
  const from = new Date(Date.now() - 90 * 86_400_000).toISOString().slice(0, 10)
  const routes = (perms: string[]) => ({
    ...shell(perms, {}),
    [`${P}/lookups?kind=bank_account&limit=5`]: {
      body: {
        items: [{ id: 'a1', kind: 'bank_account', label: 'Main', active: true }],
        next_cursor: null,
      },
    },
    [`${P}/lookups?kind=user&limit=100`]: {
      body: {
        items: [
          { id: ME, kind: 'user', label: 'Pat', active: true },
          { id: OTHER, kind: 'user', label: 'Riya', active: true },
        ],
        next_cursor: null,
      },
    },
    [`${P}/people?ids=${OTHER}`]: { body: { items: [{ id: OTHER, name: 'Riya' }] } },
    [`${P}/bank-rows?start=${from}&end=${today}&account_id=a1&unmatched_only=true&limit=50`]: {
      body: { items: [], next_cursor: null },
    },
    [`${P}/matches/mine/history`]: { body: history('mine', ME) },
    [`${P}/matches/theirs/history`]: { body: history('theirs', OTHER) },
    [`${P}/matches?start=${from}&end=${today}&account_id=a1&limit=50`]: {
      body: {
        items: [draft('mine', 'my draft'), draft('theirs', 'their draft')],
        next_cursor: null,
      },
    },
  })
  const open = () => renderAt('/crm/finance/fpna/matching')

  it('offers Edit only to the owner of a draft, and names who holds the others', async () => {
    mockApi(routes(VIEW))
    open()
    const mine = (await screen.findByText('my draft')).closest('tr') as HTMLElement
    const theirs = screen.getByText('their draft').closest('tr') as HTMLElement
    await waitFor(() =>
      expect(within(mine).getByRole('button', { name: 'Edit' })).toBeInTheDocument(),
    )
    expect(within(theirs).queryByRole('button', { name: 'Edit' })).toBeNull()
    expect(within(mine).getByRole('button', { name: 'History' })).toBeInTheDocument()
  })

  it('offers Reassign only to a holder of the reassign grant, and requires a reason', async () => {
    mockApi(routes([...VIEW, 'fpna_bank:assign']))
    open()
    const theirs = (await screen.findByText('their draft')).closest('tr') as HTMLElement
    fireEvent.click(await within(theirs).findByRole('button', { name: 'Reassign' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('button', { name: 'Reassign' })).toBeDisabled()
    expect(
      within(dialog).getByText(/The previous owner can no longer correct or send it/),
    ).toBeInTheDocument()
  })

  it('offers no Reassign without the grant', async () => {
    mockApi(routes(VIEW))
    open()
    const theirs = (await screen.findByText('their draft')).closest('tr') as HTMLElement
    await waitFor(() =>
      expect(within(theirs).getByRole('button', { name: 'History' })).toBeInTheDocument(),
    )
    expect(within(theirs).queryByRole('button', { name: 'Reassign' })).toBeNull()
  })

  it('shows the ownership history with who, to whom and why', async () => {
    mockApi(routes(VIEW))
    open()
    const theirs = (await screen.findByText('their draft')).closest('tr') as HTMLElement
    fireEvent.click(await within(theirs).findByRole('button', { name: 'History' }))
    const drawer = await screen.findByRole('dialog')
    expect(await within(drawer).findByText('Reassigned')).toBeInTheDocument()
    expect(within(drawer).getByText('Covering leave')).toBeInTheDocument()
    expect(within(drawer).getByText(/never changed or removed/)).toBeInTheDocument()
  })
})
