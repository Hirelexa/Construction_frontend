import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  DataTable,
  Drawer,
  FileDrop,
  FormField,
  Input,
  StatTile,
  Textarea,
  type Column,
} from '@shared/components'
import ExportButton from '@shared/export/ExportButton'
import {
  IntentKeys,
  fromPaise,
  moneyInput,
  planning,
  refundLinks,
  refunds,
  toPaise,
  type Refund,
  type RefundLink,
  type RefundAction,
  everyPage,
} from '@shared/api/planning'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import {
  NamedSelect,
  PickerField,
  QueryBoundary,
  bankAccountOptions,
  cancelledBookingOptions,
  displayMoney,
  useDirectory,
  usePlanningCan,
  useRc2Query,
} from '@shared/planning'
import ActionDialog from './ActionDialog'
import SettlementDialog from './SettlementDialog'
import { bankLines, bookingPayments, getSettlement } from './creditApi'

const label = (s: string) => s.replaceAll('_', ' ')
const TONE: Record<Refund['status'], 'info' | 'success' | 'danger' | 'warning'> = {
  requested: 'info',
  approved: 'warning',
  rejected: 'danger',
  settled: 'success',
  reconciled: 'success',
}
const thisMonth = () => new Date().toISOString().slice(0, 7)

/**
 * Refunds are a separate approved outflow tied to a cancellation settlement; they never edit the
 * original receipt. "Record settlement" notes that a payout was made elsewhere. This screen never
 * moves money.
 */
export default function RefundsTab({ projectId }: { projectId: string }) {
  const can = usePlanningCan(projectId)
  const [creating, setCreating] = useState(false)
  const [settling, setSettling] = useState(false)
  const [open, setOpen] = useState<Refund | null>(null)
  const q = useRc2Query(`refunds:${projectId}`, () =>
    everyPage((cursor, limit) => refunds.list(projectId, { cursor, limit })),
  )
  const links = useRc2Query(`refund-links:${projectId}`, () =>
    everyPage((cursor, limit) => refundLinks.list(projectId, { cursor, limit })),
  )
  const linkOf = new Map((links.data?.items ?? []).map((l) => [l.refund_id, l]))
  const columns: Column<Refund>[] = [
    {
      id: 'amount',
      header: 'Refund',
      render: (r) => (
        <button className="text-left text-brand hover:underline" onClick={() => setOpen(r)}>
          {displayMoney(r.amount, r.currency)}
        </button>
      ),
    },
    {
      id: 'customer',
      header: 'Customer',
      render: (r) => linkOf.get(r.id)?.customer_name ?? '—',
    },
    {
      id: 'unit',
      header: 'Unit',
      render: (r) => linkOf.get(r.id)?.unit_number ?? '—',
    },
    {
      id: 'status',
      header: 'Status',
      render: (r) => <Badge tone={TONE[r.status]}>{label(r.status)}</Badge>,
    },
    { id: 'reason', header: 'Reason', render: (r) => r.reason },
    {
      id: 'evidence',
      header: 'Evidence',
      render: (r) => (r.evidence_id ? <Badge tone="success">Attached</Badge> : '—'),
    },
    {
      id: 'approval',
      header: 'Approval',
      render: (r) =>
        r.approval_request_id ? 'In workflow' : r.status === 'requested' ? 'Awaiting' : '—',
    },
  ]
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-[640px] text-desc text-foreground-muted">
          A refund needs a booking cancellation settlement and an approval. This screen records the
          decision and the settlement; it never sends money.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <ExportButton
            filename="refunds"
            rows={q.data?.items}
            columns={[
              { header: 'Customer', value: (r) => linkOf.get(r.id)?.customer_name },
              { header: 'Unit', value: (r) => linkOf.get(r.id)?.unit_number },
              { header: 'Currency', value: (r) => r.currency },
              { header: 'Refund amount', value: (r) => r.amount },
              { header: 'Status', value: (r) => label(r.status) },
              { header: 'Reason', value: (r) => r.reason },
              { header: 'Evidence', value: (r) => (r.evidence_id ? 'Attached' : '') },
              {
                header: 'Approval',
                value: (r) =>
                  r.approval_request_id
                    ? 'In workflow'
                    : r.status === 'requested'
                      ? 'Awaiting'
                      : '',
              },
            ]}
          />
          <Button
            disabled={!can('finance:manage')}
            title={can('finance:manage') ? undefined : 'Your role cannot record settlements'}
            onClick={() => setSettling(true)}
          >
            Record settlement
          </Button>
          <Button
            variant="primary"
            disabled={!can('refunds:create')}
            title={can('refunds:create') ? undefined : 'Your role cannot raise refunds'}
            onClick={() => setCreating(true)}
          >
            <Plus size={14} aria-hidden="true" /> New refund request
          </Button>
        </div>
      </div>
      <QueryBoundary
        query={q}
        what="Refunds"
        operations={['listRefunds']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="No refund requests"
        emptyHint="A refund starts from a cancelled booking's settlement."
      >
        {(d) => (
          <Card padded={false}>
            <DataTable rowKey={(r) => r.id} rows={d.items} columns={columns} />
          </Card>
        )}
      </QueryBoundary>
      {creating && (
        <CreateRefundDialog
          projectId={projectId}
          onClose={() => setCreating(false)}
          onDone={() => {
            setCreating(false)
            q.reload()
          }}
        />
      )}
      {settling && (
        <SettlementDialog
          projectId={projectId}
          onClose={() => setSettling(false)}
          onDone={() => {
            setSettling(false)
            q.reload()
          }}
        />
      )}
      {open && (
        <RefundDrawer
          projectId={projectId}
          refund={open}
          link={linkOf.get(open.id)}
          onClose={() => setOpen(null)}
          onChanged={() => {
            setOpen(null)
            q.reload()
          }}
        />
      )}
    </div>
  )
}

function CreateRefundDialog({
  projectId,
  onClose,
  onDone,
}: {
  projectId: string
  onClose: () => void
  onDone: () => void
}) {
  const [bookingId, setBookingId] = useState('')
  const [paymentId, setPaymentId] = useState('')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const settlement = useAsync(
    `refund-settlement:${projectId}:${bookingId}`,
    () => getSettlement(projectId, bookingId),
    { enabled: Boolean(bookingId) },
  )
  const payments = useAsync(
    `refund-payments:${projectId}:${bookingId}`,
    () => bookingPayments(projectId, bookingId),
    { enabled: Boolean(bookingId) },
  )
  const s = settlement.data
  const eligible = s ? fromPaise(toPaise(s.refund_amount) - toPaise(s.refunded_amount)) : null
  const refundable = (payments.data ?? []).filter((p) => p.status === 'recorded')
  const payment = refundable.find((p) => p.id === paymentId)
  const amt = moneyInput(amount)
  const body = {
    settlement_id: s?.id ?? '',
    payment_id: paymentId,
    currency: 'INR',
    amount: amt ?? '',
    reason: reason.trim(),
  }
  const problems = [
    !bookingId && 'Choose the cancelled booking.',
    bookingId && !settlement.loading && !s && 'This booking has no cancellation settlement yet.',
    s && !paymentId && 'Choose the payment being refunded.',
    (!amt || amt === '0.00') && 'Enter the refund amount.',
    amt &&
      eligible &&
      toPaise(amt) > toPaise(eligible) &&
      `More than the ${displayMoney(eligible)} eligible.`,
    amt &&
      payment &&
      toPaise(amt) > toPaise(payment.amount) &&
      'More than the payment being refunded.',
    reason.trim().length < 3 && 'State the reason.',
  ].filter(Boolean) as string[]
  return (
    <ActionDialog
      title="New refund request"
      subtitle="Goes to approval. No money moves."
      intent="create-refund"
      body={body}
      run={(key) => refunds.create(projectId, key, body)}
      canConfirm={problems.length === 0}
      doneMessage="Refund requested"
      onClose={onClose}
      onDone={onDone}
    >
      <PickerField
        label="Cancelled booking"
        required
        value={bookingId}
        onChange={(id) => {
          setBookingId(id)
          setPaymentId('')
        }}
        load={cancelledBookingOptions(projectId)}
        placeholder="Search by buyer, booking or unit"
      />
      {s && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Cancellation settlement">
          <StatTile label="Received" value={displayMoney(s.received_amount)} />
          <StatTile label="Deductions (forfeited)" value={displayMoney(s.forfeited_amount)} />
          <StatTile label="Refund decided" value={displayMoney(s.refund_amount)} />
          <StatTile
            label="Eligible now"
            value={displayMoney(eligible)}
            note={`${displayMoney(s.refunded_amount)} already refunded`}
          />
        </div>
      )}
      {s && (
        <FormField label="Payment being refunded" required>
          <NamedSelect
            options={refundable.map((p) => ({
              id: p.id,
              label: `${p.receipt_number} · ${displayMoney(p.amount)} · ${p.received_on}`,
            }))}
            placeholder={refundable.length ? 'Choose a payment' : 'No refundable payments'}
            value={paymentId}
            onChange={setPaymentId}
          />
        </FormField>
      )}
      <FormField label="Refund amount (₹)" required>
        <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </FormField>
      <FormField label="Reason and adjustments" required>
        <Textarea maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
      <p className="text-caption text-foreground-muted">
        Evidence is attached when the settlement is recorded, after approval.
      </p>
      {problems.length > 0 && (
        <ul className="list-disc pl-5 text-caption text-foreground-muted">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
    </ActionDialog>
  )
}

function RefundDrawer({
  projectId,
  refund,
  link,
  onClose,
  onChanged,
}: {
  projectId: string
  refund: Refund
  link?: RefundLink
  onClose: () => void
  onChanged: () => void
}) {
  const can = usePlanningCan(projectId)
  const dir = useDirectory(projectId)
  const [act, setAct] = useState<RefundAction['action'] | null>(null)
  const audit = useRc2Query(`refund-audit:${projectId}:${refund.id}`, () =>
    planning.audit(projectId, { source_id: refund.id, limit: 50 }),
  )
  const next: { id: RefundAction['action']; text: string; perm: string; danger?: boolean }[] = []
  if (refund.status === 'requested') {
    next.push({ id: 'approve', text: 'Approve', perm: 'refunds:approve' })
    next.push({ id: 'reject', text: 'Reject', perm: 'refunds:approve', danger: true })
  }
  if (refund.status === 'approved')
    next.push({ id: 'record_settlement', text: 'Record settlement', perm: 'refunds:action' })
  if (refund.status === 'settled')
    next.push({ id: 'reconcile', text: 'Match to bank', perm: 'refunds:action' })
  return (
    <Drawer
      open
      title="Refund request"
      subtitle={displayMoney(refund.amount, refund.currency)}
      onClose={onClose}
    >
      <div className="flex flex-col gap-4">
        <Badge tone={TONE[refund.status]}>{label(refund.status)}</Badge>
        {link && (
          <dl className="grid grid-cols-2 gap-3 text-body" aria-label="Customer and booking">
            <div>
              <dt className="text-caption text-foreground-muted">Customer</dt>
              <dd>{link.customer_name}</dd>
            </div>
            <div>
              <dt className="text-caption text-foreground-muted">Unit</dt>
              <dd>{link.unit_number ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-caption text-foreground-muted">Original receipt</dt>
              <dd>
                {link.receipt_number} · {displayMoney(link.payment_amount, link.currency)} on{' '}
                {link.received_on}
              </dd>
            </div>
            <div>
              <dd>
                <Link
                  className="text-brand hover:underline"
                  to={`/crm/finance/statements/${link.booking_id}`}
                >
                  Customer statement
                </Link>
              </dd>
            </div>
          </dl>
        )}
        <p className="text-body">{refund.reason}</p>
        <div className="flex flex-wrap gap-2">
          {next.map((a) => (
            <Button
              key={a.id}
              size="sm"
              variant={a.danger ? 'danger' : 'outline'}
              disabled={!can(a.perm)}
              title={can(a.perm) ? undefined : 'Your role cannot do this'}
              onClick={() => setAct(a.id)}
            >
              {a.text}
            </Button>
          ))}
          {next.length === 0 && (
            <p className="text-desc text-foreground-muted">Nothing more to do on this refund.</p>
          )}
        </div>
        <section aria-label="Approval and history">
          <h3 className="text-label font-medium">Approval and history</h3>
          {audit.status === 'ready' && audit.data.items.length > 0 ? (
            <ol className="mt-2 flex flex-col gap-2 border-l border-line pl-3">
              {audit.data.items.map((h) => (
                <li key={h.id} className="text-body">
                  <span className="font-medium">{label(h.action)}</span>{' '}
                  <span className="text-foreground-muted">
                    by {dir.userName(h.actor_id)} ·{' '}
                    {new Date(h.occurred_at).toLocaleString('en-IN')}
                  </span>
                  {h.reason && <p>{h.reason}</p>}
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-desc text-foreground-muted">No history yet.</p>
          )}
        </section>
      </div>
      {act && (
        <RefundActionDialog
          projectId={projectId}
          refund={refund}
          action={act}
          onClose={() => setAct(null)}
          onDone={() => {
            setAct(null)
            onChanged()
          }}
        />
      )}
    </Drawer>
  )
}

function RefundActionDialog({
  projectId,
  refund,
  action,
  onClose,
  onDone,
}: {
  projectId: string
  refund: Refund
  action: RefundAction['action']
  onClose: () => void
  onDone: () => void
}) {
  const keys = useRef(new IntentKeys())
  const [reason, setReason] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [evidenceId, setEvidenceId] = useState('')
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [account, setAccount] = useState('')
  const [month, setMonth] = useState(thisMonth())
  const [lineId, setLineId] = useState('')
  const lines = useAsync(
    `refund-lines:${projectId}:${account}:${month}`,
    () => bankLines(projectId, account, month),
    { enabled: action === 'reconcile' && Boolean(account) && /^\d{4}-\d{2}$/.test(month) },
  )
  // The bank refuses any line but an unused debit of the refund's own amount.
  const debits = (lines.data ?? []).filter(
    (l) => toPaise(l.debit) === toPaise(refund.amount) && l.state !== 'matched',
  )
  const needsReason = action === 'reject'
  const body: RefundAction = {
    action,
    expected_version: refund.version,
    ...(reason.trim() ? { reason: reason.trim() } : {}),
    ...(action === 'record_settlement' && evidenceId ? { evidence_id: evidenceId } : {}),
    ...(action === 'reconcile' ? { bank_transaction_id: lineId } : {}),
  }
  const upload = async (f: File) => {
    setFile(f)
    setUploadError(null)
    try {
      const doc = await planning.upload(
        projectId,
        keys.current.keyFor('upload', { n: f.name, s: f.size }),
        'settlement_evidence',
        f,
      )
      setEvidenceId(doc.document_id)
    } catch (e) {
      setEvidenceId('')
      setUploadError(errorMessage(e))
    }
  }
  const ok =
    (!needsReason || reason.trim().length >= 3) &&
    (action !== 'record_settlement' || Boolean(evidenceId)) &&
    (action !== 'reconcile' || Boolean(lineId))
  return (
    <ActionDialog
      title={label(action).replace(/^./, (c) => c.toUpperCase())}
      subtitle={displayMoney(refund.amount, refund.currency)}
      intent={`refund:${refund.id}:${action}`}
      body={body}
      run={(key) => refunds.act(projectId, key, refund.id, body)}
      canConfirm={ok}
      danger={action === 'reject'}
      onClose={onClose}
      onDone={onDone}
    >
      {action === 'record_settlement' && (
        <>
          <p className="text-body">
            Record that the payout was made outside this system, with the bank advice or payment
            proof. Nothing is sent from here.
          </p>
          <FileDrop
            accept="application/pdf,image/png,image/jpeg"
            multiple={false}
            onFiles={(fs) => fs[0] && void upload(fs[0])}
            label="Attach settlement evidence"
          />
          {file && !uploadError && (
            <p className="text-caption text-foreground-muted">
              {file.name} {evidenceId ? 'attached' : 'uploading…'}
            </p>
          )}
          {uploadError && (
            <p role="alert" className="text-danger">
              {uploadError}
            </p>
          )}
        </>
      )}
      {action === 'reconcile' && (
        <>
          <PickerField
            label="Bank account"
            required
            value={account}
            onChange={(id) => {
              setAccount(id)
              setLineId('')
            }}
            load={bankAccountOptions(projectId)}
          />
          <FormField label="Statement month">
            <Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
          </FormField>
          <FormField label="Debit line on the statement" required>
            <NamedSelect
              options={debits.map((l) => ({
                id: l.id,
                label: `${l.txn_date} · ${l.description} · ${displayMoney(l.debit)}`,
              }))}
              placeholder={
                account
                  ? debits.length
                    ? 'Choose the debit'
                    : 'No unmatched debits'
                  : 'Choose an account first'
              }
              value={lineId}
              onChange={setLineId}
            />
          </FormField>
        </>
      )}
      {(action === 'reject' || action === 'approve') && (
        <FormField label={needsReason ? 'Reason' : 'Note'} required={needsReason}>
          <Textarea maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        </FormField>
      )}
    </ActionDialog>
  )
}
