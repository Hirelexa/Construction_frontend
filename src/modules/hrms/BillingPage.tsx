import { useState } from 'react'
import { Receipt } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  Checkbox,
  DataTable,
  EmptyState,
  FormField,
  Input,
  Modal,
  PageHeader,
  Tabs,
  Text,
  useToast,
  type BadgeTone,
  type Column,
} from '@shared/components'
import type { ProjectDetail } from '@shared/projects/projectsApi'
import { fmtDayYear, inr } from '@shared/utils/format'
import {
  addPayment,
  approveWageRegister,
  createWageRegister,
  getLabourCost,
  getReconciliation,
  getWageRegister,
  invoiceAction,
  listInvoices,
  listPayments,
  listWageRegisters,
  rejectInvoice,
  submitInvoice,
  updateWageLine,
  type Invoice,
  type InvoiceStatus,
  type Payment,
  type PaymentMode,
  type WageLine,
  type WageRegister,
} from './billingApi'
import { listContractors } from './hrmsApi'
import { useRevision } from './helpers'
import OptionField from './OptionField'
import { Problem } from './ui'
import { listMusters, listWorkOrders } from './workforceApi'

type Tab = 'invoices' | 'registers' | 'payments' | 'reconciliation' | 'cost'

const todayIso = () => new Date().toISOString().slice(0, 10)
const money = (value: string | number | null | undefined) => inr(Number(value ?? 0))

const INVOICE_TONE: Record<InvoiceStatus, BadgeTone> = {
  submitted: 'warning',
  manpower_verified: 'info',
  records_verified: 'info',
  approved: 'success',
  rejected: 'danger',
  paid: 'success',
}
const INVOICE_LABEL: Record<InvoiceStatus, string> = {
  submitted: 'Submitted',
  manpower_verified: 'Manpower verified',
  records_verified: 'Records verified',
  approved: 'Approved',
  rejected: 'Rejected',
  paid: 'Paid',
}
const MODES: { value: PaymentMode; label: string }[] = [
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
]

/**
 * Contractor billing: invoices (built from locked muster rolls, checked in turn by the site and by
 * HR, then approved and paid), wage registers, payments, reconciliation and labour cost. Buttons
 * follow the person's HRMS permissions; the server checks every request again.
 */
export default function BillingPage({ projects }: { projects: readonly ProjectDetail[] }) {
  const canSubmit = useCan('hrms:invoice_submit')
  const canManpower = useCan('hrms:invoice_verify_manpower')
  const canRecords = useCan('hrms:invoice_verify_records')
  const canPay = useCan('hrms:payment_coordinate')
  const canTrackPay = useCan('hrms:payment_track')
  const canWage = useCan('hrms:wage_manage')
  const canSeeWage = useCan('hrms:wage_view')
  const canSeeRates = useCan('hrms:wage_rate_view')
  const canInvoices = canSubmit || canManpower || canRecords || canPay || canTrackPay || canWage
  const canPayments = canPay || canTrackPay
  const canCost = canSeeWage || canSeeRates || canWage

  const toast = useToast()
  const [rev, bump] = useRevision()
  const firstTab: Tab = canInvoices ? 'invoices' : canCost ? 'cost' : 'invoices'
  const [tab, setTab] = useState<Tab>(firstTab)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const invoices = useAsync(`hrms:bill:invoices:${rev}`, () => listInvoices(), {
    enabled: canInvoices,
  })
  const registers = useAsync(`hrms:bill:registers:${rev}`, () => listWageRegisters(), {
    enabled: canWage,
  })
  const payments = useAsync(`hrms:bill:payments:${rev}`, () => listPayments(), {
    enabled: canPayments,
  })
  const reconciliation = useAsync(`hrms:bill:recon:${rev}`, () => getReconciliation(), {
    enabled: canWage && tab === 'reconciliation',
  })
  const cost = useAsync(`hrms:bill:cost:${rev}`, () => getLabourCost(), {
    enabled: canCost && tab === 'cost',
  })
  const contractors = useAsync('hrms:bill:contractors', () => listContractors(), {
    enabled: canWage || canSubmit,
  })
  const orders = useAsync('hrms:bill:orders', () => listWorkOrders(), {
    enabled: canSubmit || canInvoices,
  })
  const locked = useAsync(
    `hrms:bill:locked:${rev}`,
    () => listMusters({ muster_status: 'locked' }),
    {
      enabled: canSubmit,
    },
  )

  const invoiceRows = invoices.data?.items ?? []
  const registerRows = registers.data?.items ?? []
  const paymentRows = payments.data?.items ?? []
  const contractorName = new Map((contractors.data?.items ?? []).map((c) => [c.id, c.name]))
  const orderRows = orders.data?.items ?? []
  const orderNo = new Map(orderRows.map((o) => [o.id, o.work_order_no]))
  const invoiceNo = new Map(invoiceRows.map((i) => [i.id, i.invoice_no]))
  const projectName = new Map(projects.map((p) => [p.id, p.name]))

  const run = async (work: () => Promise<unknown>, done: string, close?: () => void) => {
    setBusy(true)
    setProblem(null)
    try {
      await work()
      toast(done)
      close?.()
      bump()
    } catch (err) {
      setProblem(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  // Submit invoice
  const [invOpen, setInvOpen] = useState(false)
  const [iNo, setINo] = useState('')
  const [iOrder, setIOrder] = useState('')
  const [iRolls, setIRolls] = useState<string[]>([])
  const [iTax, setITax] = useState('0')
  const [iRetention, setIRetention] = useState('0')
  const [iDeductions, setIDeductions] = useState('0')
  const [iDeclared, setIDeclared] = useState('')
  const rollsForOrder = (locked.data?.items ?? []).filter((m) => m.work_order_id === iOrder)
  const rollTotal = rollsForOrder
    .filter((m) => iRolls.includes(m.id))
    .reduce((sum, m) => sum + Number(m.total_wage ?? 0), 0)

  // Reject invoice
  const [rejecting, setRejecting] = useState<Invoice | null>(null)
  const [rejectReason, setRejectReason] = useState('')

  // Payment
  const [paying, setPaying] = useState<Invoice | null>(null)
  const [pAmount, setPAmount] = useState('')
  const [pMode, setPMode] = useState<PaymentMode>('bank_transfer')
  const [pRef, setPRef] = useState('')
  const [pDate, setPDate] = useState(todayIso)

  // Wage register
  const [regOpen, setRegOpen] = useState(false)
  const [rContractor, setRContractor] = useState('')
  const [rProject, setRProject] = useState('')
  const [rStart, setRStart] = useState(todayIso)
  const [rEnd, setREnd] = useState(todayIso)
  const [openRegister, setOpenRegister] = useState<string | null>(null)
  const register = useAsync(
    `hrms:bill:register:${openRegister ?? ''}:${rev}`,
    () => getWageRegister(openRegister ?? ''),
    { enabled: !!openRegister && canWage },
  )
  const [editLine, setEditLine] = useState<WageLine | null>(null)
  const [lDeduction, setLDeduction] = useState('')
  const [lReason, setLReason] = useState('')

  const invoiceColumns: Column<Invoice>[] = [
    { id: 'no', header: 'Invoice', width: 120, render: (i) => i.invoice_no },
    {
      id: 'contractor',
      header: 'Contractor',
      render: (i) => contractorName.get(i.contractor_id) ?? '—',
    },
    {
      id: 'order',
      header: 'Work order',
      render: (i) => orderNo.get(i.work_order_id) ?? '—',
    },
    {
      id: 'period',
      header: 'Period',
      render: (i) => `${fmtDayYear(i.period_start)} – ${fmtDayYear(i.period_end)}`,
    },
    { id: 'net', header: 'Net amount', render: (i) => money(i.net_amount) },
    { id: 'paid', header: 'Paid', render: (i) => money(i.paid_amount) },
    { id: 'balance', header: 'Balance', render: (i) => money(i.balance) },
    {
      id: 'status',
      header: 'Status',
      render: (i) => <Badge tone={INVOICE_TONE[i.status]}>{INVOICE_LABEL[i.status]}</Badge>,
    },
    {
      id: 'actions',
      header: '',
      width: 300,
      render: (i) => {
        const open = ['submitted', 'manpower_verified', 'records_verified'].includes(i.status)
        return (
          <div className="flex flex-wrap gap-2">
            {canManpower && i.status === 'submitted' && (
              <Button
                size="sm"
                variant="primary"
                disabled={busy}
                onClick={() =>
                  void run(() => invoiceAction(i.id, 'verify-manpower'), 'Manpower verified')
                }
              >
                Verify manpower
              </Button>
            )}
            {canRecords && i.status === 'manpower_verified' && (
              <Button
                size="sm"
                variant="primary"
                disabled={busy}
                onClick={() =>
                  void run(() => invoiceAction(i.id, 'verify-records'), 'Records verified')
                }
              >
                Verify records
              </Button>
            )}
            {canRecords && i.status === 'records_verified' && (
              <Button
                size="sm"
                variant="primary"
                disabled={busy}
                onClick={() => void run(() => invoiceAction(i.id, 'approve'), 'Invoice approved')}
              >
                Approve
              </Button>
            )}
            {(canManpower || canRecords) && open && (
              <Button
                size="sm"
                disabled={busy}
                onClick={() => {
                  setProblem(null)
                  setRejectReason('')
                  setRejecting(i)
                }}
              >
                Reject
              </Button>
            )}
            {canPay && i.status === 'approved' && Number(i.balance) > 0 && (
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  setProblem(null)
                  setPAmount(i.balance)
                  setPRef('')
                  setPDate(todayIso())
                  setPaying(i)
                }}
              >
                Record payment
              </Button>
            )}
          </div>
        )
      },
    },
  ]

  const registerColumns: Column<WageRegister>[] = [
    {
      id: 'contractor',
      header: 'Contractor',
      render: (r) => contractorName.get(r.contractor_id) ?? '—',
    },
    { id: 'project', header: 'Project', render: (r) => projectName.get(r.project_id) ?? '—' },
    {
      id: 'period',
      header: 'Period',
      render: (r) => `${fmtDayYear(r.period_start)} – ${fmtDayYear(r.period_end)}`,
    },
    { id: 'workers', header: 'Workers', width: 90, render: (r) => r.worker_count },
    { id: 'gross', header: 'Gross', render: (r) => money(r.gross_wages) },
    { id: 'ded', header: 'Deductions', render: (r) => money(r.lawful_deductions) },
    { id: 'net', header: 'Net wages', render: (r) => money(r.net_wages) },
    {
      id: 'status',
      header: 'Status',
      render: (r) => <Badge tone={r.status === 'draft' ? 'warning' : 'success'}>{r.status}</Badge>,
    },
    {
      id: 'actions',
      header: '',
      width: 90,
      render: (r) => (
        <Button size="sm" onClick={() => setOpenRegister(r.id)}>
          Open
        </Button>
      ),
    },
  ]

  const paymentColumns: Column<Payment>[] = [
    { id: 'invoice', header: 'Invoice', render: (p) => invoiceNo.get(p.invoice_id) ?? '—' },
    { id: 'amount', header: 'Amount', render: (p) => money(p.amount) },
    { id: 'mode', header: 'Mode', render: (p) => p.mode.replace('_', ' ') },
    { id: 'reference', header: 'Reference', render: (p) => p.reference ?? '—' },
    { id: 'date', header: 'Paid on', render: (p) => (p.paid_on ? fmtDayYear(p.paid_on) : '—') },
  ]

  const tabs = [
    ...(canInvoices
      ? [{ id: 'invoices', label: 'Invoices', count: invoices.data?.total ?? 0 }]
      : []),
    ...(canWage
      ? [{ id: 'registers', label: 'Wage registers', count: registers.data?.total ?? 0 }]
      : []),
    ...(canPayments
      ? [{ id: 'payments', label: 'Payments', count: payments.data?.total ?? 0 }]
      : []),
    ...(canWage ? [{ id: 'reconciliation', label: 'Reconciliation' }] : []),
    ...(canCost ? [{ id: 'cost', label: 'Labour cost' }] : []),
  ]

  const loadError = invoices.error ?? registers.error ?? payments.error
  const awaiting = invoiceRows.filter((i) =>
    ['submitted', 'manpower_verified', 'records_verified'].includes(i.status),
  ).length
  const outstanding = invoiceRows
    .filter((i) => i.status === 'approved')
    .reduce((sum, i) => sum + Number(i.balance), 0)
  const activeOrders = orderRows.filter((o) => o.status === 'active')

  if (tabs.length === 0) {
    return (
      <EmptyState
        icon={<Receipt size={28} />}
        title="You do not have access to contractor billing"
        description="Ask an administrator to give your role a billing permission in Roles & permissions."
      />
    )
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="HRMS · Contractor billing"
        title="Contractor billing"
        hideTitle
        subtitle="Invoices built from locked muster rolls, checked and approved, then paid and reconciled."
        actions={
          <>
            {canSubmit && (
              <Button
                variant="primary"
                disabled={activeOrders.length === 0}
                onClick={() => {
                  setProblem(null)
                  setINo('')
                  setIOrder(activeOrders[0]?.id ?? '')
                  setIRolls([])
                  setITax('0')
                  setIRetention('0')
                  setIDeductions('0')
                  setIDeclared('')
                  setInvOpen(true)
                }}
              >
                Submit invoice
              </Button>
            )}
            {canWage && (
              <Button
                disabled={(contractors.data?.items ?? []).length === 0 || projects.length === 0}
                onClick={() => {
                  setProblem(null)
                  setRContractor(contractors.data?.items[0]?.id ?? '')
                  setRProject(projects[0]?.id ?? '')
                  setRegOpen(true)
                }}
              >
                New wage register
              </Button>
            )}
          </>
        }
        kpis={[
          { label: 'Invoices', value: String(invoices.data?.total ?? 0), note: 'All statuses' },
          { label: 'In review', value: String(awaiting), note: 'Awaiting checks' },
          { label: 'Approved, unpaid', value: money(outstanding), note: 'Balance to pay' },
        ]}
      />

      <Tabs
        items={tabs}
        active={tabs.some((t) => t.id === tab) ? tab : tabs[0].id}
        onChange={(id) => setTab(id as Tab)}
      />

      {loadError !== undefined && loadError !== null && (
        <Card role="alert" className="border-danger/40 bg-danger-soft/40">
          <Text variant="body" tone="danger">
            {errorMessage(loadError)}
          </Text>
        </Card>
      )}

      {tab === 'invoices' && canInvoices ? (
        invoiceRows.length === 0 ? (
          <EmptyState
            icon={<Receipt size={28} />}
            title="No invoices yet"
            description="A contractor invoices locked muster rolls. Each roll can be billed once."
          />
        ) : (
          <Card padded={false}>
            <DataTable columns={invoiceColumns} rows={invoiceRows} rowKey={(i) => i.id} />
          </Card>
        )
      ) : tab === 'registers' && canWage ? (
        registerRows.length === 0 ? (
          <EmptyState
            icon={<Receipt size={28} />}
            title="No wage registers yet"
            description="A wage register totals a contractor's locked muster rolls for a period."
          />
        ) : (
          <Card padded={false}>
            <DataTable columns={registerColumns} rows={registerRows} rowKey={(r) => r.id} />
          </Card>
        )
      ) : tab === 'payments' && canPayments ? (
        paymentRows.length === 0 ? (
          <EmptyState icon={<Receipt size={28} />} title="No payments recorded yet" />
        ) : (
          <Card padded={false}>
            <DataTable columns={paymentColumns} rows={paymentRows} rowKey={(p) => p.id} />
          </Card>
        )
      ) : tab === 'reconciliation' && canWage ? (
        <div className="space-y-4">
          <Card>
            <Text variant="body">
              Locked muster rolls not yet invoiced:{' '}
              <strong>{reconciliation.data?.uninvoiced_rolls.length ?? 0}</strong>, worth{' '}
              <strong>{money(reconciliation.data?.uninvoiced_total)}</strong>.
            </Text>
          </Card>
          <Card padded={false}>
            <DataTable
              columns={[
                {
                  id: 'date',
                  header: 'Work date',
                  render: (r) => fmtDayYear(r.work_date),
                },
                {
                  id: 'contractor',
                  header: 'Contractor',
                  render: (r) =>
                    r.contractor_id ? (contractorName.get(r.contractor_id) ?? '—') : '—',
                },
                {
                  id: 'order',
                  header: 'Work order',
                  render: (r) => (r.work_order_id ? (orderNo.get(r.work_order_id) ?? '—') : '—'),
                },
                { id: 'wage', header: 'Wage', render: (r) => money(r.total_wage) },
              ]}
              rows={reconciliation.data?.uninvoiced_rolls ?? []}
              rowKey={(r) => r.muster_roll_id}
            />
          </Card>
          <Card padded={false}>
            <DataTable
              columns={[
                { id: 'no', header: 'Mismatched invoice', render: (r) => r.invoice_no },
                {
                  id: 'invoice',
                  header: 'Invoice amount',
                  render: (r) => money(r.invoice_amount),
                },
                {
                  id: 'rolls',
                  header: 'Muster rolls total',
                  render: (r) => money(r.rolls_total),
                },
              ]}
              rows={reconciliation.data?.mismatched_invoices ?? []}
              rowKey={(r) => r.invoice_id}
            />
          </Card>
        </div>
      ) : tab === 'cost' && canCost ? (
        <div className="space-y-4">
          <Card>
            <Text variant="body">
              Regular wages <strong>{money(cost.data?.sum_regular)}</strong> · Overtime{' '}
              <strong>{money(cost.data?.sum_overtime)}</strong> · Total{' '}
              <strong>{money(cost.data?.sum_total)}</strong>
            </Text>
          </Card>
          <Card padded={false}>
            <DataTable
              columns={[
                { id: 'period', header: 'Day', render: (c) => fmtDayYear(c.period) },
                {
                  id: 'project',
                  header: 'Project',
                  render: (c) => projectName.get(c.project_id) ?? '—',
                },
                {
                  id: 'order',
                  header: 'Work order',
                  render: (c) => orderNo.get(c.work_order_id) ?? '—',
                },
                { id: 'regular', header: 'Regular', render: (c) => money(c.regular_wages) },
                { id: 'overtime', header: 'Overtime', render: (c) => money(c.overtime_wages) },
                { id: 'total', header: 'Total', render: (c) => money(c.total) },
              ]}
              rows={cost.data?.items ?? []}
              rowKey={(c) => c.id}
            />
          </Card>
        </div>
      ) : null}

      <Modal
        open={invOpen}
        onClose={() => setInvOpen(false)}
        title="Submit invoice"
        footer={
          <>
            <Button onClick={() => setInvOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !iNo.trim() || !iOrder || iRolls.length === 0}
              onClick={() =>
                void run(
                  () =>
                    submitInvoice({
                      invoice_no: iNo.trim(),
                      work_order_id: iOrder,
                      muster_roll_ids: iRolls,
                      tax: iTax || '0',
                      retention: iRetention || '0',
                      deductions: iDeductions || '0',
                      declared_amount: iDeclared.trim() || null,
                    }),
                  'Invoice submitted',
                  () => setInvOpen(false),
                )
              }
            >
              Submit invoice
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {problem && <Problem>{problem}</Problem>}
          <FormField label="Invoice number" required>
            <Input
              aria-label="Invoice number"
              value={iNo}
              onChange={(e) => setINo(e.target.value)}
            />
          </FormField>
          <FormField label="Work order" required>
            <OptionField
              aria-label="Invoice work order"
              value={iOrder}
              onChange={(e) => {
                setIOrder(e.target.value)
                setIRolls([])
              }}
              options={activeOrders.map((o) => ({ value: o.id, label: o.work_order_no }))}
            />
          </FormField>
          <FormField label="Locked muster rolls to bill" required>
            <div className="flex max-h-48 flex-col gap-2 overflow-y-auto">
              {rollsForOrder.length === 0 && (
                <Text variant="caption" tone="muted">
                  No locked muster rolls for this work order.
                </Text>
              )}
              {rollsForOrder.map((m) => (
                <label key={m.id} className="flex items-center gap-2 text-body">
                  <Checkbox
                    aria-label={`Bill ${m.work_date}`}
                    checked={iRolls.includes(m.id)}
                    onChange={(e) =>
                      setIRolls(
                        e.target.checked ? [...iRolls, m.id] : iRolls.filter((id) => id !== m.id),
                      )
                    }
                  />
                  {fmtDayYear(m.work_date)} · {m.worker_count} workers · {money(m.total_wage)}
                </label>
              ))}
            </div>
          </FormField>
          <div className="grid grid-cols-3 gap-3">
            <FormField label="Tax">
              <Input aria-label="Tax" value={iTax} onChange={(e) => setITax(e.target.value)} />
            </FormField>
            <FormField label="Retention">
              <Input
                aria-label="Retention"
                value={iRetention}
                onChange={(e) => setIRetention(e.target.value)}
              />
            </FormField>
            <FormField label="Deductions">
              <Input
                aria-label="Deductions"
                value={iDeductions}
                onChange={(e) => setIDeductions(e.target.value)}
              />
            </FormField>
          </div>
          <FormField
            label={`Amount on the contractor's invoice (muster rolls total ${money(rollTotal)})`}
          >
            <Input
              aria-label="Declared amount"
              value={iDeclared}
              onChange={(e) => setIDeclared(e.target.value)}
            />
          </FormField>
        </div>
      </Modal>

      <Modal
        open={!!rejecting}
        onClose={() => setRejecting(null)}
        title={`Reject invoice ${rejecting?.invoice_no ?? ''}`}
        footer={
          <>
            <Button onClick={() => setRejecting(null)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || rejectReason.trim().length < 3}
              onClick={() =>
                void run(
                  () => rejectInvoice(rejecting?.id ?? '', rejectReason.trim()),
                  'Invoice rejected. Its muster rolls can be billed again.',
                  () => setRejecting(null),
                )
              }
            >
              Reject invoice
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {problem && <Problem>{problem}</Problem>}
          <FormField label="Reason" required>
            <Input
              aria-label="Rejection reason"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
            />
          </FormField>
        </div>
      </Modal>

      <Modal
        open={!!paying}
        onClose={() => setPaying(null)}
        title={`Record payment for ${paying?.invoice_no ?? ''}`}
        footer={
          <>
            <Button onClick={() => setPaying(null)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !pAmount || Number(pAmount) <= 0}
              onClick={() =>
                void run(
                  () =>
                    addPayment(paying?.id ?? '', {
                      amount: pAmount,
                      mode: pMode,
                      reference: pRef.trim() || null,
                      paid_on: pDate,
                    }),
                  'Payment recorded',
                  () => setPaying(null),
                )
              }
            >
              Record payment
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {problem && <Problem>{problem}</Problem>}
          <FormField label={`Amount (balance ${money(paying?.balance)})`} required>
            <Input
              aria-label="Payment amount"
              value={pAmount}
              onChange={(e) => setPAmount(e.target.value)}
            />
          </FormField>
          <FormField label="Mode" required>
            <OptionField
              aria-label="Payment mode"
              value={pMode}
              onChange={(e) => setPMode(e.target.value as PaymentMode)}
              options={MODES}
            />
          </FormField>
          <FormField label="Reference">
            <Input
              aria-label="Payment reference"
              value={pRef}
              onChange={(e) => setPRef(e.target.value)}
            />
          </FormField>
          <FormField label="Paid on" required>
            <Input
              aria-label="Paid on"
              type="date"
              value={pDate}
              onChange={(e) => setPDate(e.target.value)}
            />
          </FormField>
        </div>
      </Modal>

      <Modal
        open={regOpen}
        onClose={() => setRegOpen(false)}
        title="New wage register"
        footer={
          <>
            <Button onClick={() => setRegOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !rContractor || !rProject}
              onClick={() =>
                void run(
                  () =>
                    createWageRegister({
                      contractor_id: rContractor,
                      project_id: rProject,
                      period_start: rStart,
                      period_end: rEnd,
                    }),
                  'Wage register created',
                  () => setRegOpen(false),
                )
              }
            >
              Create register
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {problem && <Problem>{problem}</Problem>}
          <FormField label="Contractor" required>
            <OptionField
              aria-label="Register contractor"
              value={rContractor}
              onChange={(e) => setRContractor(e.target.value)}
              options={(contractors.data?.items ?? []).map((c) => ({ value: c.id, label: c.name }))}
            />
          </FormField>
          <FormField label="Project" required>
            <OptionField
              aria-label="Register project"
              value={rProject}
              onChange={(e) => setRProject(e.target.value)}
              options={projects.map((p) => ({ value: p.id, label: p.name }))}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="From" required>
              <Input
                aria-label="Period start"
                type="date"
                value={rStart}
                onChange={(e) => setRStart(e.target.value)}
              />
            </FormField>
            <FormField label="To" required>
              <Input
                aria-label="Period end"
                type="date"
                value={rEnd}
                onChange={(e) => setREnd(e.target.value)}
              />
            </FormField>
          </div>
          <Text variant="caption" tone="muted">
            Only locked muster rolls in this period are counted.
          </Text>
        </div>
      </Modal>

      <Modal
        open={!!openRegister}
        onClose={() => setOpenRegister(null)}
        title="Wage register"
        footer={
          <>
            <Button onClick={() => setOpenRegister(null)}>Close</Button>
            {register.data?.status === 'draft' && (
              <Button
                variant="primary"
                disabled={busy}
                onClick={() =>
                  void run(() => approveWageRegister(openRegister ?? ''), 'Wage register approved')
                }
              >
                Approve register
              </Button>
            )}
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {problem && <Problem>{problem}</Problem>}
          <DataTable
            columns={[
              { id: 'worker', header: 'Worker', render: (l: WageLine) => l.worker_name ?? '—' },
              { id: 'days', header: 'Days', render: (l: WageLine) => l.approved_days },
              { id: 'gross', header: 'Gross', render: (l: WageLine) => money(l.gross_wages) },
              { id: 'ot', header: 'Overtime', render: (l: WageLine) => money(l.overtime_amount) },
              {
                id: 'ded',
                header: 'Deductions',
                render: (l: WageLine) => money(l.lawful_deductions),
              },
              { id: 'net', header: 'Net', render: (l: WageLine) => money(l.net_wages) },
              {
                id: 'edit',
                header: '',
                render: (l: WageLine) =>
                  register.data?.status === 'draft' ? (
                    <Button
                      size="sm"
                      onClick={() => {
                        setProblem(null)
                        setLDeduction(l.lawful_deductions)
                        setLReason('')
                        setEditLine(l)
                      }}
                    >
                      Deductions
                    </Button>
                  ) : null,
              },
            ]}
            rows={register.data?.lines ?? []}
            rowKey={(l) => l.id}
          />
        </div>
      </Modal>

      <Modal
        open={!!editLine}
        onClose={() => setEditLine(null)}
        title={`Deductions for ${editLine?.worker_name ?? 'worker'}`}
        footer={
          <>
            <Button onClick={() => setEditLine(null)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || lReason.trim().length < 3}
              onClick={() =>
                void run(
                  () =>
                    updateWageLine(openRegister ?? '', editLine?.id ?? '', {
                      lawful_deductions: lDeduction || '0',
                      reason: lReason.trim(),
                    }),
                  'Deduction saved',
                  () => setEditLine(null),
                )
              }
            >
              Save deduction
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {problem && <Problem>{problem}</Problem>}
          <FormField label="Lawful deductions" required>
            <Input
              aria-label="Lawful deductions"
              value={lDeduction}
              onChange={(e) => setLDeduction(e.target.value)}
            />
          </FormField>
          <FormField label="Reason" required>
            <Input
              aria-label="Deduction reason"
              value={lReason}
              onChange={(e) => setLReason(e.target.value)}
            />
          </FormField>
        </div>
      </Modal>
    </div>
  )
}
