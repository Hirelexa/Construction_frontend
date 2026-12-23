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
import { errorMessage } from '@shared/api/client'
import {
  IntentKeys,
  loans,
  moneyInput,
  planning,
  receivables,
  toPaise,
  type Disbursement,
  type DisbursementCreate,
  type Loan,
  type LoanAction,
  everyPage,
} from '@shared/api/planning'
import { useAsync } from '@shared/api/useAsync'
import {
  PickerField,
  QueryBoundary,
  bookingOptions,
  displayMoney,
  useDirectory,
  usePlanningCan,
  useRc2Query,
} from '@shared/planning'
import ActionDialog from './ActionDialog'
import { openInvoices } from './creditApi'
import { todayIso } from '@shared/utils/format'

const label = (s: string) => s.replaceAll('_', ' ')
const LOAN_TONE: Record<Loan['status'], 'info' | 'warning' | 'success' | 'danger' | 'neutral'> = {
  applied: 'neutral',
  review: 'info',
  sanctioned: 'success',
  documentation: 'warning',
  requested: 'info',
  processing: 'info',
  partial: 'warning',
  disbursed: 'success',
  rejected: 'danger',
  closed: 'neutral',
}
const DISB_TONE: Record<Disbursement['status'], 'info' | 'warning' | 'success' | 'danger'> = {
  requested: 'info',
  processing: 'info',
  partial: 'warning',
  received: 'success',
  rejected: 'danger',
}
const today = todayIso

/**
 * Customer home-loan tracking: application, sanction, documents, disbursement requests and the
 * money actually received. A sanction or a request is NOT a receipt: only a payment linked to a
 * disbursement counts, and that arrives through the verified payment flow.
 */
export default function LoansTab({ projectId }: { projectId: string }) {
  const can = usePlanningCan(projectId)
  const dir = useDirectory(projectId)
  const [creating, setCreating] = useState(false)
  const [open, setOpen] = useState<Loan | null>(null)
  const q = useRc2Query(`loans:${projectId}`, () =>
    everyPage((cursor, limit) => loans.list(projectId, { cursor, limit })),
  )
  const columns: Column<Loan>[] = [
    {
      id: 'customer',
      header: 'Customer',
      render: (l) => (
        <button className="text-left text-brand hover:underline" onClick={() => setOpen(l)}>
          {dir.booking(l.booking_id)?.buyer ?? dir.bookingName(l.booking_id)}
        </button>
      ),
    },
    { id: 'unit', header: 'Unit', render: (l) => dir.booking(l.booking_id)?.unit ?? '—' },
    { id: 'bank', header: 'Bank', render: (l) => l.bank },
    { id: 'ref', header: 'Application', render: (l) => l.application_reference },
    {
      id: 'status',
      header: 'Status',
      render: (l) => <Badge tone={LOAN_TONE[l.status]}>{label(l.status)}</Badge>,
    },
    {
      id: 'sanction',
      header: 'Sanctioned',
      render: (l) => displayMoney(l.sanction_amount, l.currency),
    },
    { id: 'disbursed', header: 'Received', render: (l) => displayMoney(l.disbursed, l.currency) },
    {
      id: 'remaining',
      header: 'Outstanding',
      render: (l) => displayMoney(l.remaining, l.currency),
    },
  ]
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-[640px] text-desc text-foreground-muted">
          A sanction or a disbursement request is not a receipt. Money counts only once a linked
          payment is verified and cleared.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <ExportButton
            filename="customer-loans"
            rows={q.data?.items}
            columns={[
              {
                header: 'Customer',
                value: (l) => dir.booking(l.booking_id)?.buyer ?? dir.bookingName(l.booking_id),
              },
              { header: 'Unit', value: (l) => dir.booking(l.booking_id)?.unit },
              { header: 'Bank', value: (l) => l.bank },
              { header: 'Application', value: (l) => l.application_reference },
              { header: 'Status', value: (l) => label(l.status) },
              { header: 'Currency', value: (l) => l.currency },
              { header: 'Sanctioned', value: (l) => l.sanction_amount },
              { header: 'Sanctioned on', value: (l) => l.sanction_on },
              { header: 'Received', value: (l) => l.disbursed },
              { header: 'Outstanding', value: (l) => l.remaining },
            ]}
          />
          <Button
            variant="primary"
            disabled={!can('loans:create')}
            title={can('loans:create') ? undefined : 'Your role cannot register loans'}
            onClick={() => setCreating(true)}
          >
            <Plus size={14} aria-hidden="true" /> New loan
          </Button>
        </div>
      </div>
      <QueryBoundary
        query={q}
        what="Customer loans"
        operations={['listLoans']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="No customer loans tracked"
        emptyHint="Register a bank loan against a booking to track sanction and disbursement."
      >
        {(d) => (
          <Card padded={false}>
            <DataTable rowKey={(l) => l.id} rows={d.items} columns={columns} />
          </Card>
        )}
      </QueryBoundary>
      {creating && (
        <CreateLoanDialog
          projectId={projectId}
          onClose={() => setCreating(false)}
          onDone={() => {
            setCreating(false)
            q.reload()
          }}
        />
      )}
      {open && (
        <LoanDrawer
          projectId={projectId}
          loan={open}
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

function CreateLoanDialog({
  projectId,
  onClose,
  onDone,
}: {
  projectId: string
  onClose: () => void
  onDone: () => void
}) {
  const [f, setF] = useState({
    booking_id: '',
    bank: '',
    application_reference: '',
  })
  const position = useRc2Query(
    `loan-pos:${projectId}:${f.booking_id}`,
    () => receivables.position(projectId, f.booking_id),
    Boolean(f.booking_id),
  )
  const body = {
    booking_id: f.booking_id,
    bank: f.bank.trim(),
    currency: 'INR',
    application_reference: f.application_reference.trim(),
  }
  const contract = position.status === 'ready' ? position.data.contractual : null
  const problems = [
    !f.booking_id && 'Choose the booking.',
    !f.bank.trim() && 'Enter the bank or lender.',
    !f.application_reference.trim() && 'Enter the loan application reference.',
  ].filter(Boolean) as string[]
  return (
    <ActionDialog
      title="New customer loan"
      subtitle="Tracks the bank's process. It does not record any money. The sanction is recorded later, with the bank's letter."
      intent="create-loan"
      body={body}
      run={(key) => loans.create(projectId, key, body)}
      canConfirm={problems.length === 0}
      doneMessage="Loan registered"
      onClose={onClose}
      onDone={onDone}
    >
      <PickerField
        label="Booking (customer and unit)"
        required
        value={f.booking_id}
        onChange={(id) => setF({ ...f, booking_id: id })}
        load={bookingOptions(projectId)}
        placeholder="Search by buyer, booking or unit"
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Bank / lender" required>
          <Input value={f.bank} onChange={(e) => setF({ ...f, bank: e.target.value })} />
        </FormField>
        <FormField label="Application reference" required>
          <Input
            value={f.application_reference}
            onChange={(e) => setF({ ...f, application_reference: e.target.value })}
          />
        </FormField>
      </div>
      {contract && (
        <p className="text-body" aria-label="Agreement value">
          Agreement value {displayMoney(contract)}
        </p>
      )}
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

function LoanDrawer({
  projectId,
  loan,
  onClose,
  onChanged,
}: {
  projectId: string
  loan: Loan
  onClose: () => void
  onChanged: () => void
}) {
  const can = usePlanningCan(projectId)
  const dir = useDirectory(projectId)
  const [act, setAct] = useState<LoanAction['action'] | 'disburse' | null>(null)
  const audit = useRc2Query(`loan-audit:${projectId}:${loan.id}`, () =>
    planning.audit(projectId, { source_id: loan.id, limit: 50 }),
  )
  const closed = loan.status === 'closed' || loan.status === 'rejected'
  const canRequest =
    ['sanctioned', 'documentation', 'requested', 'processing', 'partial'].includes(loan.status) &&
    loan.remaining !== '0.00'
  return (
    <Drawer
      open
      title={`${loan.bank} loan`}
      subtitle={dir.bookingName(loan.booking_id)}
      onClose={onClose}
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <Badge tone={LOAN_TONE[loan.status]}>{label(loan.status)}</Badge>
          {loan.status === 'documentation' && (
            <span className="text-body text-warning">Documents are pending from the customer</span>
          )}
        </div>
        <div className="grid grid-cols-3 gap-3">
          <StatTile label="Sanctioned" value={displayMoney(loan.sanction_amount, loan.currency)} />
          <StatTile label="Received" value={displayMoney(loan.disbursed, loan.currency)} />
          <StatTile label="Outstanding" value={displayMoney(loan.remaining, loan.currency)} />
        </div>
        <dl className="grid grid-cols-2 gap-3 text-body">
          <div>
            <dt className="text-caption text-foreground-muted">Application reference</dt>
            <dd>{loan.application_reference}</dd>
          </div>
          <div>
            <dt className="text-caption text-foreground-muted">Sanction date</dt>
            <dd>{loan.sanction_on ?? '—'}</dd>
          </div>
        </dl>
        <Link
          className="text-brand hover:underline"
          to={`/crm/finance/statements/${loan.booking_id}`}
        >
          Customer statement and linked demands
        </Link>
        {!closed && (
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['review', 'Mark under review'],
                ['sanction', 'Record sanction'],
                ['request_documents', 'Request documents'],
              ] as const
            ).map(([id, text]) => (
              <Button key={id} size="sm" disabled={!can('loans:action')} onClick={() => setAct(id)}>
                {text}
              </Button>
            ))}
            <Button
              size="sm"
              variant="primary"
              disabled={!can('loans:request') || !canRequest}
              title={canRequest ? undefined : 'Available once the loan is sanctioned'}
              onClick={() => setAct('disburse')}
            >
              Request disbursement
            </Button>
            <Button
              size="sm"
              variant="danger"
              disabled={!can('loans:action')}
              onClick={() => setAct('reject')}
            >
              Reject
            </Button>
            <Button size="sm" disabled={!can('loans:action')} onClick={() => setAct('close')}>
              Close
            </Button>
          </div>
        )}
        <section aria-label="Disbursement requests">
          <h3 className="text-label font-medium">Disbursement requests</h3>
          {loan.requests.length === 0 ? (
            <p className="text-desc text-foreground-muted">No disbursement has been requested.</p>
          ) : (
            <DataTable
              embedded
              rowKey={(r) => r.id}
              rows={loan.requests}
              columns={[
                {
                  id: 'amount',
                  header: 'Amount',
                  render: (r) => displayMoney(r.amount, loan.currency),
                },
                { id: 'on', header: 'Expected', render: (r) => r.expected_on },
                {
                  id: 'st',
                  header: 'Status',
                  render: (r) => <Badge tone={DISB_TONE[r.status]}>{label(r.status)}</Badge>,
                },
                {
                  id: 'splits',
                  header: 'Demands',
                  render: (r) => `${r.splits.length} linked`,
                },
                {
                  id: 'paid',
                  header: 'Payment',
                  render: (r) =>
                    r.payment_id ? <Badge tone="success">Received</Badge> : 'Not received',
                },
              ]}
            />
          )}
        </section>
        <section aria-label="Approval and activity history">
          <h3 className="text-label font-medium">Activity history</h3>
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
            <p className="text-desc text-foreground-muted">
              {audit.status === 'ready' ? 'No activity recorded yet.' : 'History is not available.'}
            </p>
          )}
        </section>
      </div>
      {act && act !== 'disburse' && (
        <LoanActionDialog
          projectId={projectId}
          loan={loan}
          action={act}
          onClose={() => setAct(null)}
          onDone={() => {
            setAct(null)
            onChanged()
          }}
        />
      )}
      {act === 'disburse' && (
        <DisbursementDialog
          projectId={projectId}
          loan={loan}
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

function LoanActionDialog({
  projectId,
  loan,
  action,
  onClose,
  onDone,
}: {
  projectId: string
  loan: Loan
  action: LoanAction['action']
  onClose: () => void
  onDone: () => void
}) {
  const keys = useRef(new IntentKeys())
  const [f, setF] = useState({ reason: '', amount: '', on: '' })
  const [evidenceId, setEvidenceId] = useState('')
  const [fileName, setFileName] = useState('')
  const [uploadError, setUploadError] = useState<string | null>(null)
  const amount = moneyInput(f.amount)
  const upload = async (file: File) => {
    setUploadError(null)
    setFileName(file.name)
    setEvidenceId('')
    try {
      const doc = await planning.upload(
        projectId,
        keys.current.keyFor('upload', { n: file.name, s: file.size, m: file.lastModified }),
        'settlement_evidence',
        file,
      )
      setEvidenceId(doc.document_id)
    } catch (e) {
      setUploadError(errorMessage(e))
    }
  }
  const needsReason = action === 'reject' || action === 'request_documents' || action === 'close'
  const body: LoanAction = {
    action,
    expected_version: loan.version,
    ...(f.reason.trim() ? { reason: f.reason.trim() } : {}),
    ...(action === 'sanction' && amount ? { sanction_amount: amount, sanction_on: f.on } : {}),
    ...(action === 'sanction' && evidenceId ? { evidence_id: evidenceId } : {}),
  }
  const ok =
    (!needsReason || f.reason.trim().length >= 3) &&
    (action !== 'sanction' ||
      (Boolean(amount) &&
        amount !== '0.00' &&
        Boolean(f.on) &&
        f.on <= today() &&
        Boolean(evidenceId)))
  return (
    <ActionDialog
      title={label(action).replace(/^./, (c) => c.toUpperCase())}
      subtitle={loan.bank}
      intent={`loan:${loan.id}:${action}`}
      body={body}
      run={(key) => loans.act(projectId, key, loan.id, body)}
      canConfirm={ok}
      danger={action === 'reject'}
      onClose={onClose}
      onDone={onDone}
    >
      {action === 'sanction' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Sanctioned amount (₹)" required>
            <Input
              inputMode="decimal"
              value={f.amount}
              onChange={(e) => setF({ ...f, amount: e.target.value })}
            />
          </FormField>
          <FormField label="Sanction date" required>
            <Input
              type="date"
              max={today()}
              value={f.on}
              onChange={(e) => setF({ ...f, on: e.target.value })}
            />
          </FormField>
        </div>
      )}
      {action === 'sanction' && (
        <FormField label="Bank's sanction letter" required>
          <FileDrop
            multiple={false}
            accept="application/pdf,image/png,image/jpeg"
            label="Attach the sanction letter (PDF, PNG or JPEG)"
            onFiles={(fs) => fs[0] && void upload(fs[0])}
          />
          {fileName && !uploadError && (
            <p className="text-caption text-foreground-muted">
              {fileName} {evidenceId ? 'attached' : 'uploading…'}
            </p>
          )}
          {uploadError && (
            <p role="alert" className="text-caption text-danger">
              {uploadError}
            </p>
          )}
        </FormField>
      )}
      <FormField
        label={action === 'request_documents' ? 'Documents pending' : 'Reason'}
        required={needsReason}
      >
        <Textarea
          maxLength={300}
          value={f.reason}
          onChange={(e) => setF({ ...f, reason: e.target.value })}
        />
      </FormField>
    </ActionDialog>
  )
}

function DisbursementDialog({
  projectId,
  loan,
  onClose,
  onDone,
}: {
  projectId: string
  loan: Loan
  onClose: () => void
  onDone: () => void
}) {
  const invoices = useAsync(`loan-inv:${projectId}:${loan.booking_id}`, () =>
    openInvoices(projectId, loan.booking_id),
  )
  const [amount, setAmount] = useState('')
  const [on, setOn] = useState('')
  const [split, setSplit] = useState<Record<string, string>>({})
  const amt = moneyInput(amount)
  const splits = Object.entries(split)
    .map(([invoice_id, v]) => ({ invoice_id, amount: moneyInput(v) }))
    .filter(
      (s): s is { invoice_id: string; amount: string } => Boolean(s.amount) && s.amount !== '0.00',
    )
  const splitTotal = splits.reduce((n, s) => n + toPaise(s.amount), 0n)
  const body: DisbursementCreate = {
    expected_version: loan.version,
    amount: amt ?? '',
    expected_on: on,
    splits,
  }
  const remaining = loan.remaining
  const tooMuch = Boolean(amt && remaining && toPaise(amt) > toPaise(remaining))
  const problems = [
    (!amt || amt === '0.00') && 'Enter the amount requested.',
    tooMuch && `That is more than the ${displayMoney(remaining)} still outstanding on the loan.`,
    !on && 'Enter the expected disbursement date.',
    splits.length === 0 && 'Link the request to at least one demand.',
    amt &&
      splits.length > 0 &&
      splitTotal !== toPaise(amt) &&
      'The linked amounts must add up to the amount requested.',
  ].filter(Boolean) as string[]
  return (
    <ActionDialog
      title="Request disbursement"
      subtitle={`${loan.bank} · ${displayMoney(remaining, loan.currency)} outstanding`}
      intent={`disburse:${loan.id}`}
      body={body}
      run={(key) => loans.requestDisbursement(projectId, key, loan.id, body)}
      canConfirm={problems.length === 0}
      doneMessage="Disbursement requested"
      onClose={onClose}
      onDone={onDone}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Amount requested (₹)" required>
          <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </FormField>
        <FormField label="Expected disbursement date" required>
          <Input type="date" min={today()} value={on} onChange={(e) => setOn(e.target.value)} />
        </FormField>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-label font-medium">Apply to these demands</legend>
        {invoices.loading && <p className="text-desc text-foreground-muted">Loading demands…</p>}
        {invoices.data?.length === 0 && (
          <p className="text-desc text-foreground-muted">This booking has no open demands.</p>
        )}
        {invoices.data?.map((i) => (
          <div key={i.id} className="grid items-center gap-2 sm:grid-cols-[1fr_140px]">
            <span className="text-body">
              {i.invoice_number} · {i.milestone_name ?? 'Demand'} · due {i.due_date} · balance{' '}
              {displayMoney(i.balance)}
            </span>
            <Input
              aria-label={`Amount for ${i.invoice_number}`}
              inputMode="decimal"
              placeholder="0.00"
              value={split[i.id] ?? ''}
              onChange={(e) => setSplit({ ...split, [i.id]: e.target.value })}
            />
          </div>
        ))}
      </fieldset>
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
