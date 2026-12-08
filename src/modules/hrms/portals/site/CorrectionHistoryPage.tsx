import { useState, type FormEvent } from 'react'
import { useAsync } from '@shared/api/useAsync'
import { errorMessage } from '@shared/api/client'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FormField,
  Input,
  PageHeader,
  Text,
  Textarea,
  useToast,
} from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import {
  loadSiteAttendance,
  loadSiteAttendanceChanges,
  loadSiteScope,
  updateSiteAttendance,
  type SiteAttendance,
} from './api'

const localDate = () => {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const toLocalInput = (value: string | null) => {
  if (!value) return ''
  const date = new Date(value)
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  return date.toISOString().slice(0, 16)
}

export default function CorrectionHistoryPage() {
  const [revision, setRevision] = useState(0)
  const [workDate, setWorkDate] = useState(localDate)
  const [attendanceId, setAttendanceId] = useState('')

  const scope = useAsync('hrms:site:scope', loadSiteScope)
  const attendance = useAsync(
    `hrms:site:corrections:attendance:${revision}:${workDate}`,
    () => loadSiteAttendance(workDate),
  )
  const records = attendance.data?.items ?? []
  const selectedId = records.some((record) => record.id === attendanceId)
    ? attendanceId
    : records[0]?.id ?? ''
  const selected = records.find((record) => record.id === selectedId)
  const history = useAsync(
    `hrms:site:attendance-changes:${revision}:${selectedId}`,
    () => loadSiteAttendanceChanges(selectedId),
    { enabled: Boolean(selectedId) },
  )

  if (scope.error !== undefined) return <ErrorState error={scope.error} />
  if (!scope.data) return <p className="text-body text-foreground-muted">Loading site access…</p>
  if (attendance.error !== undefined) return <ErrorState error={attendance.error} />
  if (attendance.loading || !attendance.data) {
    return <p className="text-body text-foreground-muted">Loading attendance records…</p>
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Site operations"
        title="Corrections & history"
        subtitle="Only recorded attendance can be edited directly. Submitted attendance requires an HR-approved correction."
      />
      <Card>
        <div className="grid gap-3 md:grid-cols-2">
          <FormField label="Attendance date">
            <Input
              type="date"
              value={workDate}
              onChange={(event) => {
                setWorkDate(event.target.value)
                setAttendanceId('')
              }}
            />
          </FormField>
          {records.length > 0 && (
            <FormField label="Worker record">
              <select
                className="input"
                value={selectedId}
                onChange={(event) => setAttendanceId(event.target.value)}
              >
                {records.map((record) => (
                  <option key={record.id} value={record.id}>
                    {record.attendance_code} · {record.worker_id} · {record.status}
                  </option>
                ))}
              </select>
            </FormField>
          )}
        </div>
      </Card>

      {!selected ? (
        <EmptyState title="No attendance records for this date" />
      ) : (
        <>
          <Card>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <Text as="h2" variant="subheading">Edit attendance</Text>
                <Text variant="caption" tone="muted">
                  {fmtDayYear(selected.work_date)} · {selected.attendance_code}
                </Text>
              </div>
              <Badge tone={selected.state === 'recorded' ? 'info' : 'warning'}>
                {selected.state.replaceAll('_', ' ')}
              </Badge>
            </div>
            {selected.state !== 'recorded' && (
              <p role="status" className="mb-3 text-caption text-foreground-muted">
                This record is submitted or locked. Raise a correction request through the HR workflow.
              </p>
            )}
            <CorrectionEditor
              key={`${selected.id}:${revision}`}
              selected={selected}
              onSaved={() => setRevision((value) => value + 1)}
            />
          </Card>
          <Card>
            <Text as="h2" variant="subheading">Change history</Text>
            {history.error !== undefined ? (
              <ErrorState error={history.error} />
            ) : history.loading || !history.data ? (
              <p className="mt-3 text-caption text-foreground-muted">Loading history…</p>
            ) : history.data.length === 0 ? (
              <p className="mt-3 text-caption text-foreground-muted">No changes recorded.</p>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {history.data.map((change) => (
                  <li key={change.id} className="py-3">
                    <Text as="p" variant="body">
                      {change.field.replaceAll('_', ' ')}: {change.previous_value ?? '—'} →{' '}
                      {change.new_value ?? '—'}
                    </Text>
                    <Text variant="caption" tone="muted">
                      {change.reason} · {new Date(change.changed_at).toLocaleString()}
                    </Text>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  )
}

type CorrectionDraft = {
  status: SiteAttendance['status']
  checkIn: string
  checkOut: string
  breakMinutes: string
  overtimeHours: string
  remarks: string
  reason: string
}

function CorrectionEditor({
  selected,
  onSaved,
}: {
  selected: SiteAttendance
  onSaved: () => void
}) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState<CorrectionDraft>(() => ({
    status: selected.status,
    checkIn: toLocalInput(selected.check_in_at),
    checkOut: toLocalInput(selected.check_out_at),
    breakMinutes: String(selected.break_minutes ?? 0),
    overtimeHours: selected.overtime_hours,
    remarks: selected.remarks ?? '',
    reason: '',
  }))

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!draft.reason.trim()) return
    setBusy(true)
    try {
      await updateSiteAttendance(selected.id, {
        status: draft.status,
        check_in_at:
          draft.status === 'absent' ? null : new Date(draft.checkIn).toISOString(),
        check_out_at:
          draft.status === 'absent' ? null : new Date(draft.checkOut).toISOString(),
        break_minutes: Number(draft.breakMinutes),
        overtime_hours: draft.status === 'absent' ? '0' : draft.overtimeHours || '0',
        remarks: draft.remarks.trim() || null,
        reason: draft.reason.trim(),
      })
      toast('Attendance updated and change history recorded.')
      onSaved()
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const disabled = busy || selected.state !== 'recorded'
  return (
    <form className="grid gap-3 md:grid-cols-2" onSubmit={submit}>
      <FormField label="Attendance status">
        <select
          className="input"
          value={draft.status}
          onChange={(event) =>
            setDraft((current) => ({ ...current, status: event.target.value as SiteAttendance['status'] }))
          }
          disabled={disabled}
        >
          <option value="present">Present</option>
          <option value="half_day">Half day</option>
          <option value="absent">Absent</option>
        </select>
      </FormField>
      {draft.status !== 'absent' && (
        <>
          <FormField label="Check in">
            <Input
              type="datetime-local"
              value={draft.checkIn}
              onChange={(event) => setDraft((current) => ({ ...current, checkIn: event.target.value }))}
              required
              disabled={disabled}
            />
          </FormField>
          <FormField label="Check out">
            <Input
              type="datetime-local"
              value={draft.checkOut}
              onChange={(event) => setDraft((current) => ({ ...current, checkOut: event.target.value }))}
              required
              disabled={disabled}
            />
          </FormField>
          <FormField label="Break (minutes)">
            <Input
              type="number"
              min="0"
              max="240"
              value={draft.breakMinutes}
              onChange={(event) =>
                setDraft((current) => ({ ...current, breakMinutes: event.target.value }))
              }
              required
              disabled={disabled}
            />
          </FormField>
          <FormField label="Overtime (hours)">
            <Input
              type="number"
              min="0"
              max="24"
              step="0.25"
              value={draft.overtimeHours}
              onChange={(event) =>
                setDraft((current) => ({ ...current, overtimeHours: event.target.value }))
              }
              required
              disabled={disabled}
            />
          </FormField>
        </>
      )}
      <FormField label="Remarks">
        <Textarea
          value={draft.remarks}
          onChange={(event) => setDraft((current) => ({ ...current, remarks: event.target.value }))}
          maxLength={500}
          disabled={disabled}
        />
      </FormField>
      <FormField label="Reason for change">
        <Textarea
          value={draft.reason}
          onChange={(event) => setDraft((current) => ({ ...current, reason: event.target.value }))}
          required
          maxLength={500}
          disabled={disabled}
        />
      </FormField>
      <div>
        <Button type="submit" disabled={disabled}>
          {busy ? 'Saving…' : 'Save correction'}
        </Button>
      </div>
    </form>
  )
}

function ErrorState({ error }: { error: unknown }) {
  return (
    <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger">
      {errorMessage(error)}
    </p>
  )
}
