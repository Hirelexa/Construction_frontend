import { useState } from 'react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Button, Card, Input, Text, useToast } from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import { decideOvertime, loadOvertime, type OvertimeRow } from './portals/site/api'
import { localDate } from './portals/site/today'

const daysAgo = (days: number) => {
  const date = new Date()
  date.setDate(date.getDate() - days)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/** Overtime above the daily threshold waits here for HR. Rejecting removes the extra hours. */
export default function OvertimeApprovals() {
  const toast = useToast()
  const [revision, setRevision] = useState(0)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [rejecting, setRejecting] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const pending = useAsync(`hrms:overtime:pending:${revision}`, () =>
    loadOvertime(daysAgo(60), localDate(), 'pending_hr'),
  )

  if (pending.error !== undefined || !pending.data || pending.data.items.length === 0) return null

  const decide = async (row: OvertimeRow, approve: boolean) => {
    setBusyId(row.id)
    try {
      await decideOvertime(row.id, { approve, note: approve ? null : note.trim() })
      setRejecting(null)
      setNote('')
      setRevision((n) => n + 1)
      toast(approve ? 'Overtime approved.' : 'Overtime rejected. The hours were removed.')
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <Card padded={false}>
      <div className="px-4 py-3">
        <Text as="h2" variant="subheading">
          Overtime waiting for approval
        </Text>
        <Text variant="caption" tone="muted">
          Above {pending.data.hr_threshold_hours} hours in a day. A muster roll cannot be verified
          until these are decided.
        </Text>
      </div>
      <ul className="divide-y divide-line border-t border-line">
        {pending.data.items.map((row) => (
          <li key={row.id} className="px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                {row.worker_name} · {row.worker_code} · {row.overtime_hours} h
                <Text variant="caption" tone="muted">
                  {fmtDayYear(row.work_date)} · {row.contractor_name} · {row.work_order_no}
                </Text>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="primary"
                  disabled={busyId === row.id}
                  onClick={() => decide(row, true)}
                >
                  Approve
                </Button>
                <Button size="sm" disabled={busyId === row.id} onClick={() => setRejecting(row.id)}>
                  Reject
                </Button>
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
                  aria-label="Reason for rejecting the overtime"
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
                  Keep it
                </Button>
              </form>
            )}
          </li>
        ))}
      </ul>
    </Card>
  )
}
