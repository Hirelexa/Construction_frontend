import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import AppProviders from '../../../app/AppProviders'
import { ToastProvider } from '../../../shared/components'
import { startSession } from '../../../shared/auth/session'
import { apiError, bodyOf, mockApi } from '../../../test/mockApi'
import SettlementDialog from './spcf/SettlementDialog'
import UnappliedReceipts from './UnappliedReceipts'

const P = '/projects/pid'
const LIST = `${P}/payments?unallocated=true&status=recorded&limit=20`

beforeEach(() => {
  window.localStorage.clear()
  startSession(
    {
      id: 'u1',
      name: 'Praveena K',
      email: 'praveena@example.com',
      roleLabel: 'Administrator',
      organization: 'Demo Constructions',
      projects: 'All projects',
      permissions: ['finance:view', 'finance:payments', 'finance:manage'],
    },
    'test-access-token',
    900,
  )
})

const receipt = {
  id: 'p1',
  receipt_number: 'RC/0001',
  booking_id: 'b1',
  booking_number: 7,
  payer_name: 'Asha Rao',
  amount: '100000.00',
  allocated_amount: '0.00',
  unallocated: '100000.00',
  mode: 'upi',
  reference: 'UTR1',
  received_on: '2026-11-05',
}
const invoice = (over: Record<string, unknown>) => ({
  id: 'i1',
  invoice_number: 'INV/0001',
  booking_id: 'b1',
  booking_number: 7,
  billed_to_name: 'Asha Rao',
  milestone_name: 'Foundation',
  issued_on: '2026-11-01',
  due_date: '2026-11-15',
  total_amount: '300000.00',
  received_amount: '0.00',
  balance: '300000.00',
  percent_paid: '0.00',
  status: 'open',
  ...over,
})
const booking = {
  booking_id: 'b1',
  booking_number: 7,
  buyer_name: 'Asha Rao',
  status: 'active',
  agreement_value: '5000000.00',
  invoiced: '300000.00',
  received: '100000.00',
  pending: '300000.00',
  overdue: '0.00',
  advance: '100000.00',
  milestones: [],
  invoices: [invoice({}), invoice({ id: 'i2', invoice_number: 'INV/0002', status: 'void' })],
  payments: [],
}

describe('receipts not applied to an invoice', () => {
  const renderPanel = (canApply = true, onChanged: () => void = () => undefined) =>
    render(
      <AppProviders>
        <ToastProvider>
          <UnappliedReceipts projectId="pid" rev={0} canApply={canApply} onChanged={onChanged} />
        </ToastProvider>
      </AppProviders>,
    )

  it('lists them, offers only invoices with a balance, and applies on the person’s choice', async () => {
    let listed = 0
    let changed = 0
    const { calls } = mockApi({
      [LIST]: () => ({
        body: { items: ++listed === 1 ? [receipt] : [], next_cursor: null },
      }),
      [`${P}/bookings/b1/finance`]: { body: booking },
      [`${P}/invoices/i1/apply-advance`]: { body: { ...invoice({}), timeline: [], reminders: [] } },
    })
    renderPanel(true, () => (changed += 1))
    expect(await screen.findByText(/Asha Rao · Booking #7/)).toBeInTheDocument()
    // Nothing is applied by listing.
    expect(calls.some((c) => c.url.endsWith('/apply-advance'))).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Apply to an invoice' }))
    expect(await screen.findByText(/INV\/0001/)).toBeInTheDocument()
    expect(screen.queryByText(/INV\/0002/)).not.toBeInTheDocument() // void
    fireEvent.click(screen.getByRole('button', { name: 'Apply to invoice INV/0001' }))
    await waitFor(() => expect(changed).toBe(1))
    const post = calls.filter((c) => c.url.endsWith('/invoices/i1/apply-advance'))
    expect(post).toHaveLength(1)
    expect(post[0]?.init.method).toBe('POST')
    // The list is read again and the receipt is gone.
    await waitFor(() => expect(screen.queryByText(/Asha Rao · Booking #7/)).not.toBeInTheDocument())
  })

  it('shows nothing when no receipt is waiting', async () => {
    const { calls } = mockApi({ [LIST]: { body: { items: [], next_cursor: null } } })
    renderPanel()
    await waitFor(() => expect(calls.some((c) => c.url.endsWith(LIST))).toBe(true))
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByText('Receipts not applied to an invoice')).not.toBeInTheDocument()
  })

  it('says so when the buyer has no invoice with a balance', async () => {
    mockApi({
      [LIST]: { body: { items: [receipt], next_cursor: null } },
      [`${P}/bookings/b1/finance`]: { body: { ...booking, invoices: [] } },
    })
    renderPanel()
    fireEvent.click(await screen.findByRole('button', { name: 'Apply to an invoice' }))
    expect(await screen.findByText(/no invoice with a balance/)).toBeInTheDocument()
  })

  it('is read-only for a role that cannot take payments', async () => {
    mockApi({ [LIST]: { body: { items: [receipt], next_cursor: null } } })
    renderPanel(false)
    expect(await screen.findByRole('button', { name: 'Apply to an invoice' })).toBeDisabled()
  })

  it('shows the server’s refusal and keeps the receipt', async () => {
    mockApi({
      [LIST]: { body: { items: [receipt], next_cursor: null } },
      [`${P}/bookings/b1/finance`]: { body: booking },
      [`${P}/invoices/i1/apply-advance`]: {
        status: 409,
        body: apiError('conflict', 'There is no advance to apply to this invoice.'),
      },
    })
    renderPanel()
    fireEvent.click(await screen.findByRole('button', { name: 'Apply to an invoice' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Apply to invoice INV/0001' }))
    expect(
      await screen.findByText('There is no advance to apply to this invoice.'),
    ).toBeInTheDocument()
    expect(screen.getByText(/Asha Rao · Booking #7/)).toBeInTheDocument()
  })
})

describe('recording a cancellation settlement', () => {
  const BOOKINGS = `${P}/finance/bookings?limit=20&include_cancelled=true`
  const renderDialog = (done: string[] = []) =>
    render(
      <AppProviders>
        <ToastProvider>
          <SettlementDialog
            projectId="pid"
            onClose={() => done.push('closed')}
            onDone={() => done.push('done')}
          />
        </ToastProvider>
      </AppProviders>,
    )

  const pick = async () => {
    fireEvent.focus(screen.getByPlaceholderText('Search by buyer, booking or unit'))
    fireEvent.mouseDown(await screen.findByText(/Booking #7 · Asha Rao/))
  }
  const routes = {
    [BOOKINGS]: {
      body: [
        {
          id: 'b1',
          booking_number: 7,
          buyer_name: 'Asha Rao',
          unit_number: 'A-0101',
          status: 'cancelled',
        },
        {
          id: 'b2',
          booking_number: 8,
          buyer_name: 'Asha Menon',
          unit_number: 'A-0102',
          status: 'active',
        },
      ],
    },
    [`${P}/bookings/b1/finance`]: {
      body: {
        payments: [
          { id: 'p1', receipt_number: 'RC/1', amount: '100000.00', status: 'recorded' },
          { id: 'p2', receipt_number: 'RC/2', amount: '50000.00', status: 'void' },
        ],
      },
    },
  }

  it('offers only cancelled bookings, works out the refund from recorded receipts and posts the settlement', async () => {
    const done: string[] = []
    const { calls } = mockApi({
      ...routes,
      [`${P}/bookings/b1/settlement`]: { status: 201, body: { id: 's1' } },
    })
    renderDialog(done)
    await pick()
    expect(screen.queryByText(/Asha Menon/)).not.toBeInTheDocument() // an active booking
    expect(await screen.findAllByText('₹1,00,000')).not.toHaveLength(0) // the void receipt is left out
    const confirm = screen.getByRole('button', { name: 'Record settlement' })
    expect(confirm).toBeDisabled()
    fireEvent.change(screen.getByLabelText(/Amount kept/), { target: { value: '20000' } })
    fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: 'Cancellation charge' } })
    expect(await screen.findByText('₹80,000')).toBeInTheDocument()
    fireEvent.click(confirm)
    await waitFor(() => expect(done).toContain('done'))
    const post = calls.find((c) => c.url.endsWith('/bookings/b1/settlement'))
    expect(bodyOf(post!)).toEqual({ forfeited_amount: '20000.00', reason: 'Cancellation charge' })
  })

  it('refuses an amount kept above what was received', async () => {
    mockApi(routes)
    renderDialog()
    await pick()
    await screen.findAllByText('₹1,00,000')
    fireEvent.change(screen.getByLabelText(/Amount kept/), { target: { value: '150000' } })
    fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: 'Cancellation charge' } })
    expect(screen.getByText(/cannot be more than the amount received/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Record settlement' })).toBeDisabled()
  })

  it('shows the server’s message when it refuses', async () => {
    mockApi({
      ...routes,
      [`${P}/bookings/b1/settlement`]: {
        status: 409,
        body: apiError('conflict', 'This booking already has a settlement.'),
      },
    })
    renderDialog()
    await pick()
    await screen.findAllByText('₹1,00,000')
    fireEvent.change(screen.getByLabelText(/Amount kept/), { target: { value: '0' } })
    fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: 'Cancellation charge' } })
    fireEvent.click(screen.getByRole('button', { name: 'Record settlement' }))
    expect(await screen.findByText('This booking already has a settlement.')).toBeInTheDocument()
  })
})
