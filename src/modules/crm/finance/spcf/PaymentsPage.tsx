import { useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download, Plus } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  DataTable,
  Drawer,
  FormField,
  Modal,
  PageHeader,
  Tabs,
  Textarea,
  useToast,
  type Column,
} from '@shared/components'
import ExportButton from '@shared/export/ExportButton'
import { errorMessage } from '@shared/api/client'
import { downloadBlob } from '@shared/utils/download'
import {
  actionPermission,
  IntentKeys,
  isPending,
  isStaleVersion,
  receivables,
  submissions,
  type Receivable,
  type Submission,
  type SubmissionAction,
  everyPage,
} from '@shared/api/planning'
import {
  ProjectBoundary,
  QueryBoundary,
  displayMoney,
  useDirectory,
  useRc2Query,
  useSpcfProject,
  usePlanningCan,
} from '@shared/planning'
import ClearanceEvidence, { type Clearance } from './ClearanceEvidence'
import FollowupsTab from './FollowupsTab'
import LoansTab from './LoansTab'
import RefundsTab from './RefundsTab'
import SubmissionForm from './SubmissionForm'
import { submissionStage } from './submissionState'
import { todayIso } from '@shared/utils/format'

const TABS = [
  { id: 'evidence', label: 'Payment evidence' },
  { id: 'ageing', label: 'Ageing' },
  { id: 'followups', label: 'Collection follow-ups' },
  { id: 'loans', label: 'Customer loans' },
  { id: 'refunds', label: 'Refunds' },
]
const REASON_ACTIONS = new Set(['return', 'reject'])

/** Customer payments (incoming). Supplier disbursements stay in their own place. */
export default function PaymentsPage() {
  const project = useSpcfProject()
  const [search, setSearch] = useSearchParams()
  const tab = search.get('tab') ?? 'evidence'
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Customer payments"
        subtitle="Money coming in from buyers: proof, verification, clearance, allocation to demands and bank matching. Supplier payments are separate."
      />
      <Tabs
        items={TABS}
        active={tab}
        label="Customer payment views"
        onChange={(id) => setSearch({ tab: id }, { replace: true })}
      />
      <ProjectBoundary project={project}>
        {(id) =>
          tab === 'ageing' ? (
            <Ageing projectId={id} />
          ) : tab === 'followups' ? (
            <FollowupsTab projectId={id} />
          ) : tab === 'loans' ? (
            <LoansTab projectId={id} />
          ) : tab === 'refunds' ? (
            <RefundsTab projectId={id} />
          ) : (
            <Evidence projectId={id} />
          )
        }
      </ProjectBoundary>
    </div>
  )
}

function Evidence({ projectId }: { projectId: string }) {
  const dir = useDirectory(projectId)
  const q = useRc2Query(`submissions:${projectId}`, () =>
    everyPage((cursor, limit) => submissions.list(projectId, { cursor, limit })),
  )
  const can = usePlanningCan(projectId)
  const [adding, setAdding] = useState(false)
  const [acting, setActing] = useState<{
    s: Submission
    action: SubmissionAction['action']
  } | null>(null)
  const columns: Column<Submission>[] = [
    { id: 'amount', header: 'Amount', render: (s) => displayMoney(s.amount, s.currency) },
    {
      id: 'stage',
      header: 'Stage',
      render: (s) => {
        const st = submissionStage(s)
        return <Badge tone={st.tone}>{st.label}</Badge>
      },
    },
    {
      id: 'alloc',
      header: 'Allocated / unallocated',
      render: (s) =>
        `${displayMoney(s.allocated, s.currency)} / ${displayMoney(s.unallocated, s.currency)}`,
    },
    { id: 'booking', header: 'Customer', render: (s) => dir.bookingName(s.booking_id) },
    {
      id: 'proof',
      header: 'Proof',
      render: (s) =>
        s.proof_id && can('payment_evidence:view') ? (
          <ProofButton projectId={projectId} id={s.id} />
        ) : (
          '—'
        ),
    },
    {
      id: 'actions',
      header: 'Actions',
      render: (s) => (
        <div className="flex gap-1">
          {s.allowed_actions
            .filter((a) => can(actionPermission('submission', a)))
            .map((a) => (
              <Button
                key={a}
                size="sm"
                onClick={() => setActing({ s, action: a as SubmissionAction['action'] })}
              >
                {a.replace(/_/g, ' ')}
              </Button>
            ))}
        </div>
      ),
    },
  ]
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="primary"
          size="sm"
          disabled={!can('payment_evidence:create')}
          onClick={() => setAdding(true)}
        >
          <Plus size={16} aria-hidden="true" /> Submit proof
        </Button>
        <ExportButton
          filename="customer-payments"
          rows={q.data?.items}
          columns={[
            { header: 'Customer', value: (s) => dir.bookingName(s.booking_id) },
            { header: 'Currency', value: (s) => s.currency },
            { header: 'Amount', value: (s) => s.amount },
            { header: 'Stage', value: (s) => submissionStage(s).label },
            { header: 'Verification', value: (s) => s.verification },
            { header: 'Settlement', value: (s) => s.settlement },
            { header: 'Reconciliation', value: (s) => s.reconciliation },
            { header: 'Allocated', value: (s) => s.allocated },
            { header: 'Unallocated', value: (s) => s.unallocated },
          ]}
        />
      </div>
      <QueryBoundary
        query={q}
        what="Payment evidence"
        operations={['listPaymentSubmissions']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="No payment evidence yet"
        emptyHint="Submitted proofs appear here until they are verified, cleared and allocated."
      >
        {(d) => (
          <Card padded={false}>
            <DataTable columns={columns} rows={d.items} rowKey={(s) => s.id} />
          </Card>
        )}
      </QueryBoundary>
      <Drawer open={adding} onClose={() => setAdding(false)} title="Submit payment proof">
        <SubmissionForm
          projectId={projectId}
          onDone={() => {
            setAdding(false)
            q.reload()
          }}
        />
      </Drawer>
      {acting && (
        <ActionModal
          projectId={projectId}
          {...acting}
          onClose={() => setActing(null)}
          onDone={() => {
            setActing(null)
            q.reload()
          }}
        />
      )}
    </>
  )
}

function ProofButton({ projectId, id }: { projectId: string; id: string }) {
  const [err, setErr] = useState('')
  return (
    <>
      <Button
        size="sm"
        aria-label="Download proof"
        onClick={async () => {
          try {
            downloadBlob(`proof-${id.slice(0, 8)}`, await submissions.evidence(projectId, id))
            setErr('')
          } catch (e) {
            setErr(errorMessage(e))
          }
        }}
      >
        <Download size={14} aria-hidden="true" />
      </Button>
      {err && (
        <span role="alert" className="text-caption text-danger">
          {err}
        </span>
      )}
    </>
  )
}

function ActionModal({
  projectId,
  s,
  action,
  onClose,
  onDone,
}: {
  projectId: string
  s: Submission
  action: SubmissionAction['action']
  onClose: () => void
  onDone: () => void
}) {
  const toast = useToast()
  const keys = useRef(new IntentKeys())
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [clearance, setClearance] = useState<Clearance>({})
  const needsReason = REASON_ACTIONS.has(action)
  const needsBank = action === 'confirm_clearance'
  const go = async () => {
    const body: SubmissionAction = {
      action,
      expected_version: s.version,
      ...(needsReason ? { reason: reason.trim() } : {}),
      ...(needsBank ? clearance : {}),
    }
    setBusy(true)
    setError(null)
    try {
      await submissions.act(projectId, keys.current.keyFor('act', body), s.id, body)
      toast('Done')
      onDone()
    } catch (e) {
      setError(
        isStaleVersion(e)
          ? 'This record changed. Close this and reload before acting.'
          : isPending(e)
            ? 'The server has not confirmed this action yet.'
            : errorMessage(e),
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      onClose={onClose}
      title={`${action.replace(/_/g, ' ')} · ${displayMoney(s.amount, s.currency)}`}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={
              busy ||
              (needsReason && reason.trim().length < 3) ||
              (needsBank && !clearance.evidence_id)
            }
            onClick={go}
          >
            Confirm
          </Button>
        </>
      }
    >
      {action === 'confirm_clearance' && (
        <p className="mb-3 text-body">
          Confirm the bank has cleared this money. A suggested bank match alone is not clearance.
        </p>
      )}
      {needsBank && (
        <ClearanceEvidence projectId={projectId} amount={s.amount} onChange={setClearance} />
      )}
      {needsReason && (
        <FormField label="Reason (3–300 characters)" required>
          <Textarea maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        </FormField>
      )}
      {error && (
        <p role="alert" className="mt-2 text-body text-danger">
          {error}
        </p>
      )}
    </Modal>
  )
}

const BUCKETS = ['future', 'today', '1-7', '8-15', '16-30', '31-60', '61-90', '91+']
function Ageing({ projectId }: { projectId: string }) {
  const dir = useDirectory(projectId)
  const [bucket, setBucket] = useState('')
  const q = useRc2Query(`ageing:${projectId}:${bucket}`, () =>
    everyPage((cursor, limit) =>
      receivables.ageing(projectId, {
        as_of: todayIso(),
        bucket,
        cursor,
        limit,
      }),
    ),
  )
  const columns: Column<Receivable>[] = [
    { id: 'booking', header: 'Customer', render: (r) => dir.bookingName(r.booking_id) },
    { id: 'out', header: 'Outstanding', render: (r) => displayMoney(r.outstanding, r.currency) },
    {
      id: 'bucket',
      header: 'Ageing',
      render: (r) => (
        <Badge tone={r.bucket === 'future' || r.bucket === 'today' ? 'neutral' : 'warning'}>
          {r.bucket}
        </Badge>
      ),
    },
    { id: 'due', header: 'Contract due', render: (r) => r.due_on },
    { id: 'promise', header: 'Promise', render: (r) => r.promise_on ?? '—' },
    { id: 'expected', header: 'Forecast', render: (r) => r.expected_on ?? '—' },
    {
      id: 'disputed',
      header: 'Disputed',
      render: (r) => (r.disputed ? <Badge tone="danger">Yes</Badge> : 'No'),
    },
  ]
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Ageing bucket" className="flex flex-wrap gap-1">
          {['', ...BUCKETS].map((b) => (
            <Button
              key={b || 'all'}
              size="sm"
              variant={b === bucket ? 'primary' : 'outline'}
              aria-pressed={b === bucket}
              onClick={() => setBucket(b)}
            >
              {b || 'All'}
            </Button>
          ))}
        </div>
        <ExportButton
          filename="receivables-ageing"
          rows={q.data?.items}
          columns={[
            { header: 'Customer', value: (r) => dir.bookingName(r.booking_id) },
            { header: 'Currency', value: (r) => r.currency },
            { header: 'Outstanding', value: (r) => r.outstanding },
            { header: 'Ageing', value: (r) => r.bucket },
            { header: 'Contract due', value: (r) => r.due_on },
            { header: 'Promise', value: (r) => r.promise_on },
            { header: 'Forecast', value: (r) => r.expected_on },
            { header: 'Disputed', value: (r) => (r.disputed ? 'Yes' : 'No') },
          ]}
        />
      </div>
      <QueryBoundary
        query={q}
        what="Receivables ageing"
        operations={['ageing']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="Nothing outstanding in this view"
      >
        {(d) => (
          <Card padded={false}>
            <DataTable columns={columns} rows={d.items} rowKey={(r) => r.invoice_id} />
          </Card>
        )}
      </QueryBoundary>
    </>
  )
}
