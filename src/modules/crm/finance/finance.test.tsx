import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../../app/App'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { resetProject } from '../../../shared/project/project'
import { apiError, bodyOf, headerOf, mockApi, type Call } from '../../../test/mockApi'
import { withWordStyle } from './printStyle'

// jsdom cannot draw a page, so the PDF itself is not made here: only what is asked of it.
const pdf = vi.hoisted(() => ({ downloadHtmlAsPdf: vi.fn(async () => undefined) }))
vi.mock('@shared/utils/htmlPdf', () => pdf)

const P = '/projects/pid'
const PROJECTS = '/projects?limit=20&offset=0'
const MONTH = new Date().toISOString().slice(0, 7)

const ALL = [
  'finance:view',
  'finance:invoice',
  'finance:payments',
  'finance:expenses',
  'finance:manage',
  'finance:reconcile',
  'finance:close_period',
]

const row = (over: Record<string, unknown> = {}) => ({
  id: 'inv1',
  invoice_number: 'INV/2026-27/0001',
  booking_id: 'b1',
  booking_number: 7,
  billed_to_name: 'Asha Rao',
  milestone_name: 'Foundation',
  issued_on: '2026-11-01',
  due_date: '2026-11-15',
  total_amount: '500000.00',
  received_amount: '200000.00',
  balance: '300000.00',
  percent_paid: '40.00',
  status: 'partly_paid',
  ...over,
})
const LIST = {
  items: [
    row(),
    row({
      id: 'inv2',
      invoice_number: 'INV/2026-27/0002',
      billed_to_name: 'Vikram Shah',
      received_amount: '0.00',
      balance: '500000.00',
      percent_paid: '0.00',
      status: 'overdue',
    }),
  ],
  next_cursor: null,
}
const STATS = {
  invoiced: '1000000.00',
  received: '200000.00',
  pending: '800000.00',
  overdue: '500000.00',
  invoice_count: 2,
  overdue_count: 1,
}
const NONE_UNAPPLIED = { items: [], next_cursor: null }
const DETAIL = {
  ...row(),
  billed_to_address: 'Flat 4B, Cedar Heights',
  agreement_value: '5000000.00',
  share_percent: '10.00',
  taxable_amount: '500000.00',
  tax_percent: '0.00',
  tax_amount: '0.00',
  void_reason: null,
  timeline: [
    {
      allocation_id: 'al1',
      payment_id: 'p1',
      receipt_number: 'RC/2026-27/0001',
      amount: '200000.00',
      mode: 'upi',
      reference: 'UTR123',
      received_on: '2026-11-05',
      recon_state: 'reconciled',
    },
  ],
  reminders: [],
}
const BOOKING = {
  booking_id: 'b1',
  booking_number: 7,
  buyer_name: 'Asha Rao',
  status: 'active',
  agreement_value: '5000000.00',
  invoiced: '500000.00',
  received: '200000.00',
  pending: '300000.00',
  overdue: '0.00',
  advance: '0.00',
  milestones: [
    {
      id: 'm1',
      seq: 1,
      name: 'Foundation',
      percent: '10.00',
      amount: '500000.00',
      trigger: 'on_stage',
      due_in_days: 7,
      due_date: null,
      completed_at: null,
      invoice_id: null,
    },
    {
      id: 'm2',
      seq: 2,
      name: 'Plinth',
      percent: '10.00',
      amount: '500000.00',
      trigger: 'on_stage',
      due_in_days: 7,
      due_date: null,
      completed_at: null,
      invoice_id: 'inv1',
    },
  ],
  invoices: [row()],
  payments: [],
  settlement: null,
}
const PICK = [
  {
    id: 'b1',
    booking_number: 7,
    buyer_name: 'Asha Rao',
    unit_number: '4B',
    status: 'active',
    agreement_value: '5000000.00',
  },
]

type Routes = NonNullable<Parameters<typeof mockApi>[0]>
const routes = (over: Routes = {}): Routes => ({
  [PROJECTS]: { body: { items: [{ id: 'pid', name: 'Cedar' }], total: 1, limit: 100, offset: 0 } },
  [`${P}/invoices?status=all&limit=20`]: { body: LIST },
  [`${P}/invoices/stats?status=all`]: { body: STATS },
  [`${P}/payments?unallocated=true&status=recorded&limit=20`]: { body: NONE_UNAPPLIED },
  [`${P}/invoices/inv1`]: { body: DETAIL },
  [`${P}/invoices/inv2`]: {
    body: { ...DETAIL, ...LIST.items[1], timeline: [], reminders: [] },
  },
  [`${P}/bank-accounts`]: { body: [] },
  [`${P}/signature`]: { body: null },
  ...over,
})

const posts = (all: Call[], suffix: string) =>
  all.filter((c) => c.url.endsWith(suffix) && c.init.method === 'POST')

function renderAt(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

const signInWith = (permissions: string[], logoVersion: number | null = null) =>
  startSession(
    {
      id: 'u1',
      name: 'Praveena K',
      email: 'praveena@example.com',
      roleLabel: 'Administrator',
      organization: 'Demo Constructions',
      logoVersion,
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

describe('Finance: invoices and payments', () => {
  it('shows the server totals and the selected invoice with its payments', async () => {
    mockApi(routes())
    renderAt('/finance/invoices')
    const totals = await screen.findByLabelText('Invoice totals')
    await waitFor(() =>
      expect(within(totals).getByText('2 invoices to buyers')).toBeInTheDocument(),
    )
    expect(within(totals).getByText('₹8.0 L')).toBeInTheDocument() // pending
    const invoice = await screen.findByLabelText('Invoice INV/2026-27/0001')
    expect(within(invoice).getByText('Flat 4B, Cedar Heights')).toBeInTheDocument()
    expect(within(invoice).getByText(/receipt RC\/2026-27\/0001/)).toBeInTheDocument()
    expect(within(invoice).getByText('Reconciled')).toBeInTheDocument()
    expect(within(invoice).getByText('40% paid')).toBeInTheDocument()
    fireEvent.click(within(screen.getByLabelText('Invoices')).getByText('Vikram Shah'))
    expect(await screen.findByLabelText('Invoice INV/2026-27/0002')).toBeInTheDocument()
  })

  it('names the flat and the milestone on each invoice, and the flat on its detail', async () => {
    mockApi(
      routes({
        [`${P}/invoices?status=all&limit=20`]: {
          body: {
            items: [
              row({ unit_number: '4B' }),
              row({
                id: 'inv2',
                invoice_number: 'INV/2026-27/0002',
                billed_to_name: 'Vikram Shah',
                unit_number: '9A',
                milestone_name: null,
              }),
            ],
            next_cursor: null,
          },
        },
        [`${P}/invoices/inv1`]: { body: { ...DETAIL, unit_number: '4B' } },
      }),
    )
    renderAt('/finance/invoices')
    const list = await screen.findByLabelText('Invoices')
    expect(await within(list).findByText('Flat 4B · Foundation')).toBeInTheDocument()
    expect(within(list).getByText('Flat 9A · Ad hoc invoice')).toBeInTheDocument()
    const invoice = await screen.findByLabelText('Invoice INV/2026-27/0001')
    expect(within(invoice).getByText('Flat 4B · Booking 7')).toBeInTheDocument()
  })

  it('still shows the milestone, with no flat, when the server does not send one yet', async () => {
    mockApi(routes()) // the rows carry no unit_number, as an older server answers
    renderAt('/finance/invoices')
    const list = await screen.findByLabelText('Invoices')
    expect(await within(list).findAllByText('Foundation')).toHaveLength(2)
    expect(within(list).queryByText(/Flat /)).toBeNull()
    const invoice = await screen.findByLabelText('Invoice INV/2026-27/0001')
    expect(within(invoice).getByText('Booking 7')).toBeInTheDocument()
  })

  it('starts with the invoice number the global search links with (?q=)', async () => {
    const number = 'INV/2026-27/0002'
    const { calls } = mockApi(
      routes({
        [`${P}/invoices?status=all&q=INV%2F2026-27%2F0002&limit=20`]: {
          body: { items: [LIST.items[1]], next_cursor: null },
        },
        [`${P}/invoices/stats?status=all&q=INV%2F2026-27%2F0002`]: { body: STATS },
        [`${P}/payments?unallocated=true&status=recorded&limit=20`]: { body: NONE_UNAPPLIED },
      }),
    )
    renderAt(`/finance/invoices?q=${encodeURIComponent(number)}`)
    expect(await screen.findByLabelText('Search invoices')).toHaveValue(number)
    expect(await screen.findByLabelText(`Invoice ${number}`)).toBeInTheDocument()
    expect(calls.some((c) => c.url.includes('q=INV%2F2026-27%2F0002'))).toBe(true)
  })

  it('prints the default logo when the organization has none', async () => {
    const { calls } = mockApi(routes())
    renderAt('/finance/invoices')
    const invoice = await screen.findByLabelText('Invoice INV/2026-27/0001')
    expect(within(invoice).getByAltText('Bonsai housing')).toBeInTheDocument()
    expect(calls.some((c) => c.url.includes('/organization/logo'))).toBe(false)
  })

  it('previews the formatted invoice, and prints only that document', async () => {
    const pagePrint = vi.spyOn(window, 'print').mockImplementation(() => undefined)
    mockApi(routes({ [`${P}/invoices/inv1`]: { body: { ...DETAIL, billed_to_name: 'Asha <b>' } } }))
    renderAt('/finance/invoices')
    const invoice = await screen.findByLabelText('Invoice INV/2026-27/0001')
    expect(invoice.parentElement).toHaveClass('invoice-print-page')
    fireEvent.click(within(invoice).getByRole('button', { name: 'Download invoice' }))

    const frame = await screen.findByTitle<HTMLIFrameElement>('Invoice preview')
    const html = frame.getAttribute('srcdoc') ?? ''
    expect(html).toContain('INV/2026-27/0001')
    expect(html).toContain('Asha &lt;b&gt;')
    expect(html).toContain('Rs. 3,00,000/-') // the balance
    expect(html).toContain('RC/2026-27/0001')
    expect(html).toContain('DUE DATE FOR PAYMENT: 15/11/2026')
    expect(withWordStyle(html)).toMatch(/@page Sheet .*<body[^>]*>\s*<div class="sheet" style=/s)
    expect(screen.getByText(/No signature yet/)).toBeInTheDocument()

    // PDF saves a file straight away: no print dialog at all.
    pdf.downloadHtmlAsPdf.mockClear()
    const dialog = screen.getByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'PDF' }))
    await waitFor(() => expect(pdf.downloadHtmlAsPdf).toHaveBeenCalledOnce())
    const [sent, filename, fit] = pdf.downloadHtmlAsPdf.mock.calls[0] as unknown as [
      string,
      string,
      string,
    ]
    expect(sent).toContain('INV/2026-27/0001')
    expect(sent).not.toContain('@media print')
    expect([filename, fit]).toEqual(['Invoice-INV-2026-27-0001', 'auto'])
    expect(pagePrint).not.toHaveBeenCalled()

    pagePrint.mockRestore()
  })

  it('signs the invoice and the demand letter, unless the box is unticked', async () => {
    const gap = '<!--SIGNATURE--><div style="line-height:34px;">&nbsp;</div><!--/SIGNATURE-->'
    mockApi(
      routes({
        [`${P}/signature`]: {
          body: {
            data_url: 'data:image/png;base64,AAAA',
            width: 400,
            height: 100,
            name: 'Ravi $& <Kumar>',
            title: 'Director',
          },
        },
        [`${P}/invoices/inv1/demand-letter/html`]: {
          body: {
            html: `<head></head><p>Letter</p>${gap}`,
            word_filename: 'l.doc',
            buyer_email: null,
            subject: 's',
          },
        },
      }),
    )
    renderAt('/finance/invoices')
    const invoice = await screen.findByLabelText('Invoice INV/2026-27/0001')
    for (const [button, title] of [
      ['Download invoice', 'Invoice preview'],
      ['Demand letter', 'Demand letter preview'],
    ]) {
      fireEvent.click(within(invoice).getByRole('button', { name: button }))
      const html = async () => (await screen.findByTitle(title)).getAttribute('srcdoc') ?? ''
      expect(await html()).toContain('src="data:image/png;base64,AAAA" width="140" height="35"')
      expect(await html()).toContain('@media print')
      expect(await html()).toContain('Ravi $&amp; &lt;Kumar&gt;, Director')
      expect(await html()).not.toContain(gap)

      // The signed document is saved as a PDF file; the demand letter always on one page.
      pdf.downloadHtmlAsPdf.mockClear()
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'PDF' }))
      await waitFor(() => expect(pdf.downloadHtmlAsPdf).toHaveBeenCalledOnce())
      const [sent, , fit] = pdf.downloadHtmlAsPdf.mock.calls[0] as unknown as string[]
      expect(sent).toContain('data:image/png;base64,AAAA')
      expect(fit).toBe(title === 'Demand letter preview' ? 'one-page' : 'auto')

      fireEvent.click(screen.getByLabelText('Add signature to Word and PDF'))
      expect(await html()).not.toContain('data:image/png;base64,AAAA')
      expect(await html()).toContain(gap)
      fireEvent.click(
        within(screen.getByRole('dialog')).getAllByRole('button', { name: 'Close' }).at(-1)!,
      )
    }
  })

  it('offers edit and delete only to an administrator', async () => {
    mockApi(
      routes({
        [`${P}/finance/bookings?limit=8`]: { body: PICK },
        [`${P}/bookings/b1/finance`]: { body: BOOKING },
      }),
    )
    renderAt('/finance/invoices')
    const invoice = await screen.findByLabelText('Invoice INV/2026-27/0001')
    expect(within(invoice).queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
    expect(within(invoice).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Buyer accounts' }))
    await screen.findByText('Invoices for Asha Rao (1)')
    expect(screen.queryByRole('button', { name: /^(Edit|Delete) INV/ })).not.toBeInTheDocument()
  })

  it('lets an administrator correct an invoice, sending only what changed', async () => {
    signInWith([...ALL, 'roles:manage'])
    const { calls } = mockApi(routes())
    renderAt('/finance/invoices')
    const invoice = await screen.findByLabelText('Invoice INV/2026-27/0001')
    fireEvent.click(within(invoice).getByRole('button', { name: 'Edit' }))
    const save = await screen.findByRole('button', { name: 'Save changes' })
    const dialog = screen.getByRole('dialog')
    expect(save).toBeDisabled() // nothing changed yet
    expect(within(dialog).getByText(/₹2,00,000 is already received/)).toBeInTheDocument()

    const amount = within(dialog).getByLabelText(/Amount before tax/)
    fireEvent.change(amount, { target: { value: 'abc' } })
    expect(save).toBeDisabled()
    fireEvent.change(amount, { target: { value: '450000.50' } })
    fireEvent.change(within(dialog).getByLabelText(/Billed to/), { target: { value: 'Asha R ' } })
    fireEvent.click(save)
    expect(await screen.findByText('INV/2026-27/0001 updated')).toBeInTheDocument()
    const sent = calls.find((c) => c.init.method === 'PATCH')!
    expect(sent.url).toMatch(/\/invoices\/inv1$/)
    expect(bodyOf(sent)).toEqual({ billed_to_name: 'Asha R', amount: '450000.50' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('deletes an unpaid invoice with a reason, and never a paid one', async () => {
    signInWith([...ALL, 'roles:manage'])
    let list = LIST
    const { calls } = mockApi(
      routes({
        [`${P}/invoices?status=all&limit=20`]: () => ({ body: list }),
        [`${P}/invoices/inv2?reason=Raised+twice`]: () => {
          list = { ...LIST, items: [LIST.items[0]] }
          return { status: 204 }
        },
      }),
    )
    renderAt('/finance/invoices')
    const first = await screen.findByLabelText('Invoice INV/2026-27/0001')
    fireEvent.click(within(first).getByRole('button', { name: 'Delete' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('cannot be deleted')
    expect(screen.queryByRole('button', { name: 'Delete invoice' })).not.toBeInTheDocument()
    fireEvent.click(
      within(screen.getByRole('dialog')).getAllByRole('button', { name: 'Close' }).at(-1)!,
    )

    fireEvent.click(within(screen.getByLabelText('Invoices')).getByText('Vikram Shah'))
    const second = await screen.findByLabelText('Invoice INV/2026-27/0002')
    fireEvent.click(within(second).getByRole('button', { name: 'Delete' }))
    const confirm = screen.getByRole('button', { name: 'Delete invoice' })
    expect(confirm).toBeDisabled()
    fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: 'Raised twice' } })
    fireEvent.click(confirm)
    expect(await screen.findByText('INV/2026-27/0002 deleted')).toBeInTheDocument()
    expect(await screen.findByLabelText('Invoice INV/2026-27/0001')).toBeInTheDocument()
    expect(screen.queryByText('Vikram Shah')).not.toBeInTheDocument()
    expect(calls.filter((c) => c.init.method === 'DELETE')).toHaveLength(1)
  })

  it('prints the company logo on the invoice, and the default one if it cannot be loaded', async () => {
    Object.assign(URL, {
      createObjectURL: vi.fn(() => 'blob:invoice-logo'),
      revokeObjectURL: vi.fn(),
    })
    signInWith(ALL, 2)
    const { calls } = mockApi(routes({ '/organization/logo?v=2': { body: {} } }))
    renderAt('/finance/invoices')
    const invoice = await screen.findByLabelText('Invoice INV/2026-27/0001')
    const logo = await within(invoice).findByAltText('Demo Constructions')
    expect(logo).toHaveAttribute('src', 'blob:invoice-logo')
    expect(within(invoice).queryByAltText('Bonsai housing')).not.toBeInTheDocument()
    expect(calls.filter((c) => c.url.includes('/organization/logo'))).toHaveLength(1)

    // An image that does not load must not leave a broken picture on the invoice.
    fireEvent.error(logo)
    expect(await within(invoice).findByAltText('Bonsai housing')).toBeInTheDocument()
  })

  it('falls back to the default logo on the invoice when the server has no logo', async () => {
    signInWith(ALL, 2)
    mockApi(
      routes({ '/organization/logo?v=2': { status: 404, body: apiError('not_found', 'No logo') } }),
    )
    renderAt('/finance/invoices')
    const invoice = await screen.findByLabelText('Invoice INV/2026-27/0001')
    expect(await within(invoice).findByAltText('Bonsai housing')).toBeInTheDocument()
    expect(within(invoice).queryByAltText('Demo Constructions')).not.toBeInTheDocument()
  })

  it('lists the buyer accounts, and opens an invoice from one', async () => {
    mockApi(
      routes({
        [`${P}/finance/bookings?limit=8`]: { body: PICK },
        [`${P}/bookings/b1/finance`]: { body: BOOKING },
      }),
    )
    renderAt('/finance/invoices')
    await screen.findByLabelText('Invoice INV/2026-27/0001')
    fireEvent.click(screen.getByRole('button', { name: 'Buyer accounts' }))
    const list = screen.getByLabelText('Buyer accounts')
    expect(
      await within(list).findByRole('button', { name: /Asha Rao.*Booking #7 · Flat 4B/ }),
    ).toHaveAttribute('aria-pressed', 'true')
    expect(await screen.findByText('Invoices for Asha Rao (1)')).toBeInTheDocument()
    expect(screen.queryByLabelText('Invoice INV/2026-27/0001')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Preview PDF of INV/2026-27/0001' }))
    expect(await screen.findByTitle('Invoice preview')).toBeInTheDocument()
    fireEvent.click(
      within(screen.getByRole('dialog')).getAllByRole('button', { name: 'Close' }).at(-1)!,
    )
    fireEvent.click(screen.getByRole('button', { name: 'INV/2026-27/0001' }))
    expect(await screen.findByLabelText('Invoice INV/2026-27/0001')).toBeInTheDocument()
    expect(screen.getByLabelText('Invoices')).toBeInTheDocument()
  })

  it('links each payment to the invoices it paid, even ones the list has not loaded', async () => {
    const payment = {
      id: 'p1',
      receipt_number: 'RC/2026-27/0001',
      payer_name: 'Asha Rao',
      amount: '200000.00',
      allocated_amount: '200000.00',
      unallocated: '0.00',
      mode: 'bank_transfer',
      reference: 'UTR123',
      received_on: '2026-11-05',
      status: 'recorded',
      paid: [
        {
          invoice_id: 'inv9',
          invoice_number: 'INV/2026-27/0009',
          milestone_name: 'Plinth',
          amount: '200000.00',
        },
      ],
    }
    const old = row({ id: 'inv9', invoice_number: 'INV/2026-27/0009', milestone_name: 'Plinth' })
    const payments = [
      payment,
      {
        ...payment,
        id: 'p2',
        receipt_number: 'RC/2026-27/0002',
        unallocated: '50000.00',
        paid: [{ ...payment.paid[0], amount: '150000.00' }],
      },
      { ...payment, id: 'p3', receipt_number: 'RC/2026-27/0003', status: 'bounced', paid: [] },
    ]
    mockApi(
      routes({
        [`${P}/finance/bookings?limit=8`]: { body: PICK },
        [`${P}/bookings/b1/finance`]: { body: { ...BOOKING, invoices: [row(), old], payments } },
        [`${P}/invoices/inv9`]: { body: { ...DETAIL, ...old } },
      }),
    )
    renderAt('/finance/invoices')
    await screen.findByLabelText('Invoice INV/2026-27/0001')
    fireEvent.click(screen.getByRole('button', { name: 'Buyer accounts' }))
    const line = (await screen.findByText('RC/2026-27/0001')).closest('tr')!
    expect(within(line).getByText(/Plinth/)).not.toHaveTextContent('₹') // it paid only this one
    const split = screen.getByText('RC/2026-27/0002').closest('tr')!
    expect(within(split).getByText(/Plinth/)).toHaveTextContent('₹1,50,000')
    expect(within(split).getByText('₹50,000 not used on an invoice yet')).toBeInTheDocument()
    const bounced = screen.getByText('RC/2026-27/0003').closest('tr')!
    expect(within(bounced).queryByRole('button')).not.toBeInTheDocument() // no link, no receipt
    fireEvent.click(within(line).getByRole('button', { name: 'INV/2026-27/0009' }))
    expect(await screen.findByLabelText('Invoice INV/2026-27/0009')).toBeInTheDocument()
    expect(screen.queryByLabelText('Invoice INV/2026-27/0001')).not.toBeInTheDocument()
  })

  it('downloads the receipt of a payment, and says why when it cannot', async () => {
    const createObjectURL = vi.fn(() => 'blob:receipt')
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }))
    const names: string[] = []
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      names.push(this.download)
    })
    let fail = false
    const { calls } = mockApi(
      routes({
        [`${P}/payments/p1/receipt`]: () =>
          fail
            ? { status: 409, body: apiError('conflict', 'A bounced payment has no receipt.') }
            : { body: 'pdf' },
      }),
    )
    renderAt('/finance/invoices')
    const invoice = await screen.findByLabelText('Invoice INV/2026-27/0001')
    const button = within(invoice).getByRole('button', {
      name: 'Download receipt RC/2026-27/0001',
    })
    fireEvent.click(button)
    await waitFor(() => expect(names).toEqual(['Receipt RC-2026-27-0001.pdf']))
    expect(calls.some((c) => c.url.endsWith('/payments/p1/receipt'))).toBe(true)
    fail = true
    await waitFor(() => expect(button).toBeEnabled())
    fireEvent.click(button)
    expect(await screen.findByText('A bounced payment has no receipt.')).toBeInTheDocument()
    expect(names).toHaveLength(1)
    click.mockRestore()
  })

  it('opens on the buyer when the search finds no invoice but finds a buyer', async () => {
    mockApi(
      routes({
        [`${P}/invoices?status=all&q=Asha&limit=20`]: { body: { items: [], next_cursor: null } },
        [`${P}/invoices/stats?status=all&q=Asha`]: { body: STATS },
        [`${P}/payments?unallocated=true&status=recorded&limit=20`]: { body: NONE_UNAPPLIED },
        [`${P}/finance/bookings?q=Asha&limit=8`]: { body: PICK },
        [`${P}/bookings/b1/finance`]: { body: BOOKING },
      }),
    )
    renderAt('/finance/invoices?q=Asha')
    expect(await screen.findByText('Invoices for Asha Rao (1)')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Invoices' }))
    expect(screen.getByText('No invoices match')).toBeInTheDocument()
  })

  it('asks the server to filter, rather than filtering what it has', async () => {
    const { calls } = mockApi(
      routes({
        [`${P}/invoices?status=overdue&limit=20`]: {
          body: { items: [LIST.items[1]], next_cursor: null },
        },
        [`${P}/invoices/stats?status=overdue`]: { body: STATS },
        [`${P}/payments?unallocated=true&status=recorded&limit=20`]: { body: NONE_UNAPPLIED },
      }),
    )
    renderAt('/finance/invoices')
    await screen.findByText('Vikram Shah')
    fireEvent.click(screen.getByRole('button', { name: 'Overdue' }))
    await waitFor(() =>
      expect(
        within(screen.getByLabelText('Invoices')).queryByText('Asha Rao'),
      ).not.toBeInTheDocument(),
    )
    expect(calls.some((c) => c.url.endsWith('/invoices?status=overdue&limit=20'))).toBe(true)
  })

  it('shows the server message when the list cannot be loaded', async () => {
    mockApi(
      routes({
        [`${P}/invoices?status=all&limit=20`]: {
          status: 500,
          body: apiError('server_error', 'The database is down.'),
        },
      }),
    )
    renderAt('/finance/invoices')
    expect(await screen.findByText('The database is down.')).toBeInTheDocument()
  })

  it('sends you to setup when the organization has no project', async () => {
    mockApi(routes({ [PROJECTS]: { body: { items: [], total: 0, limit: 100, offset: 0 } } }))
    renderAt('/finance/invoices')
    // With no project at all the app goes to setup rather than showing an empty page.
    await waitFor(() => expect(window.location.pathname).toBe('/setup'))
    expect(await screen.findByRole('heading', { name: /set up your project/i })).toBeInTheDocument()
  })

  it('hides what the role cannot do', async () => {
    signInWith(['finance:view'])
    mockApi(routes())
    renderAt('/finance/invoices')
    await screen.findByLabelText('Invoice INV/2026-27/0001')
    expect(screen.queryByRole('button', { name: /Raise invoice/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Record payment/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Send reminder/ })).not.toBeInTheDocument()
  })

  it('records a payment against the invoice with an idempotency key and the amount as typed', async () => {
    const { calls } = mockApi(
      routes({
        [`${P}/bookings/b1/finance`]: { body: BOOKING },
        [`${P}/payments`]: {
          status: 201,
          body: {
            id: 'p9',
            receipt_number: 'RC/2026-27/0002',
            amount: '100000.50',
            allocated_amount: '100000.50',
            unallocated: '0.00',
          },
        },
      }),
    )
    renderAt('/finance/invoices')
    await screen.findByLabelText('Invoice INV/2026-27/0001')
    const [recordOnInvoice] = screen.getAllByRole('button', { name: /Record payment/ }).slice(-1)
    fireEvent.click(recordOnInvoice)
    const drawer = await screen.findByRole('dialog', { name: 'Record payment' })
    const pays = (await within(drawer).findByLabelText('Invoice')) as HTMLSelectElement
    await waitFor(() => expect(pays.value).toBe('inv1'))
    fireEvent.change(within(drawer).getByPlaceholderText('300000'), {
      target: { value: '100000.50' },
    })
    fireEvent.change(within(drawer).getByPlaceholderText(/UTR/), { target: { value: 'UTR999' } })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Record payment' }))
    await waitFor(() => expect(posts(calls, `${P}/payments`)).toHaveLength(1))
    const [call] = posts(calls, `${P}/payments`)
    expect(bodyOf(call)).toMatchObject({
      booking_id: 'b1',
      amount: '100000.50',
      mode: 'bank_transfer',
      reference: 'UTR999',
      allocations: [{ invoice_id: 'inv1', amount: '100000.50' }],
      auto_allocate: false,
    })
    expect(headerOf(call, 'Idempotency-Key')).toMatch(/^[A-Za-z0-9_-]{8,100}$/)
    expect(await screen.findByText(/receipt RC\/2026-27\/0002/)).toBeInTheDocument()
  })

  it('fills the balance of the chosen invoice, or of every unpaid one, not of the booking', async () => {
    const invoices = [
      row(), // ₹3,00,000 left
      row({
        id: 'inv3',
        invoice_number: 'INV/2026-27/0003',
        received_amount: '0.00',
        balance: '120000.50',
        status: 'open',
      }),
      row({ id: 'inv4', invoice_number: 'INV/2026-27/0004', balance: '0.00', status: 'paid' }),
    ]
    mockApi(routes({ [`${P}/bookings/b1/finance`]: { body: { ...BOOKING, invoices } } }))
    renderAt('/finance/invoices')
    const invoice = await screen.findByLabelText('Invoice INV/2026-27/0001')
    fireEvent.click(within(invoice).getByRole('button', { name: 'Record payment' }))
    const drawer = await screen.findByRole('dialog', { name: 'Record payment' })
    const pays = await within(drawer).findByLabelText('Invoice')
    const fill = await within(drawer).findByRole('button', { name: 'Fill balance' })
    fireEvent.click(fill)
    expect(within(drawer).getByDisplayValue('300000')).toBeInTheDocument()
    expect(within(drawer).queryByText(/More than the balance due/)).not.toBeInTheDocument()
    fireEvent.change(pays, { target: { value: '' } }) // the oldest due first
    fireEvent.click(fill)
    expect(within(drawer).getByDisplayValue('420000.5')).toBeInTheDocument()
  })

  it('fills the rest of the agreement when nothing is invoiced and unpaid', async () => {
    mockApi(
      routes({
        [`${P}/finance/bookings?limit=8`]: { body: PICK },
        [`${P}/bookings/b1/finance`]: { body: { ...BOOKING, invoices: [] } },
      }),
    )
    renderAt('/finance/invoices')
    await screen.findByLabelText('Invoice INV/2026-27/0001')
    fireEvent.click(screen.getByRole('button', { name: 'Buyer accounts' }))
    await screen.findByText('Transactions for Asha Rao (0)')
    const buttons = screen.getAllByRole('button', { name: 'Record payment' })
    fireEvent.click(buttons[buttons.length - 1]!)
    const drawer = await screen.findByRole('dialog', { name: 'Record payment' })
    fireEvent.click(await within(drawer).findByRole('button', { name: 'Fill balance' }))
    expect(within(drawer).getByDisplayValue('4800000')).toBeInTheDocument() // 50 L less 2 L paid
  })

  it('keeps the same key when the same payment is sent again after a failure', async () => {
    let attempt = 0
    const { calls } = mockApi(
      routes({
        [`${P}/bookings/b1/finance`]: { body: BOOKING },
        [`${P}/payments`]: () =>
          ++attempt === 1
            ? { status: 500, body: apiError('server_error', 'Try later.') }
            : {
                status: 201,
                body: {
                  id: 'p9',
                  receipt_number: 'RC/1',
                  amount: '1000.00',
                  allocated_amount: '1000.00',
                  unallocated: '0.00',
                },
              },
      }),
    )
    renderAt('/finance/invoices')
    await screen.findByLabelText('Invoice INV/2026-27/0001')
    fireEvent.click(screen.getAllByRole('button', { name: /Record payment/ }).slice(-1)[0])
    const drawer = await screen.findByRole('dialog', { name: 'Record payment' })
    await within(drawer).findByLabelText('Invoice')
    fireEvent.change(within(drawer).getByPlaceholderText('300000'), { target: { value: '1000' } })
    fireEvent.change(within(drawer).getByPlaceholderText(/UTR/), { target: { value: 'UTR1' } })
    const submit = () =>
      fireEvent.click(within(drawer).getByRole('button', { name: 'Record payment' }))
    submit()
    expect(await within(drawer).findByText('Try later.')).toBeInTheDocument()
    submit()
    await waitFor(() => expect(posts(calls, `${P}/payments`)).toHaveLength(2))
    const [first, second] = posts(calls, `${P}/payments`)
    expect(headerOf(second, 'Idempotency-Key')).toBe(headerOf(first, 'Idempotency-Key'))
  })

  it('will not submit more than the balance, or a payment with no reference', async () => {
    mockApi(routes({ [`${P}/bookings/b1/finance`]: { body: BOOKING } }))
    renderAt('/finance/invoices')
    await screen.findByLabelText('Invoice INV/2026-27/0001')
    fireEvent.click(screen.getAllByRole('button', { name: /Record payment/ }).slice(-1)[0])
    const drawer = await screen.findByRole('dialog', { name: 'Record payment' })
    await within(drawer).findByLabelText('Invoice')
    fireEvent.change(within(drawer).getByPlaceholderText('300000'), { target: { value: '400000' } })
    fireEvent.change(within(drawer).getByPlaceholderText(/UTR/), { target: { value: 'UTR1' } })
    expect(
      within(drawer).getByText('More than the balance due on this invoice'),
    ).toBeInTheDocument()
    expect(within(drawer).getByRole('button', { name: 'Record payment' })).toBeDisabled()
  })

  it('raises an invoice for a milestone found through the buyer search', async () => {
    const raised = { ...DETAIL, id: 'inv3', invoice_number: 'INV/2026-27/0003' }
    let created = false
    const { calls } = mockApi(
      routes({
        [`${P}/finance/bookings?q=Asha&limit=8`]: { body: PICK },
        [`${P}/bookings/b1/finance`]: { body: BOOKING },
        // The list shows the new invoice once the server has it.
        [`${P}/invoices?status=all&limit=20`]: () => ({
          body: { items: created ? [raised, ...LIST.items] : LIST.items, next_cursor: null },
        }),
        [`${P}/invoices`]: () => {
          created = true
          return { status: 201, body: raised }
        },
        [`${P}/invoices/inv3`]: {
          body: { ...DETAIL, id: 'inv3', invoice_number: 'INV/2026-27/0003' },
        },
      }),
    )
    renderAt('/finance/invoices')
    await screen.findByLabelText('Invoice INV/2026-27/0001')
    fireEvent.click(screen.getByRole('button', { name: /Raise invoice/ }))
    const drawer = await screen.findByRole('dialog', { name: 'Raise invoice' })
    fireEvent.change(within(drawer).getByLabelText('Search buyer'), { target: { value: 'Asha' } })
    fireEvent.click(await within(drawer).findByText('Flat 4B · #7'))
    const milestone = (await within(drawer).findByLabelText('Milestone')) as HTMLSelectElement
    expect(within(milestone).queryByText(/Plinth/)).not.toBeInTheDocument() // already invoiced
    expect(milestone.value).toBe('m1')
    fireEvent.click(within(drawer).getByRole('button', { name: 'Raise invoice' }))
    await waitFor(() => expect(posts(calls, `${P}/invoices`)).toHaveLength(1))
    const [call] = posts(calls, `${P}/invoices`)
    expect(bodyOf(call)).toMatchObject({ booking_id: 'b1', milestone_id: 'm1' })
    expect(bodyOf(call)).not.toHaveProperty('amount') // the server builds the invoice
    expect(headerOf(call, 'Idempotency-Key')).toBeTruthy()
    expect(await screen.findByLabelText('Invoice INV/2026-27/0003')).toBeInTheDocument()
  })

  it('applies the money a buyer already paid only when asked to', async () => {
    let paid = false
    const due = {
      ...DETAIL,
      received_amount: '0.00',
      balance: '500000.00',
      percent_paid: '0.00',
      status: 'open',
      timeline: [],
      advance_available: '700000.00',
    }
    const { calls } = mockApi(
      routes({
        [`${P}/invoices/inv1`]: () => ({
          body: paid ? { ...DETAIL, advance_available: '200000.00', balance: '0.00' } : due,
        }),
        [`${P}/invoices/inv1/apply-advance`]: () => {
          paid = true
          return { body: { ...due, received_amount: '500000.00', balance: '0.00', status: 'paid' } }
        },
      }),
    )
    renderAt('/finance/invoices')
    const invoice = await screen.findByLabelText('Invoice INV/2026-27/0001')
    expect(within(invoice).getByText('₹7,00,000')).toBeInTheDocument()
    expect(posts(calls, '/apply-advance')).toHaveLength(0)
    fireEvent.click(
      within(invoice).getByRole('button', { name: 'Apply ₹5,00,000 to this invoice' }),
    )
    expect(
      await screen.findByText('₹5,00,000 of the advance applied to INV/2026-27/0001'),
    ).toBeInTheDocument()
    expect(posts(calls, '/apply-advance')).toHaveLength(1)
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /to this invoice/ })).not.toBeInTheDocument(),
    )
  })

  it('says nothing of an advance when there is none, or the server does not send it', async () => {
    mockApi(routes())
    renderAt('/finance/invoices')
    await screen.findByLabelText('Invoice INV/2026-27/0001')
    expect(screen.queryByText(/not used on any/)).not.toBeInTheDocument()
  })

  it('voids an invoice with nothing received, after a reason', async () => {
    const { calls } = mockApi(
      routes({
        [`${P}/invoices/actions`]: {
          body: { action: 'void', changed: 1, skipped: 0, skipped_items: [] },
        },
      }),
    )
    renderAt('/finance/invoices')
    await screen.findByText('Vikram Shah')
    fireEvent.click(within(screen.getByLabelText('Invoices')).getByText('Vikram Shah'))
    await screen.findByLabelText('Invoice INV/2026-27/0002')
    fireEvent.click(screen.getByRole('button', { name: /Void/ }))
    const dialog = await screen.findByRole('dialog', { name: /Void INV/ })
    const confirm = within(dialog).getByRole('button', { name: 'Void invoice' })
    expect(confirm).toBeDisabled()
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Raised in error' } })
    fireEvent.click(confirm)
    await waitFor(() => expect(posts(calls, `${P}/invoices/actions`)).toHaveLength(1))
    expect(bodyOf(posts(calls, `${P}/invoices/actions`)[0])).toMatchObject({
      action: 'void',
      invoice_ids: ['inv2'],
      reason: 'Raised in error',
    })
  })
})

const FLOW = {
  date_from: '2026-04-01',
  date_to: '2026-11-22',
  granularity: 'month',
  equity: '50000000.00',
  loans: '20000000.00',
  invested: '70000000.00',
  inflow: '30000000.00',
  outflow: '45000000.00',
  cash_in_hand: '55000000.00',
  series: [
    {
      period: '2026-10',
      invested: '0.00',
      inflow: '10000000.00',
      outflow: '15000000.00',
      net: '-5000000.00',
      cash_in_hand: '50000000.00',
    },
  ],
  outflow_by_head: [{ head: 'Construction', amount: '40000000.00' }],
  expected_inflow: [{ period: '2026-12', amount: '8000000.00' }],
}
const PNL = {
  date_from: '2026-04-01',
  date_to: '2026-11-22',
  revenue: '30000000.00',
  other_income: '0.00',
  interest: '0.00',
  forfeited: '0.00',
  costs: [],
  total_costs: '25000000.00',
  profit: '5000000.00',
  waterfall: [
    { label: 'Revenue', amount: '30000000.00', kind: 'revenue' },
    { label: 'Construction', amount: '25000000.00', kind: 'cost' },
    { label: 'Net profit', amount: '5000000.00', kind: 'profit' },
  ],
  completion_percent: '40.00',
}

describe('Finance: cash flow and profit and loss', () => {
  const flow = (over: Routes = {}) =>
    routes({
      [`${P}/cash-flow?granularity=month`]: { body: FLOW },
      [`${P}/profit-loss`]: { body: PNL },
      ...over,
    })

  it('shows the figures behind a bar when the pointer is over either chart', async () => {
    mockApi(flow())
    renderAt('/finance/cash-flow')
    await screen.findByText('₹5.50 Cr')

    const month = screen.getByRole('img', { name: 'Monthly cash flow' }).querySelector('g')!
    fireEvent.mouseMove(month, { clientX: 100, clientY: 60 })
    let tip = screen.getByRole('status')
    expect(tip).toHaveTextContent('Oct')
    expect(tip).toHaveTextContent('Money in₹1.00 Cr')
    expect(tip).toHaveTextContent('Money out₹1.50 Cr')
    expect(tip).toHaveTextContent('Net−₹0.50 Cr')
    fireEvent.mouseLeave(month.closest('svg')!.parentElement!)
    expect(screen.queryByRole('status')).toBeNull()

    const steps = screen
      .getByRole('img', { name: 'Profit and loss waterfall' })
      .querySelectorAll('g')
    fireEvent.mouseMove(steps[1], { clientX: 200, clientY: 60 })
    tip = screen.getByRole('status')
    expect(tip).toHaveTextContent('Construction')
    expect(tip).toHaveTextContent('Money out−₹2.50 Cr')
  })

  it('shows the server figures, the three tabs, no vendor invoice and no GST filing', async () => {
    mockApi(flow())
    renderAt('/finance/cash-flow')
    expect(await screen.findByText('₹5.50 Cr')).toBeInTheDocument() // cash in hand
    expect(screen.getByText(/from open invoices/)).toBeInTheDocument()
    expect(screen.getByText(/40% complete/)).toBeInTheDocument()
    expect(screen.getByText(/No GST filing here/)).toBeInTheDocument()
    expect(screen.queryByText(/vendor/i)).toBeNull()
    const tabs = screen.getByRole('navigation', { name: 'Finance sections' })
    expect(
      within(tabs)
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual([
      'Invoices & payments',
      'Cash flow & P&L',
      'Cash reconciliation',
      'Reconciliation',
      'Automation',
    ])
  })

  it('shows where the money came from, as parts of the inflow', async () => {
    mockApi(
      flow({
        [`${P}/cash-flow?granularity=month`]: {
          body: {
            ...FLOW,
            inflow_by_source: [
              { head: 'Foundation', amount: '20000000.00' },
              { head: 'Not yet applied to an invoice', amount: '10000000.00' },
            ],
          },
        },
      }),
    )
    renderAt('/finance/cash-flow')
    const sources = await screen.findByLabelText('Inflow by source')
    const foundation = within(sources).getByText('Foundation').closest('li')!
    expect(within(foundation).getByText('67%')).toBeInTheDocument() // of the ₹3 Cr in
    expect(within(foundation).getByText('₹2.00 Cr')).toBeInTheDocument()
    const unapplied = within(sources).getByText('Not yet applied to an invoice').closest('li')!
    expect(within(unapplied).getByText('33%')).toBeInTheDocument()
    expect(screen.getByText('Total in')).toBeInTheDocument()
  })

  it('says no money has been received when the server has none, or does not send sources', async () => {
    mockApi(flow()) // FLOW has no inflow_by_source, as an older server answers
    renderAt('/finance/cash-flow')
    const sources = await screen.findByLabelText('Inflow by source')
    expect(within(sources).getByText('No money received yet.')).toBeInTheDocument()
  })

  it('adds an expense with a key and the amount as typed', async () => {
    const { calls } = mockApi(
      flow({
        [`${P}/expense-heads`]: {
          body: [
            {
              id: 'h1',
              name: 'Construction',
              kind: 'operating',
              is_system: false,
              is_active: true,
            },
            {
              id: 'h2',
              name: 'Customer refunds',
              kind: 'refund',
              is_system: true,
              is_active: true,
            },
          ],
        },
        [`${P}/expenses`]: { status: 201, body: { id: 'x1' } },
      }),
    )
    renderAt('/finance/cash-flow')
    await screen.findByText('₹5.50 Cr')
    fireEvent.click(screen.getByRole('button', { name: /Add expense/ }))
    const drawer = await screen.findByRole('dialog', { name: 'Add expense' })
    const head = (await within(drawer).findByLabelText('Head')) as HTMLSelectElement
    await waitFor(() => expect(within(head).getAllByRole('option')).toHaveLength(1)) // no system heads
    fireEvent.change(within(drawer).getAllByRole('textbox')[0], { target: { value: 'ABC Steel' } })
    fireEvent.change(within(drawer).getAllByRole('textbox')[1], { target: { value: '12500.75' } })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Add expense' }))
    await waitFor(() => expect(posts(calls, `${P}/expenses`)).toHaveLength(1))
    const [call] = posts(calls, `${P}/expenses`)
    expect(bodyOf(call)).toMatchObject({ head_id: 'h1', amount: '12500.75', payee: 'ABC Steel' })
    expect(headerOf(call, 'Idempotency-Key')).toBeTruthy()
  })

  it('does not offer to record money without the permission', async () => {
    signInWith(['finance:view'])
    mockApi(flow())
    renderAt('/finance/cash-flow')
    await screen.findByText('₹5.50 Cr')
    expect(screen.queryByRole('button', { name: /Add expense/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Add investment/ })).not.toBeInTheDocument()
  })
})

const ACCOUNT = {
  id: 'a1',
  name: 'Escrow',
  bank_name: 'HDFC',
  account_last4: '4471',
  account_type: 'escrow',
  opening_balance: '0.00',
  opening_date: '2026-04-01',
  is_active: true,
}
const RECON = (over: Record<string, unknown> = {}) => ({
  account: ACCOUNT,
  summary: {
    month: `${MONTH}-01`,
    status: 'open',
    total_lines: 3,
    matched_lines: 1,
    to_review_lines: 2,
    book_balance: '1000000.00',
    bank_balance: '1050000.00',
    uncleared_deposits: '0.00',
    unpresented_payments: '0.00',
    difference: '50000.00',
    explained: false,
    can_close: false,
    ...over,
  },
  lines: [
    {
      id: 'l1',
      txn_date: `${MONTH}-03`,
      description: 'NEFT Asha Rao',
      reference: 'UTR123',
      debit: '0.00',
      credit: '200000.00',
      balance: null,
      state: 'to_review',
      match_id: null,
      matched_label: null,
      suggestion: {
        match_id: 'mt1',
        kind: 'payment',
        entry_id: 'p1',
        label: 'RC/2026-27/0001 · Asha Rao',
        confidence: 90,
      },
    },
    {
      id: 'l2',
      txn_date: `${MONTH}-04`,
      description: 'Bank charges',
      reference: null,
      debit: '250.00',
      credit: '0.00',
      balance: null,
      state: 'to_review',
      match_id: null,
      matched_label: null,
      suggestion: null,
    },
  ],
  uncleared_deposits: [],
  unpresented_payments: [],
})

describe('Finance: reconciliation', () => {
  const recon = (over: Routes = {}) =>
    routes({
      [`${P}/bank-accounts`]: { body: [ACCOUNT] },
      [`${P}/bank-accounts/a1/reconciliation?month=${MONTH}-01&tab=to_review`]: { body: RECON() },
      ...over,
    })

  it('asks for a bank account first when there is none', async () => {
    mockApi(routes())
    renderAt('/finance/reconciliation')
    expect(await screen.findByText('No bank account yet')).toBeInTheDocument()
  })

  it('shows the lines and the difference, and cannot close until it is explained', async () => {
    mockApi(recon())
    renderAt('/finance/reconciliation')
    expect(await screen.findByText('NEFT Asha Rao')).toBeInTheDocument()
    expect(screen.getByText('RC/2026-27/0001 · Asha Rao')).toBeInTheDocument()
    expect(screen.getByText(/Unexplained ₹50,000/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Close / })).toBeDisabled()
  })

  it('confirms a suggested match and records a bank charge through the server', async () => {
    const { calls } = mockApi(
      recon({
        [`${P}/reconciliation/actions`]: {
          body: { action: 'confirm', confirmed: 1, suggested: 0, rejected: 0, detail: null },
        },
      }),
    )
    renderAt('/finance/reconciliation')
    await screen.findByText('NEFT Asha Rao')
    fireEvent.click(screen.getByRole('button', { name: 'Match' }))
    await waitFor(() => expect(posts(calls, `${P}/reconciliation/actions`)).toHaveLength(1))
    expect(bodyOf(posts(calls, `${P}/reconciliation/actions`)[0])).toEqual({
      action: 'confirm',
      match_id: 'mt1',
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Record as bank charges' }))
    await waitFor(() => expect(posts(calls, `${P}/reconciliation/actions`)).toHaveLength(2))
    expect(bodyOf(posts(calls, `${P}/reconciliation/actions`)[1])).toEqual({
      action: 'record_charges',
      line_id: 'l2',
    })
  })

  it('closes the month when the server says it can be closed', async () => {
    const { calls } = mockApi(
      recon({
        [`${P}/bank-accounts/a1/reconciliation?month=${MONTH}-01&tab=to_review`]: {
          body: {
            ...RECON({ explained: true, can_close: true, difference: '0.00', to_review_lines: 0 }),
            lines: [],
          },
        },
        [`${P}/reconciliation/periods/actions`]: { body: { status: 'closed' } },
      }),
    )
    renderAt('/finance/reconciliation')
    const close = await screen.findByRole('button', { name: /^Close / })
    await waitFor(() => expect(close).toBeEnabled())
    fireEvent.click(close)
    await waitFor(() => expect(posts(calls, `${P}/reconciliation/periods/actions`)).toHaveLength(1))
    expect(bodyOf(posts(calls, `${P}/reconciliation/periods/actions`)[0])).toMatchObject({
      action: 'close',
      bank_account_id: 'a1',
      month: `${MONTH}-01`,
    })
  })

  it('checks a statement first and only adds it when it is clean', async () => {
    const { calls } = mockApi(
      recon({
        [`${P}/bank-statements?bank_account_id=a1&dry_run=true`]: {
          body: {
            dry_run: true,
            ok: true,
            total_rows: 3,
            new_lines: 2,
            duplicate_lines: 1,
            errors: [],
          },
        },
        [`${P}/bank-statements?bank_account_id=a1&dry_run=false`]: {
          body: {
            dry_run: false,
            ok: true,
            total_rows: 3,
            new_lines: 2,
            duplicate_lines: 1,
            errors: [],
          },
        },
      }),
    )
    renderAt('/finance/reconciliation')
    await screen.findByText('NEFT Asha Rao')
    fireEvent.click(screen.getByRole('button', { name: /Upload statement/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Upload bank statement' })
    const csv = new File(['date,description,credit\n'], 'nov.csv', { type: 'text/csv' })
    fireEvent.change(within(dialog).getByTestId('file-input'), { target: { files: [csv] } })
    expect(
      await within(dialog).findByText(/3 rows read: 2 new, 1 already on file/),
    ).toBeInTheDocument()
    const [dry] = posts(calls, `${P}/bank-statements?bank_account_id=a1&dry_run=true`)
    expect(headerOf(dry, 'Content-Type')).toBe('text/csv')
    expect(dry.init.body).toBe(csv)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add 2 lines' }))
    await waitFor(() =>
      expect(posts(calls, `${P}/bank-statements?bank_account_id=a1&dry_run=false`)).toHaveLength(1),
    )
  })

  it('lists the problems in a statement and does not offer to add it', async () => {
    mockApi(
      recon({
        [`${P}/bank-statements?bank_account_id=a1&dry_run=true`]: {
          body: {
            dry_run: true,
            ok: false,
            total_rows: 2,
            new_lines: 0,
            duplicate_lines: 0,
            errors: [{ row: 2, message: 'The date is not valid' }],
          },
        },
      }),
    )
    renderAt('/finance/reconciliation')
    await screen.findByText('NEFT Asha Rao')
    fireEvent.click(screen.getByRole('button', { name: /Upload statement/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Upload bank statement' })
    const csv = new File(['x'], 'bad.csv', { type: 'text/csv' })
    fireEvent.change(within(dialog).getByTestId('file-input'), { target: { files: [csv] } })
    expect(await within(dialog).findByText('Row 2: The date is not valid')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Add lines' })).toBeDisabled()
  })
})

describe('Finance: collections automation', () => {
  const automation = (): Routes =>
    routes({
      [`${P}/demand-letters`]: { body: [] },
      [`${P}/payment-reminders/rules`]: { body: [] },
      [`${P}/inflow-projections`]: {
        body: {
          total_open_receivables: '0',
          total_pending_demands: '0',
          total_upcoming_milestones: '0',
          buckets: [],
        },
      },
    })

  it('lets someone who records payments add and run reminder rules', async () => {
    mockApi(automation())
    renderAt('/finance/automation')
    expect(await screen.findByRole('button', { name: /Add rule/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Run reminder check/ })).toBeInTheDocument()
  })

  it('shows a viewer the rules without the buttons to change them', async () => {
    signInWith(['finance:view'])
    mockApi(automation())
    renderAt('/finance/automation')
    expect(await screen.findByText('Multi-Stage Payment Reminder Rules')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Add rule/ })).not.toBeInTheDocument()
  })
})
