import { useState, type FormEvent } from 'react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  PageHeader,
  Text,
  useToast,
  type BadgeTone,
} from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import { loadOvertime, setOvertime, type OvertimeRow } from './api'
import { localDate } from './today'
import { ListShimmer } from '../../TableShimmer'

const TONE: Record<OvertimeRow['overtime_state'], BadgeTone> = {
  none: 'neutral',
  approved: 'success',
  pending_hr: 'warning',
  verified: 'success',
}
const LABEL: Record<OvertimeRow['overtime_state'], string> = {
  none: 'None',
  approved: 'Counted',
  pending_hr: 'Waiting for HR',
  verified: 'HR verified',
}

const monthStart = () => `${localDate().slice(0, 8)}01`

/**
 * Overtime recorded this month. Up to the threshold the site manager's word counts; above it, HR
 * must approve. The work order's daily limit is a hard cap. Only a day not yet submitted can change.
 */
export default function SiteOvertime() {
  const toast = useToast()
  const canApproveOvertime = useCan('hrms:overtime_approve')
  const canRecordAttendance = useCan('hrms:attendance_record')
  const canRecord = canApproveOvertime || canRecordAttendance
  const [from, setFrom] = useState(monthStart)
  const [to, setTo] = useState(localDate)
  const [revision, setRevision] = useState(0)
  const [editing, setEditing] = useState<string | null>(null)
  const [hours, setHours] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const register = useAsync(`hrms:site:overtime:${from}:${to}:${revision}`, () =>
    loadOvertime(from, to),
  )

  const save = async (event: FormEvent, row: OvertimeRow) => {
    event.preventDefault()
    setBusy(true)
    try {
      await setOvertime(row.id, { overtime_hours: hours, reason })
      setEditing(null)
      setRevision((n) => n + 1)
      toast('Overtime saved.')
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Site operations"
        title="Overtime register"
        subtitle={
          register.data
            ? `Overtime up to ${register.data.hr_threshold_hours} hours a day counts at once; more waits for HR.`
            : 'Overtime recorded for your workers.'
        }
      />
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-caption text-foreground-muted">
          From
          <Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="text-caption text-foreground-muted">
          To
          <Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </label>
        {register.data && (
          <Text variant="caption" tone="muted">
            {register.data.total_hours} hours in total · {register.data.pending_hr} waiting for HR
          </Text>
        )}
      </div>
      {register.error !== undefined ? (
        <p
          role="alert"
          className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
        >
          {errorMessage(register.error)}
        </p>
      ) : !register.data ? (
        <ListShimmer label="Loading overtime" rows={4} />
      ) : register.data.items.length === 0 ? (
        <EmptyState
          title="No overtime in this period"
          description="Overtime you record on a worker's day appears here."
        />
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-line">
            {register.data.items.map((row) => (
              <li key={row.id} className="px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div>
                      {row.worker_name} · {row.worker_code}
                    </div>
                    <Text variant="caption" tone="muted">
                      {fmtDayYear(row.work_date)} · {row.contractor_name} · {row.work_order_no}
                      {row.max_per_day ? ` · limit ${row.max_per_day} h/day` : ''}
                    </Text>
                  </div>
                  <div className="flex items-center gap-3">
                    <span>{row.overtime_hours} h</span>
                    <Badge tone={TONE[row.overtime_state]}>{LABEL[row.overtime_state]}</Badge>
                    {canRecord && row.state === 'recorded' && (
                      <Button
                        size="sm"
                        onClick={() => {
                          setEditing(row.id)
                          setHours(row.overtime_hours)
                          setReason('')
                        }}
                      >
                        Change
                      </Button>
                    )}
                  </div>
                </div>
                {editing === row.id && (
                  <form
                    className="mt-2 flex flex-wrap items-center gap-2"
                    onSubmit={(event) => void save(event, row)}
                  >
                    <Input
                      aria-label="Overtime hours"
                      type="number"
                      min="0"
                      max="24"
                      step="0.25"
                      value={hours}
                      onChange={(e) => setHours(e.target.value)}
                      required
                      className="w-[110px]"
                    />
                    <Input
                      aria-label="Reason for the change"
                      placeholder="Why is it changing?"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      minLength={3}
                      maxLength={500}
                      required
                      className="max-w-[360px]"
                    />
                    <Button type="submit" variant="primary" size="sm" disabled={busy}>
                      Save
                    </Button>
                    <Button type="button" size="sm" onClick={() => setEditing(null)}>
                      Cancel
                    </Button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
