import { useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import {
  Badge,
  Button,
  Card,
  Drawer,
  EmptyState,
  FormField,
  Input,
  Segmented,
  Select,
  Textarea,
  useToast,
  type BadgeTone,
} from '@shared/components'
import { InlineShimmer, SectionShimmer, TableShimmer } from '@shared/components/LoadingShimmer'
import { fmtDayTime, toLocalMinute } from '@shared/utils/format'
import type { Row } from '@modules/admin/foundation/foundationApi'
import {
  decideRequest,
  loadHistory,
  loadRequests,
  submitRequest,
  type ApprovalRequest,
  type Decision,
  type RequestScope,
  type RequestStatus,
} from './workflowApi'

const STATUS_WORDS: Record<RequestStatus, string> = {
  pending: 'Pending',
  approved: 'Approved',
  returned: 'Returned',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
}
const STATUS_TONE: Record<RequestStatus, BadgeTone> = {
  pending: 'warning',
  approved: 'success',
  returned: 'info',
  rejected: 'danger',
  cancelled: 'neutral',
}
const KIND_WORDS: Record<string, string> = {
  submitted: 'Submitted',
  approved: 'Approved',
  returned: 'Returned for correction',
  rejected: 'Rejected',
  resubmitted: 'Sent again',
  cancelled: 'Cancelled',
  escalated: 'Escalated: waited past its time',
}
const DECISION_WORDS: Record<Decision, { title: string; button: string; needsComment: boolean }> = {
  approve: { title: 'Approve request', button: 'Approve', needsComment: false },
  return: { title: 'Return for correction', button: 'Return', needsComment: true },
  reject: { title: 'Reject request', button: 'Reject', needsComment: true },
  resubmit: { title: 'Send request again', button: 'Send again', needsComment: false },
  cancel: { title: 'Cancel request', button: 'Cancel request', needsComment: false },
}

const when = (iso: string): string => fmtDayTime(toLocalMinute(iso))

type RequestsPanelProps = {
  projectId: string
  /** The workflows a new request may use (active ones), as the server returns them. */
  workflows: Row[]
  /** People who manage projects can send a request and see everyone's. */
  canManage: boolean
  /** Called after a request changed, so the page's figures can follow. */
  onChanged: () => void
}

/** Requests put through the workflows: what waits for the caller, what they sent, and the record. */
export default function RequestsPanel({
  projectId,
  workflows,
  canManage,
  onChanged,
}: RequestsPanelProps) {
  const [scope, setScope] = useState<RequestScope>('mine')
  const [version, setVersion] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [deciding, setDeciding] = useState<{ row: ApprovalRequest; decision: Decision } | null>(
    null,
  )
  const [history, setHistory] = useState<ApprovalRequest | null>(null)
  // Other people submit and decide requests while this is open: always ask again.
  const requests = useAsync(
    `approval-requests:${projectId}:${scope}:${version}`,
    () => loadRequests(projectId, scope),
    { freshFor: 0 },
  )
  const rows = requests.data

  const changed = () => {
    setVersion((v) => v + 1)
    onChanged()
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-subheading">
            {scope === 'mine' ? 'My approvals' : 'All approval requests'}
          </h3>
          <p className="text-caption text-foreground-muted">
            {rows ? (
              `${rows.length} ${rows.length === 1 ? 'request' : 'requests'}`
            ) : requests.error === undefined ? (
              <InlineShimmer label="Loading request count" className="h-3 w-16" />
            ) : null}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canManage && (
            <Segmented<RequestScope>
              label="Which requests"
              value={scope}
              onChange={setScope}
              options={[
                { id: 'mine', label: 'Mine' },
                { id: 'all', label: 'Everyone’s' },
              ]}
            />
          )}
          {canManage && (
            <Button size="sm" variant="primary" onClick={() => setSubmitting(true)}>
              <Plus size={14} className="mr-1" /> Submit for approval
            </Button>
          )}
        </div>
      </div>

      {requests.error !== undefined && !rows ? (
        <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger">
          Could not load the requests. {errorMessage(requests.error)}
        </p>
      ) : !rows ? (
        <TableShimmer label="Loading approval requests" columns={6} />
      ) : rows.length === 0 ? (
        <EmptyState
          title={scope === 'mine' ? 'Nothing waiting for you' : 'No requests yet'}
          description={
            canManage
              ? 'Use “Submit for approval” to put something through an active workflow.'
              : 'Requests that need your decision will appear here.'
          }
        />
      ) : (
        <Card padded={false} className="overflow-hidden">
          <div className="thin-scroll overflow-x-auto">
            <table
              aria-label="Approval requests"
              className="w-full min-w-[860px] text-left text-body"
            >
              <thead>
                <tr className="border-b border-line bg-neutral-soft text-caption text-foreground-muted">
                  {['Request', 'Workflow', 'Waiting at', 'Sent by', 'Due', 'Status', ''].map(
                    (h) => (
                      <th key={h} className="px-4 py-2 font-semibold">
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-line last:border-0">
                    <td className="px-4 py-3">
                      <p className="font-semibold">{row.reference}</p>
                      <p className="text-caption text-foreground-muted">{row.code}</p>
                    </td>
                    <td className="px-4 py-3">{row.workflow_name ?? '—'}</td>
                    <td className="px-4 py-3">
                      {row.level_name ?? '—'}
                      {row.approvers.length > 0 && (
                        <p className="text-caption text-foreground-muted">
                          {row.approvers.join(' or ')}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {row.submitted_by_name}
                      <p className="text-caption text-foreground-muted">{when(row.submitted_at)}</p>
                    </td>
                    <td className="px-4 py-3">
                      {row.due_at ? when(row.due_at) : '—'}
                      {row.overdue && <p className="text-caption text-danger">Overdue</p>}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={STATUS_TONE[row.status]}>{STATUS_WORDS[row.status]}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-1">
                        {row.can_decide &&
                          (['approve', 'return', 'reject'] as const).map((d) => (
                            <Button
                              key={d}
                              size="sm"
                              variant={d === 'approve' ? 'primary' : undefined}
                              onClick={() => setDeciding({ row, decision: d })}
                            >
                              {DECISION_WORDS[d].button}
                            </Button>
                          ))}
                        {row.can_resubmit && (
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => setDeciding({ row, decision: 'resubmit' })}
                          >
                            Send again
                          </Button>
                        )}
                        {row.can_cancel && (
                          <Button
                            size="sm"
                            onClick={() => setDeciding({ row, decision: 'cancel' })}
                          >
                            Cancel
                          </Button>
                        )}
                        <Button size="sm" onClick={() => setHistory(row)}>
                          History
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {submitting && (
        <SubmitDrawer
          projectId={projectId}
          workflows={workflows}
          onClose={() => setSubmitting(false)}
          onSaved={changed}
        />
      )}
      {deciding && (
        <DecisionDrawer
          projectId={projectId}
          row={deciding.row}
          decision={deciding.decision}
          onClose={() => setDeciding(null)}
          onSaved={changed}
        />
      )}
      {history && (
        <HistoryDrawer projectId={projectId} row={history} onClose={() => setHistory(null)} />
      )}
    </div>
  )
}

function SubmitDrawer({
  projectId,
  workflows,
  onClose,
  onSaved,
}: {
  projectId: string
  workflows: Row[]
  onClose: () => void
  onSaved: () => void
}) {
  const toast = useToast()
  const [workflowId, setWorkflowId] = useState('')
  const [reference, setReference] = useState('')
  const [note, setNote] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const labels = workflows.map((w) => `${String(w.code)} • ${String(w.name)}`)

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setSubmitted(true)
    setProblem('')
    if (!workflowId || !reference.trim()) return
    setBusy(true)
    try {
      await submitRequest(projectId, {
        workflow_id: workflowId,
        reference: reference.trim(),
        note: note.trim() || null,
      })
      toast('Sent for approval')
      onSaved()
      onClose()
    } catch (e) {
      setProblem(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Drawer
      open
      title="Submit for approval"
      onClose={onClose}
      closeOnBackdrop={!busy}
      footer={
        <div className="flex w-full items-center justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form="submit-form" variant="primary" disabled={busy}>
            {busy ? 'Sending…' : 'Send for approval'}
          </Button>
        </div>
      }
    >
      <form id="submit-form" noValidate onSubmit={save} className="flex flex-col gap-3">
        {workflows.length === 0 && (
          <p className="rounded-control bg-neutral-soft px-3 py-2 text-caption">
            No workflow is active yet. Make one active, with at least one level, first.
          </p>
        )}
        <FormField
          label="Workflow"
          required
          error={submitted && !workflowId ? 'Select a workflow.' : undefined}
        >
          <Select
            options={labels}
            placeholder="Select…"
            value={labels[workflows.findIndex((w) => w.id === workflowId)] ?? ''}
            onChange={(e) => setWorkflowId(workflows[labels.indexOf(e.target.value)]?.id ?? '')}
          />
        </FormField>
        <p className="-mt-1 text-caption text-foreground-muted">
          The project’s activation is requested from Readiness &amp; Activation, once every
          mandatory gate is clear.
        </p>
        <FormField
          label="What is being approved"
          required
          error={submitted && !reference.trim() ? 'Enter what is being approved.' : undefined}
        >
          <Input maxLength={160} value={reference} onChange={(e) => setReference(e.target.value)} />
        </FormField>
        <FormField label="Note">
          <Textarea
            rows={3}
            maxLength={4000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </FormField>
        {problem && (
          <p
            role="alert"
            className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
          >
            {problem}
          </p>
        )}
      </form>
    </Drawer>
  )
}

function DecisionDrawer({
  projectId,
  row,
  decision,
  onClose,
  onSaved,
}: {
  projectId: string
  row: ApprovalRequest
  decision: Decision
  onClose: () => void
  onSaved: () => void
}) {
  const toast = useToast()
  const words = DECISION_WORDS[decision]
  const [comment, setComment] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const missing = words.needsComment && !comment.trim()

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setSubmitted(true)
    setProblem('')
    if (missing) return
    setBusy(true)
    try {
      await decideRequest(projectId, row.id, decision, comment.trim() || null)
      toast(`${words.button === 'Cancel request' ? 'Request cancelled' : words.button + ': done'}`)
      onSaved()
      onClose()
    } catch (e) {
      setProblem(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Drawer
      open
      title={words.title}
      subtitle={`${row.code} • ${row.reference}`}
      onClose={onClose}
      closeOnBackdrop={!busy}
      footer={
        <div className="flex w-full items-center justify-end gap-2">
          <Button onClick={onClose}>Back</Button>
          <Button type="submit" form="decision-form" variant="primary" disabled={busy}>
            {busy ? 'Saving…' : words.button}
          </Button>
        </div>
      }
    >
      <form id="decision-form" noValidate onSubmit={save} className="flex flex-col gap-3">
        <p className="text-body text-foreground-muted">
          {row.workflow_name}
          {row.level_name ? ` · ${row.level_name}` : ''}
        </p>
        <FormField
          label="Comment"
          required={words.needsComment}
          error={submitted && missing ? 'Add a comment to go with this decision.' : undefined}
        >
          <Textarea
            rows={4}
            maxLength={4000}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
        </FormField>
        {problem && (
          <p
            role="alert"
            className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
          >
            {problem}
          </p>
        )}
      </form>
    </Drawer>
  )
}

function HistoryDrawer({
  projectId,
  row,
  onClose,
}: {
  projectId: string
  row: ApprovalRequest
  onClose: () => void
}) {
  const history = useAsync(`approval-history:${row.id}`, () => loadHistory(projectId, row.id))
  return (
    <Drawer
      open
      title="Request history"
      subtitle={`${row.code} • ${row.reference}`}
      onClose={onClose}
    >
      {history.error !== undefined && !history.data ? (
        <p
          role="alert"
          className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
        >
          {errorMessage(history.error)}
        </p>
      ) : !history.data ? (
        <SectionShimmer label="Loading request history" rows={3} />
      ) : (
        <ol className="flex flex-col gap-3">
          {history.data.map((a) => (
            <li key={a.id} className="rounded-control border border-line px-3 py-2">
              <p className="text-body font-semibold">
                {KIND_WORDS[a.kind] ?? a.kind}
                {a.level_order ? ` · level ${a.level_order}` : ''}
              </p>
              <p className="text-caption text-foreground-muted">
                {a.actor_name} · {when(a.created_at)}
              </p>
              {a.comment && <p className="mt-1 text-body">{a.comment}</p>}
            </li>
          ))}
        </ol>
      )}
    </Drawer>
  )
}
