import { useState } from 'react'
import { Badge, Button, Card, EmptyState, Input, Modal, PageHeader, Text, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { fmtDay } from '@shared/utils/format'
import { listTimesheets, updateTimesheetStatus, type Timesheet } from '../../hrmsApi'

export default function SiteTimesheetsPage() {
  const toast = useToast()
  const [rev, setRev] = useState(0)
  const [statusFilter, setStatusFilter] = useState('')
  const [rejecting, setRejecting] = useState<Timesheet | null>(null)
  const [rejectNote, setRejectNote] = useState('')
  const [busy, setBusy] = useState(false)

  const res = useAsync(`hrms:site:timesheets:${statusFilter}:${rev}`, () =>
    listTimesheets(undefined, (statusFilter || undefined) as never),
  )

  const decide = async (
    row: Timesheet,
    status: 'approved' | 'rejected',
    rejectionNote?: string,
  ) => {
    setBusy(true)
    try {
      await updateTimesheetStatus(row.id, {
        status,
        ...(rejectionNote ? { rejection_note: rejectionNote } : {}),
      })
      toast(`Timesheet ${status}`)
      setRejecting(null)
      setRejectNote('')
      setRev((n) => n + 1)
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Site operations"
        title="Team timesheets"
        subtitle="Compare logged hours against attendance punches and approve or reject."
      />
      <div className="flex flex-wrap gap-2">
        {(['', 'submitted', 'approved', 'rejected'] as const).map((s) => (
          <Button
            key={s || 'all'}
            size="sm"
            variant={statusFilter === s ? 'primary' : 'outline'}
            onClick={() => setStatusFilter(s)}
          >
            {s ? s[0].toUpperCase() + s.slice(1) : 'All'}
          </Button>
        ))}
      </div>
      {res.error !== undefined ? (
        <p role="alert" className="text-body text-danger">
          {errorMessage(res.error)}
        </p>
      ) : !res.data ? (
        <p className="text-body text-foreground-muted">Loading timesheets…</p>
      ) : res.data.items.length === 0 ? (
        <EmptyState title="No timesheets in your site scope" />
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-line">
            {res.data.items.map((row) => {
              const logged = Number(row.regular_hours) + Number(row.overtime_hours)
              const att = row.attendance_hours != null ? Number(row.attendance_hours) : null
              const variance = att !== null ? logged - att : null
              return (
                <li
                  key={row.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div>
                    <p className="font-medium text-foreground-ink">
                      {row.employee_name} ({row.employee_code}) · {fmtDay(row.work_date)}
                    </p>
                    <p className="text-caption text-foreground-muted">
                      {row.task_category} · Logged: {logged.toFixed(2)}h ({row.regular_hours}h +{' '}
                      {row.overtime_hours}h OT)
                      {att !== null ? ` · Attendance: ${att.toFixed(2)}h` : ' · Attendance: —'}
                      {variance !== null && Math.abs(variance) > 0.5
                        ? ` · Variance: ${variance > 0 ? '+' : ''}${variance.toFixed(2)}h`
                        : ''}
                      {row.rejection_note ? ` · Note: ${row.rejection_note}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge
                      tone={
                        row.status === 'approved'
                          ? 'success'
                          : row.status === 'rejected'
                            ? 'danger'
                            : 'warning'
                      }
                    >
                      {row.status}
                    </Badge>
                    {row.status === 'submitted' && (
                      <>
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={busy}
                          onClick={() => void decide(row, 'approved')}
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          disabled={busy}
                          onClick={() => {
                            setRejecting(row)
                            setRejectNote('')
                          }}
                        >
                          Reject
                        </Button>
                      </>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </Card>
      )}
      <Modal
        open={rejecting !== null}
        onClose={() => setRejecting(null)}
        title="Reject timesheet"
        footer={
          <>
            <Button onClick={() => setRejecting(null)}>Cancel</Button>
            <Button
              variant="danger"
              disabled={busy || !rejectNote.trim()}
              onClick={() => rejecting && void decide(rejecting, 'rejected', rejectNote.trim())}
            >
              Reject
            </Button>
          </>
        }
      >
        <Text variant="body">Provide a reason for rejecting this timesheet entry.</Text>
        <Input
          className="mt-3"
          placeholder="Rejection reason"
          value={rejectNote}
          onChange={(e) => setRejectNote(e.target.value)}
        />
      </Modal>
    </div>
  )
}
