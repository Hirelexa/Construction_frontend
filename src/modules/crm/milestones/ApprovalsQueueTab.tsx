import { useState } from 'react'
import { CheckCircle2, ClipboardCheck, XCircle } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  FormField,
  Input,
  Modal,
  Textarea,
  useToast,
} from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import {
  approveTowerMilestone,
  approveUnitMilestone,
  rejectTowerMilestone,
  rejectUnitMilestone,
  triggerLabel,
  type ApprovalQueueItem,
} from './milestonesApi'

type Props = {
  projectId: string
  items: ApprovalQueueItem[]
  statusFilter: string
  onFilterChange: (next: string) => void
  onRefresh: () => void
}

const STATUS_CHIPS = [
  ['submitted', 'Awaiting review'],
  ['pending', 'Pending'],
  ['approved', 'Approved'],
  ['rejected', 'Rejected'],
  ['', 'All'],
] as const

const TONE: Record<string, 'neutral' | 'warning' | 'success' | 'danger'> = {
  pending: 'neutral',
  submitted: 'warning',
  approved: 'success',
  rejected: 'danger',
}

export default function ApprovalsQueueTab({
  projectId,
  items,
  statusFilter,
  onFilterChange,
  onRefresh,
}: Props) {
  const canManage = useCan('inventory:manage')
  const toast = useToast()

  const [approving, setApproving] = useState<ApprovalQueueItem | null>(null)
  const [actualDate, setActualDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [notes, setNotes] = useState('')

  const [rejecting, setRejecting] = useState<ApprovalQueueItem | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)

  const handleApprove = async () => {
    if (!approving) return
    setBusy(true)
    try {
      const payload = { actual_approved_date: actualDate || null, notes: notes.trim() || undefined }
      if (approving.scope === 'tower') {
        await approveTowerMilestone(projectId, approving.item_id, payload)
      } else {
        await approveUnitMilestone(projectId, approving.item_id, payload)
      }
      toast(`Approved "${approving.name}" and queued milestone.approved outbox event.`)
      setApproving(null)
      setNotes('')
      onRefresh()
    } catch (e) {
      toast(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const handleReject = async () => {
    if (!rejecting || reason.trim().length < 3) {
      return toast('Provide a rejection reason (at least 3 characters).')
    }
    setBusy(true)
    try {
      if (rejecting.scope === 'tower') {
        await rejectTowerMilestone(projectId, rejecting.item_id, { reason: reason.trim() })
      } else {
        await rejectUnitMilestone(projectId, rejecting.item_id, { reason: reason.trim() })
      }
      toast(`Returned "${rejecting.name}" for rework.`)
      setRejecting(null)
      setReason('')
      onRefresh()
    } catch (e) {
      toast(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Approval status filter" className="flex flex-wrap gap-2">
          {STATUS_CHIPS.map(([id, label]) => (
            <Chip key={id || 'all'} active={statusFilter === id} onClick={() => onFilterChange(id)}>
              {label}
            </Chip>
          ))}
        </div>
        <span className="text-caption text-foreground-muted">
          Approving sets Actual Date (immutable) and publishes{' '}
          <code className="rounded bg-canvas px-1 py-0.5">milestone.approved</code> to Outbox.
        </span>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck size={28} aria-hidden="true" />}
          title="No milestones in this queue"
          description="Submit tower or unit stages for verification to review evidence and trigger billing events."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {items.map((row) => (
            <Card
              key={`${row.scope}:${row.item_id}`}
              className="flex flex-wrap items-center justify-between gap-4"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={row.scope === 'tower' ? 'info' : 'neutral'}>
                    {row.scope === 'tower'
                      ? `Tower ${row.tower_name}`
                      : `Unit ${row.unit_number ?? '—'}`}
                  </Badge>
                  {row.code && (
                    <span className="font-mono text-caption text-foreground-muted">{row.code}</span>
                  )}
                  <span className="text-subheading text-foreground-ink">{row.name}</span>
                  <Badge tone={TONE[row.approval_status] ?? 'neutral'}>{row.approval_status}</Badge>
                </div>
                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-caption text-foreground-muted">
                  <span>Trigger: {triggerLabel(row.trigger_type)}</span>
                  <span>Baseline: {row.baseline_date ? fmtDayYear(row.baseline_date) : '—'}</span>
                  <span>
                    Forecast:{' '}
                    {row.revised_forecast_date ? fmtDayYear(row.revised_forecast_date) : '—'}
                  </span>
                  <span>
                    Actual: {row.actual_approved_date ? fmtDayYear(row.actual_approved_date) : '—'}
                  </span>
                  <span>Evidence: {row.evidence_doc_ids.length} doc(s)</span>
                </div>
                {row.rejection_reason && (
                  <p className="mt-1 text-caption text-danger">Rejected: {row.rejection_reason}</p>
                )}
              </div>

              {canManage && row.approval_status === 'submitted' && (
                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      setApproving(row)
                      setActualDate(new Date().toISOString().slice(0, 10))
                    }}
                  >
                    <CheckCircle2 size={14} className="mr-1" /> Approve
                  </Button>
                  <Button size="sm" onClick={() => setRejecting(row)}>
                    <XCircle size={14} className="mr-1" /> Reject
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {approving && (
        <Modal
          open
          title={`Approve "${approving.name}"`}
          subtitle="Locks Baseline & Forecast dates, stamps Actual Approved Date, and emits milestone.approved to the Outbox."
          onClose={() => setApproving(null)}
          footer={
            <>
              <Button onClick={() => setApproving(null)}>Cancel</Button>
              <Button variant="primary" disabled={busy} onClick={() => void handleApprove()}>
                Confirm approval
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            <FormField label="Actual approved date" required>
              <Input
                type="date"
                value={actualDate}
                onChange={(e) => setActualDate(e.target.value)}
              />
            </FormField>
            <FormField label="Verification notes">
              <Textarea
                value={notes}
                placeholder="Engineer sign-off & inspection verified"
                onChange={(e) => setNotes(e.target.value)}
              />
            </FormField>
          </div>
        </Modal>
      )}

      {rejecting && (
        <Modal
          open
          title={`Reject "${rejecting.name}"`}
          subtitle="Returns the stage to Construction with feedback so missing evidence can be uploaded."
          onClose={() => setRejecting(null)}
          footer={
            <>
              <Button onClick={() => setRejecting(null)}>Cancel</Button>
              <Button variant="primary" disabled={busy} onClick={() => void handleReject()}>
                Reject milestone
              </Button>
            </>
          }
        >
          <FormField label="Rejection reason" required>
            <Textarea
              value={reason}
              placeholder="Explain what evidence or correction is needed"
              onChange={(e) => setReason(e.target.value)}
            />
          </FormField>
        </Modal>
      )}
    </div>
  )
}
