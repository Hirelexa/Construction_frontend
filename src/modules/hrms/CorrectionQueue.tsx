import { useState } from 'react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Text,
  useToast,
  type BadgeTone,
} from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import { decideCorrection, loadCorrections, RAISED_BY, type Correction } from './correctionsApi'
import { ListShimmer } from './TableShimmer'

const TONE: Record<Correction['status'], BadgeTone> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
}

const clock = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'none'

/**
 * Attendance corrections waiting for HR: an employee's regularisation or a contractor's dispute.
 * Approving applies the new times and keeps the history; rejecting needs a reason.
 */
export default function CorrectionQueue() {
  const toast = useToast()
  const [revision, setRevision] = useState(0)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [rejecting, setRejecting] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const queue = useAsync(`hrms:corrections:${revision}`, () => loadCorrections())

  if (queue.error !== undefined) {
    return (
      <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger">
        {errorMessage(queue.error)}
      </p>
    )
  }
  if (!queue.data) return <ListShimmer label="Loading corrections" rows={3} />
  if (queue.data.items.length === 0) {
    return (
      <EmptyState
        title="No correction requests"
        description="Regularisation requests from employees and disputes from contractors appear here."
      />
    )
  }

  const decide = async (row: Correction, approve: boolean) => {
    setBusyId(row.id)
    try {
      await decideCorrection(row.id, { approve, note: approve ? null : note.trim() })
      setRejecting(null)
      setNote('')
      setRevision((n) => n + 1)
      toast(approve ? 'Approved. The attendance has been corrected.' : 'Request rejected.')
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <Card padded={false}>
      <ul className="divide-y divide-line">
        {queue.data.items.map((row) => (
          <li key={row.id} className="px-4 py-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div>
                  {row.subject_name} · {row.subject_code}
                  <span className="text-foreground-muted"> · {RAISED_BY[row.raised_as]}</span>
                </div>
                <Text variant="caption" tone="muted">
                  {row.work_date ? fmtDayYear(row.work_date) : ''} · now{' '}
                  {clock(row.current_check_in_at)} → {clock(row.current_check_out_at)}
                </Text>
                <Text variant="caption" tone="muted">
                  Asked for:{' '}
                  {Object.entries(row.proposed_changes)
                    .map(
                      ([field, value]) =>
                        `${field === 'check_in_at' ? 'check-in' : 'check-out'} ${clock(String(value))}`,
                    )
                    .join(', ')}
                </Text>
                <p className="mt-1 text-caption">Reason: {row.reason}</p>
                {row.decision_note && (
                  <p className="mt-1 text-caption text-foreground-muted">
                    Note: {row.decision_note}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={TONE[row.status]}>{row.status}</Badge>
                {row.status === 'pending' && (
                  <>
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={busyId === row.id}
                      onClick={() => decide(row, true)}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      disabled={busyId === row.id}
                      onClick={() => setRejecting(row.id)}
                    >
                      Reject
                    </Button>
                  </>
                )}
              </div>
            </div>
            {rejecting === row.id && (
              <form
                className="mt-2 flex flex-wrap items-center gap-2"
                onSubmit={(event) => {
                  event.preventDefault()
                  void decide(row, false)
                }}
              >
                <Input
                  aria-label="Reason for rejecting"
                  placeholder="Why is this being rejected?"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  minLength={3}
                  maxLength={300}
                  required
                  className="max-w-[420px]"
                />
                <Button type="submit" variant="danger" size="sm" disabled={busyId === row.id}>
                  Confirm rejection
                </Button>
                <Button type="button" size="sm" onClick={() => setRejecting(null)}>
                  Keep it open
                </Button>
              </form>
            )}
          </li>
        ))}
      </ul>
    </Card>
  )
}
