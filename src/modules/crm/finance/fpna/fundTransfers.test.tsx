import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../../../../app/App'
import AppProviders from '../../../../app/AppProviders'
import type { rc4, rc4_2 } from '../../../../shared/api/planning'
import { setVerifiedOperationsForTests } from '../../../../shared/api/planning/capabilities'
import { startSession } from '../../../../shared/auth/session'
import { resetProject } from '../../../../shared/project/project'
import { bodyOf, headerOf, mockApi } from '../../../../test/mockApi'

/** Fund transfers (RC4.2) against fixtures typed by the contract. */
const P = '/projects/pid/fpna'
const DEST = '22222222-2222-4222-8222-222222222222'
const MAKER = [
  'fpna_access:view',
  'fpna_fundtransfer:view',
  'fpna_fundtransfer:create',
  'fpna_bank:match',
  'fpna_cash:view',
]
const CHECKER = [
  'fpna_access:view',
  'fpna_fundtransfer:view',
  'fpna_fundtransfer:act',
  'fpna_fundtransfer:record',
  'fpna_fundtransfer:reverse',
]
const ctx = (permissions: string[]): rc4.Rc4Context => ({
  project_id: 'pid',
  organization_id: 'o',
  fiscal_start_month: 4,
  currency: 'INR',
  timezone: 'Asia/Kolkata',
  permissions,
  feeds: [],
})
const base = (p: string[]) => ({
  '/projects?limit=20&offset=0': {
    body: {
      items: [
        { id: 'pid', name: 'Cedar' },
        { id: DEST, name: 'Harbour' },
      ],
      total: 2,
      limit: 20,
      offset: 0,
    },
  },
  [`${P}/context`]: { body: ctx(p) },
})
const transfer = (over: Partial<rc4_2.Rc42Transfer> = {}): rc4_2.Rc42Transfer => ({
  id: 't1',
  source_project_id: 'pid',
  destination_project_id: DEST,
  source_account_id: 'a1',
  destination_account_id: 'a2',
  amount: '500000.00',
  currency: 'INR',
  transfer_date: '2026-12-23',
  reference: 'TR-2026-001',
  reason: 'Fund the site office',
  evidence_id: null,
  status: 'submitted',
  reconciliation_status: 'not_applicable',
  version: 3,
  approval_id: 'ap1',
  created_by: 'u-maker',
  created_at: '2026-12-23T01:00:00Z',
  approved_by: null,
  approved_at: null,
  recorded_by: null,
  recorded_at: null,
  executed_on: null,
  external_reference: null,
  reversal_reason: null,
  reversed_at: null,
  reversed_by: null,
  legs: [],
  ...over,
})
function renderAt(path: string, permissions: string[]) {
  window.history.pushState({}, '', path)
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
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}
beforeEach(() => {
  window.localStorage.clear()
  resetProject()
  setVerifiedOperationsForTests([
    'rc4GetContext',
    'rc42ListTransfers',
    'rc42GetTransfer',
    'rc42TransferHistory',
    'rc42ActTransfer',
    'rc42RecordTransfer',
    'rc42ReverseTransfer',
    'rc42PreviewTransfer',
    'rc42CreateTransfer',
    'rc4ListLookups',
    'rc41ResolvePeople',
  ])
})
afterEach(() => setVerifiedOperationsForTests(null))

describe('Fund transfers', () => {
  const routes = (t: rc4_2.Rc42Transfer, perms: string[]) => ({
    ...base(perms),
    [`${P}/transfers?direction=all&limit=20`]: { body: { items: [t], next_cursor: null } },
    [`${P}/transfers/${t.id}`]: { body: t },
    [`${P}/transfers/${t.id}/history`]: {
      body: {
        items: [
          {
            at: '2026-12-23T01:00:00Z',
            actor_id: 'u-maker',
            action: 'created',
            version: 1,
            reason: null,
            detail: {},
          },
        ],
      },
    },
    [`${P}/people?ids=u-maker`]: { body: { items: [] } },
  })
  it('lists transfers with project names and a reconciliation badge, and a maker sees New transfer', async () => {
    mockApi(
      routes(
        transfer({ status: 'recorded', reconciliation_status: 'partially_reconciled' }),
        MAKER,
      ),
    )
    renderAt('/crm/finance/fpna/fund-transfers', MAKER)
    expect(await screen.findByText('Cedar → Harbour')).toBeInTheDocument()
    expect(screen.getByText('Partly reconciled')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /New transfer/ })).toBeInTheDocument()
  })
  it('hides New transfer from a role that cannot prepare one', async () => {
    mockApi(routes(transfer(), CHECKER))
    renderAt('/crm/finance/fpna/fund-transfers', CHECKER)
    await screen.findByText('Cedar → Harbour')
    expect(screen.queryByRole('button', { name: /New transfer/ })).toBeNull()
  })
  it('approves with the version and approval id, an idempotency key and a required reason', async () => {
    const { calls } = mockApi({
      ...routes(transfer(), CHECKER),
      [`${P}/transfers/t1/actions`]: { body: transfer({ status: 'approved', version: 4 }) },
    })
    renderAt('/crm/finance/fpna/fund-transfers?transfer=t1', CHECKER)
    fireEvent.click(await screen.findByRole('button', { name: 'Approve' }))
    await screen.findAllByRole('dialog')
    const dlg = screen.getAllByRole('dialog').at(-1) as HTMLElement
    const confirm = within(dlg).getByRole('button', { name: /Confirm/ })
    expect(confirm).toBeDisabled()
    fireEvent.change(within(dlg).getByRole('textbox'), {
      target: { value: 'Funding agreed by finance' },
    })
    fireEvent.click(confirm)
    await waitFor(() =>
      expect(calls.some((c) => c.url.endsWith('/transfers/t1/actions'))).toBe(true),
    )
    const c = calls.find((x) => x.url.endsWith('/transfers/t1/actions'))!
    expect(bodyOf(c)).toEqual({
      expected_version: 3,
      action: 'approve',
      reason: 'Funding agreed by finance',
      approval_id: 'ap1',
    })
    expect(headerOf(c, 'Idempotency-Key')).toBeTruthy()
  })
  it('shows a self-decision refusal from the server instead of pretending it worked', async () => {
    mockApi({
      ...routes(transfer(), CHECKER),
      [`${P}/transfers/t1/actions`]: {
        status: 403,
        body: {
          error: {
            code: 'forbidden',
            message: 'You cannot decide your own transfer.',
            details: null,
            request_id: 'r',
          },
        },
      },
    })
    renderAt('/crm/finance/fpna/fund-transfers?transfer=t1', CHECKER)
    fireEvent.click(await screen.findByRole('button', { name: 'Approve' }))
    await screen.findAllByRole('dialog')
    const dlg = screen.getAllByRole('dialog').at(-1) as HTMLElement
    fireEvent.change(within(dlg).getByRole('textbox'), { target: { value: 'trying anyway' } })
    fireEvent.click(within(dlg).getByRole('button', { name: /Confirm/ }))
    expect(await within(dlg).findByText(/cannot decide your own transfer/)).toBeInTheDocument()
  })
  it('records the bank movement only with a date, a bank reference and a reason', async () => {
    const { calls } = mockApi({
      ...routes(transfer({ status: 'approved', version: 4 }), CHECKER),
      [`${P}/transfers/t1/record`]: { body: transfer({ status: 'recorded', version: 5 }) },
    })
    renderAt('/crm/finance/fpna/fund-transfers?transfer=t1', CHECKER)
    fireEvent.click(await screen.findByRole('button', { name: 'Record' }))
    await screen.findAllByRole('dialog')
    const dlg = screen.getAllByRole('dialog').at(-1) as HTMLElement
    const go = within(dlg).getByRole('button', { name: /Confirm/ })
    expect(go).toBeDisabled()
    fireEvent.change(dlg.querySelector('input[type=date]') as HTMLInputElement, {
      target: { value: '2026-12-23' },
    })
    const inputs = within(dlg).getAllByRole('textbox')
    fireEvent.change(inputs[0], { target: { value: 'UTR20261223001' } })
    fireEvent.change(inputs[1], { target: { value: 'Bank confirmed the movement' } })
    fireEvent.click(go)
    await waitFor(() =>
      expect(calls.some((c) => c.url.endsWith('/transfers/t1/record'))).toBe(true),
    )
    expect(bodyOf(calls.find((x) => x.url.endsWith('/transfers/t1/record'))!)).toEqual({
      expected_version: 4,
      executed_on: '2026-12-23',
      external_reference: 'UTR20261223001',
      reason: 'Bank confirmed the movement',
    })
  })
  it('offers a reversal only on a recorded transfer, and warns that a matched leg blocks it', async () => {
    mockApi(routes(transfer({ status: 'recorded', version: 6 }), CHECKER))
    renderAt('/crm/finance/fpna/fund-transfers?transfer=t1', CHECKER)
    fireEvent.click(await screen.findByRole('button', { name: 'Reverse' }))
    expect(
      await screen.findByText(/Refused while a leg is matched to a bank row/),
    ).toBeInTheDocument()
  })
})
