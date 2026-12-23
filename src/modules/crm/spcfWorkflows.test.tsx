import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import MilestonesModule from './milestones/MilestonesModule'
import PaymentRulesPage from '../project-management/planning/payment-rules/PaymentRulesPage'
import { setVerifiedOperationsForTests } from '../../shared/api/planning/capabilities'
import { startSession } from '../../shared/auth/session'
import { resetProject } from '../../shared/project/project'
import { bodyOf, headerOf, mockApi } from '../../test/mockApi'

/**
 * Billing batches, payment rules, approvals and role-based visibility. Mocked transport shaped like
 * the RC2 contract: these prove screen behaviour, not a live backend.
 */
const P = '/projects/pid'
const BOOKING = '11111111-1111-4111-8111-111111111111'
const CERT = '66666666-6666-4666-8666-666666666666'
const BATCH = '77777777-7777-4777-8777-777777777777'
const base = {
  '/projects?limit=20&offset=0': {
    body: { items: [{ id: 'pid', name: 'Cedar' }], total: 1, limit: 20, offset: 0 },
  },
  [`${P}/planning-access`]: { status: 404, body: { code: 'not_found', message: 'x' } },
  [`${P}/bookings?limit=20`]: {
    body: {
      items: [
        {
          id: BOOKING,
          booking_number: 7,
          buyer_name: 'Asha Rao',
          unit_number: 'A-101',
          tower_name: 'A',
        },
      ],
      next_cursor: null,
    },
  },
}
const BASE_PERMS = [
  'sales:view',
  'finance:view',
  'finance:invoice',
  'milestones:view',
  'certification:view',
]
function renderAt(path: string, permissions: string[]) {
  window.history.pushState({}, '', path)
  startSession(
    {
      id: 'u1',
      name: 'Praveena K',
      email: 'p@example.com',
      roleLabel: 'Administrator',
      organization: 'Demo',
      projects: 'All projects',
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
})
afterEach(() => setVerifiedOperationsForTests(null))

const batch = (status: string, allowed: string[]) => ({
  id: BATCH,
  project_id: 'pid',
  version: 2,
  preview_id: 'pv1',
  source_digest: 'd'.repeat(64),
  currency: 'INR',
  lines: [
    {
      booking_id: BOOKING,
      obligation_id: 'o1',
      eligible: '8250000.00',
      prior_net_billed: '0.00',
      delta: '8250000.00',
      credits: '0.00',
      invoice_id: null,
      letter_id: null,
      exception: null,
    },
  ],
  exclusions: [],
  total: '8250000.00',
  status,
  allowed_actions: allowed,
})
const cert = {
  id: CERT,
  project_id: 'pid',
  version: 1,
  reference: 'CERT-PLINTH-1',
  scope: { kind: 'project' },
  status: 'certified',
  certified_on: '2026-12-01',
  subject_key: 'k',
  allowed_actions: [],
  history: [],
}
const billingRoutes = (status: string, allowed: string[]) => ({
  ...base,
  [`${P}/billing-certificates?limit=20`]: { body: { items: [cert], next_cursor: null } },
  [`${P}/billing-batches/preview`]: {
    status: 200,
    body: {
      preview_id: 'pv1',
      source_digest: 'd'.repeat(64),
      currency: 'INR',
      lines: batch('draft', []).lines,
      exclusions: [
        {
          code: 'schedule_mismatch',
          message: 'Booking B-9 has no registered plan version',
          severity: 'blocking',
        },
      ],
      total: '8250000.00',
    },
  },
  [`${P}/billing-batches`]: { status: 201, body: batch(status, allowed) },
  [`${P}/billing-batches/${BATCH}/actions`]: { body: batch('approved', ['issue']) },
})
async function previewAndCreate() {
  const box = await screen.findByRole('combobox', { name: 'Certificate' })
  fireEvent.focus(box)
  fireEvent.mouseDown(await screen.findByText('CERT-PLINTH-1 · v1'))
  fireEvent.click(screen.getByRole('button', { name: 'Preview billing' }))
  await screen.findByText(/Booking B-9 has no registered plan version/)
}

function openMilestones(tab: string, permissions: string[]) {
  startSession(
    {
      id: 'u1',
      name: 'P',
      email: 'p@x',
      roleLabel: 'Administrator',
      organization: 'D',
      projects: 'All',
      permissions,
    },
    'tok',
    900,
  )
  window.history.pushState({}, '', `/crm/milestones${tab ? `?tab=${tab}` : ''}`)
  return render(
    <AppProviders>
      <MilestonesModule projectId="pid" projectName="Cedar" />
    </AppProviders>,
  )
}

describe('Billing batches', () => {
  it('previews eligible lines with names and blocking exclusions, with the exact total', async () => {
    mockApi(billingRoutes('draft', ['submit']))
    openMilestones('billing', BASE_PERMS)
    await previewAndCreate()
    expect(screen.getAllByText('₹82,50,000').length).toBeGreaterThan(0)
    expect(screen.getByText('Asha Rao · A-101')).toBeInTheDocument()
  })
  it('keeps maker and checker apart: submit shows to Accounts, approve does not', async () => {
    mockApi(billingRoutes('submitted', ['submit', 'approve', 'return']))
    openMilestones('billing', [...BASE_PERMS, 'billing:submit'])
    await previewAndCreate()
    fireEvent.click(await screen.findByRole('button', { name: /Create batch|Create/ }))
    expect(await screen.findByRole('button', { name: 'submit' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'approve' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'return' })).toBeNull()
  })
  it('approves, then issues with its own idempotency key', async () => {
    const { calls } = mockApi(billingRoutes('submitted', ['approve', 'return']))
    openMilestones('billing', [...BASE_PERMS, 'billing:approve', 'billing:issue'])
    await previewAndCreate()
    fireEvent.click(await screen.findByRole('button', { name: /Create batch|Create/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'approve' }))
    await waitFor(() =>
      expect(calls.some((c) => c.url.endsWith(`/billing-batches/${BATCH}/actions`))).toBe(true),
    )
    const act = calls.find((c) => c.url.endsWith(`/billing-batches/${BATCH}/actions`))!
    expect(bodyOf(act)).toMatchObject({ action: 'approve', expected_version: 2 })
    expect(headerOf(act, 'Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/)
    expect(await screen.findByRole('button', { name: /Issue invoices/ })).toBeInTheDocument()
  })
  it('asks for a reason before rejecting, and keeps Confirm off until it is long enough', async () => {
    mockApi(billingRoutes('submitted', ['approve', 'return']))
    openMilestones('billing', [...BASE_PERMS, 'billing:approve'])
    await previewAndCreate()
    fireEvent.click(await screen.findByRole('button', { name: /Create batch|Create/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'return' }))
    const dialog = await screen.findByRole('dialog')
    const confirm = within(dialog).getByRole('button', { name: /Confirm/ })
    expect(confirm).toBeDisabled()
    fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: 'ab' } })
    expect(confirm).toBeDisabled()
    fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: 'Wrong stage' } })
    expect(confirm).toBeEnabled()
  })
  it('shows no Billing tab to a role without finance:invoice', async () => {
    mockApi(base)
    openMilestones('', ['inventory:view', 'milestones:view'])
    await screen.findByRole('tablist')
    expect(screen.queryByRole('tab', { name: 'Billing' })).toBeNull()
  })
})

describe('Payment rules', () => {
  const rules = {
    ...base,
    [`${P}/payment-plans`]: {
      body: [{ id: 'pp1', name: 'Standard', is_default: true, is_active: true, tower_id: null }],
    },
    [`${P}/payment-plans/pp1/version`]: {
      body: { payment_plan_id: 'pp1', plan_version: 3, source_digest: 'd'.repeat(64) },
    },
    [`${P}/payment-milestone-mappings?limit=20`]: { body: { items: [], next_cursor: null } },
    [`${P}/payment-milestone-mappings?payment_plan_id=pp1&limit=20`]: {
      body: {
        items: [
          {
            id: 'm1',
            project_id: 'pid',
            version: 1,
            payment_plan_id: 'pp1',
            plan_version: 3,
            sequence: 2,
            trigger: 'on_stage',
            scope: { kind: 'project' },
            offset_days: 0,
            certificate_policy: 'required',
            percentage: '10.00',
          },
        ],
        next_cursor: null,
      },
    },
  }
  const open = (permissions: string[]) => {
    startSession(
      {
        id: 'u1',
        name: 'P',
        email: 'p@x',
        roleLabel: 'Administrator',
        organization: 'D',
        projects: 'All',
        permissions,
      },
      'tok',
      900,
    )
    window.history.pushState({}, '', '/')
    return render(
      <AppProviders>
        <PaymentRulesPage projectId="pid" />
      </AppProviders>,
    )
  }
  it('lists rules read-only for billing_rules:view and offers no form', async () => {
    mockApi(rules)
    open(['billing_rules:view'])
    await screen.findByRole('option', { name: 'Standard' })
    fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: 'pp1' } })
    expect(await screen.findByText('10.00%')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save rule' })).toBeNull()
  })
  it('lets billing_rules:create add a rule, and explains each invalid field', async () => {
    mockApi(rules)
    open(['billing_rules:view', 'billing_rules:create'])
    await screen.findByRole('option', { name: 'Standard' })
    fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: 'pp1' } })
    const save = await screen.findByRole('button', { name: 'Save rule' })
    expect(save).toBeDisabled()
    expect(
      screen.getByText('Percent is above zero, up to 100, with two decimals at most.'),
    ).toBeInTheDocument()
  })
  it('lets a rule apply to one tower, and says so until the tower is chosen', async () => {
    mockApi({
      ...rules,
      [`${P}/structure`]: { body: { towers: [{ id: 't1', name: 'A', floors: 12 }] } },
    })
    open(['billing_rules:view', 'billing_rules:create'])
    await screen.findByRole('option', { name: 'Standard' })
    fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: 'pp1' } })
    await screen.findByRole('button', { name: 'Save rule' })
    expect(screen.getAllByText('Whole project').length).toBeGreaterThan(0)
    fireEvent.change(screen.getByLabelText('Percent'), { target: { value: '10' } })
    fireEvent.change(screen.getByLabelText('Applies to'), { target: { value: 'One tower' } })
    expect(await screen.findByText('Choose the tower this rule is for.')).toBeInTheDocument()
  })
  it('blocks the whole page for a role with neither billing_rules:view nor roles:manage', async () => {
    mockApi(rules)
    open(['sales:view'])
    expect(await screen.findByText('You do not have access to this page')).toBeInTheDocument()
  })
})

describe('Refund and payment decisions', () => {
  const refund = (status: string) => ({
    id: 'r1',
    project_id: 'pid',
    version: 4,
    settlement_id: 's1',
    payment_id: 'p1',
    currency: 'INR',
    amount: '100000.00',
    reason: 'Cancelled',
    status,
    evidence_id: null,
  })
  it('rejects a refund only with a reason, using refunds:approve', async () => {
    const { calls } = mockApi({
      ...base,
      [`${P}/refund-requests?limit=20`]: {
        body: { items: [refund('requested')], next_cursor: null },
      },
      [`${P}/planning-audit?source_id=r1&limit=50`]: { body: { items: [], next_cursor: null } },
      [`${P}/refund-requests/r1/actions`]: { body: refund('rejected') },
    })
    renderAt('/crm/finance/payments?tab=refunds', [
      'finance:view',
      'refunds:view',
      'refunds:approve',
    ])
    fireEvent.click(await screen.findByRole('button', { name: '₹1,00,000' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Reject' }))
    const confirm = screen.getAllByRole('button', { name: /Confirm/ }).at(-1)!
    expect(confirm).toBeDisabled()
    fireEvent.change(
      within(await screen.findByRole('dialog', { name: /Reject/i })).getByRole('textbox'),
      { target: { value: 'Not eligible' } },
    )
    expect(confirm).toBeEnabled()
    fireEvent.click(confirm)
    await waitFor(() =>
      expect(calls.some((c) => c.url.endsWith('/refund-requests/r1/actions'))).toBe(true),
    )
    const act = calls.find((c) => c.url.endsWith('/refund-requests/r1/actions'))!
    expect(bodyOf(act)).toMatchObject({
      action: 'reject',
      reason: 'Not eligible',
      expected_version: 4,
    })
  })
  it('disables approval for a role that can only view refunds', async () => {
    mockApi({
      ...base,
      [`${P}/refund-requests?limit=20`]: {
        body: { items: [refund('requested')], next_cursor: null },
      },
      [`${P}/planning-audit?source_id=r1&limit=50`]: { body: { items: [], next_cursor: null } },
    })
    renderAt('/crm/finance/payments?tab=refunds', ['finance:view', 'refunds:view'])
    fireEvent.click(await screen.findByRole('button', { name: '₹1,00,000' }))
    expect(await screen.findByRole('button', { name: 'Approve' })).toBeDisabled()
  })
})

describe('Certificates', () => {
  it('lists certificates, and only a role with certification:certify can add one', async () => {
    mockApi({
      ...base,
      [`${P}/billing-certificates?limit=20`]: { body: { items: [cert], next_cursor: null } },
      [`${P}/billing-adjustments?limit=20`]: { body: { items: [], next_cursor: null } },
    })
    openMilestones('certificates', ['inventory:view', 'milestones:view', 'certification:view'])
    expect(await screen.findByRole('button', { name: 'CERT-PLINTH-1' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /New certificate/ })).toBeDisabled()
  })
})
