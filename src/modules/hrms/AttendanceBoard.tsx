import { useState } from 'react'
import { ClipboardCheck, Pencil, Plus } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  Checkbox,
  DataTable,
  Drawer,
  EmptyState,
  FormField,
  Input,
  SearchField,
  Segmented,
  StatTile,
  Textarea,
  useToast,
  type Column,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import {
  addManualAttendance,
  addManualAttendanceBulk,
  correctAttendance,
  loadDaily,
  loadRecords,
  loadWorkSites,
  SOURCE_LABEL,
  type AttendanceStatus,
  type DailyRow,
} from './api'
import { IdSelect, Problem } from './ui'
import { TableShimmer } from './TableShimmer'
import {
  ATTENDANCE_LABEL,
  ATTENDANCE_TONE,
  fromInputTime,
  hoursText,
  timeOf,
  todayIso,
  toInputTime,
  useDepartmentOptions,
  useEmployeeOptions,
  useRevision,
} from './helpers'

const MAX_BULK_ATTENDANCE = 200

/** Everyone employed on the day, marked present, working or absent; supervisors can enter or fix. */
export default function AttendanceBoard() {
  const canEdit = useCan('hrms:attendance')
  const [revision, bump] = useRevision()
  const [day, setDay] = useState(todayIso())
  const [status, setStatus] = useState<AttendanceStatus | ''>('')
  const [departmentId, setDepartmentId] = useState('')
  const [q, setQ] = useState('')
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<Set<string>>(new Set())
  const [entry, setEntry] = useState<DailyRow | 'new' | null>(null)
  const [bulkOpen, setBulkOpen] = useState(false)
  const departments = useDepartmentOptions()

  const board = useAsync(`hrms:daily:${day}:${status}:${departmentId}:${q}:${revision}`, () =>
    loadDaily(day, departmentId, status, q),
  )
  const data = board.data
  const summary = data?.summary
  const unmarkedRows = data?.items.filter((row) => !row.record_id) ?? []
  const selectedRows = unmarkedRows.filter((row) => selectedEmployeeIds.has(row.employee_id))
  const allUnmarkedSelected =
    unmarkedRows.length > 0 && unmarkedRows.every((row) => selectedEmployeeIds.has(row.employee_id))

  const selectionColumn: Column<DailyRow> = {
    id: 'select',
    headerLabel: 'Select unmarked',
    header: (
      <Checkbox
        aria-label={`Select unmarked (${unmarkedRows.length})`}
        title={`Select unmarked (${unmarkedRows.length})`}
        disabled={unmarkedRows.length === 0}
        checked={allUnmarkedSelected}
        onChange={(event) =>
          setSelectedEmployeeIds(
            event.target.checked
              ? new Set(unmarkedRows.map((row) => row.employee_id))
              : new Set(),
          )
        }
      />
    ),
    width: 48,
    render: (row) => (
      <Checkbox
        aria-label={`Select ${row.full_name} for bulk attendance`}
        checked={selectedEmployeeIds.has(row.employee_id)}
        disabled={Boolean(row.record_id)}
        onChange={(event) =>
          setSelectedEmployeeIds((current) => {
            const next = new Set(current)
            if (event.target.checked) next.add(row.employee_id)
            else next.delete(row.employee_id)
            return next
          })
        }
      />
    ),
  }

  const columns: Column<DailyRow>[] = [
    ...(canEdit ? [selectionColumn] : []),
    {
      id: 'name',
      header: 'Employee',
      width: 185,
      render: (r) => (
        <span>
          <span className="block text-subheading">{r.full_name}</span>
          <span className="block text-caption text-foreground-muted">
            {r.employee_code}
            {r.designation ? ` · ${r.designation}` : ''}
          </span>
        </span>
      ),
    },
    { id: 'dept', header: 'Department', width: 120, render: (r) => r.department_name ?? '—' },
    {
      id: 'status',
      header: 'Status',
      width: 88,
      render: (r) => <Badge tone={ATTENDANCE_TONE[r.status]}>{ATTENDANCE_LABEL[r.status]}</Badge>,
    },
    { id: 'in', header: 'In', width: 64, render: (r) => timeOf(r.check_in_at) },
    { id: 'out', header: 'Out', width: 64, render: (r) => timeOf(r.check_out_at) },
    { id: 'hours', header: 'Hours', width: 64, render: (r) => hoursText(r.hours) },
    {
      id: 'where',
      header: 'Where',
      width: 120,
      render: (r) =>
        r.source ? (
          <span>
            <span className="block">{r.work_site_name ?? '—'}</span>
            <span className="block text-caption text-foreground-muted">
              {SOURCE_LABEL[r.source]}
              {r.corrected ? ' · corrected' : ''}
            </span>
          </span>
        ) : (
          '—'
        ),
    },
    ...(canEdit
      ? [
          {
            id: 'edit',
            header: 'Actions',
            width: 96,
            render: (r: DailyRow) => (
              <Button
                size="sm"
                aria-label={`${r.record_id ? 'Correct attendance for' : 'Add attendance for'} ${
                  r.full_name
                }`}
                onClick={() => setEntry(r)}
              >
                {r.record_id ? <Pencil size={14} /> : <Plus size={14} />}
                <span className="ml-1.5">{r.record_id ? 'Correct' : 'Mark'}</span>
              </Button>
            ),
          },
        ]
      : []),
  ]

  return (
    <div className="flex flex-col gap-4">
      <div
        aria-label="Attendance totals"
        role="group"
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
      >
        <StatTile label="People" value={String(summary?.total ?? 0)} />
        <StatTile
          label="Present"
          value={String(summary?.present ?? 0)}
          color="var(--color-success)"
        />
        <StatTile
          label="Working now"
          value={String(summary?.working ?? 0)}
          color="var(--color-info)"
        />
        <StatTile label="Absent" value={String(summary?.absent ?? 0)} color="var(--color-danger)" />
        <StatTile label="Hours worked" value={`${Number(summary?.total_hours ?? 0)} h`} />
      </div>

      <Card className="overflow-hidden" padded={false}>
        <div className="flex flex-col gap-3 px-4 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Segmented
              label="Show"
              options={[
                { id: '' as const, label: 'Everyone' },
                { id: 'present' as const, label: 'Present' },
                { id: 'working' as const, label: 'Working' },
                { id: 'absent' as const, label: 'Absent' },
              ]}
              value={status}
              onChange={(nextStatus) => {
                setStatus(nextStatus)
                setSelectedEmployeeIds(new Set())
              }}
            />
            {canEdit && (
              <div className="flex flex-wrap items-center gap-2">
                {selectedRows.length > MAX_BULK_ATTENDANCE && (
                  <p role="alert" className="text-caption text-danger">
                    Select no more than {MAX_BULK_ATTENDANCE} employees at a time.
                  </p>
                )}
                <Button
                  disabled={selectedRows.length === 0 || selectedRows.length > MAX_BULK_ATTENDANCE}
                  onClick={() => setBulkOpen(true)}
                >
                  <ClipboardCheck size={15} className="mr-1.5" />
                  Bulk attendance{selectedRows.length > 0 ? ` (${selectedRows.length})` : ''}
                </Button>
                <Button variant="primary" onClick={() => setEntry('new')}>
                  <Plus size={15} className="mr-1.5" />
                  Add entry
                </Button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-end gap-3 border-t border-line/60 pt-3">
            <div className="min-w-[220px] flex-1">
              <FormField label="Search">
                <SearchField
                  aria-label="Search people"
                  placeholder="Search by name or code"
                  className="sm:w-full"
                  value={q}
                  onChange={(event) => {
                    setQ(event.target.value)
                    setSelectedEmployeeIds(new Set())
                  }}
                  onClear={() => {
                    setQ('')
                    setSelectedEmployeeIds(new Set())
                  }}
                />
              </FormField>
            </div>
            <div className="w-[155px]">
              <FormField label="Day">
                <Input
                  type="date"
                  value={day}
                  max={todayIso()}
                  onChange={(event) => {
                    if (!event.target.value) return
                    setDay(event.target.value)
                    setSelectedEmployeeIds(new Set())
                  }}
                />
              </FormField>
            </div>
            <div className="w-full sm:w-[190px]">
              <FormField label="Department">
                <IdSelect
                  label="Department"
                  value={departmentId}
                  onChange={(id) => {
                    setDepartmentId(id)
                    setSelectedEmployeeIds(new Set())
                  }}
                  options={departments}
                  empty="All departments"
                />
              </FormField>
            </div>
          </div>
        </div>

        {board.error !== undefined && (
          <div className="border-t border-line px-4 py-3">
            <Problem>{errorMessage(board.error)}</Problem>
          </div>
        )}
        {board.loading && !data ? (
          <div className="border-t border-line p-3">
            <TableShimmer
              label="Loading attendance"
              rows={5}
              columns={[
                ...(canEdit
                  ? [{ id: 'select', header: 'Select', width: 52, variant: 'icon' as const }]
                  : []),
                { id: 'name', header: 'Employee', width: 185, variant: 'double' },
                { id: 'dept', header: 'Department', width: 120 },
                { id: 'status', header: 'Status', width: 88, variant: 'pill' },
                { id: 'in', header: 'In', width: 64 },
                { id: 'out', header: 'Out', width: 64 },
                { id: 'hours', header: 'Hours', width: 64 },
                { id: 'where', header: 'Where', width: 120, variant: 'double' },
                ...(canEdit
                  ? [{ id: 'edit', header: 'Actions', width: 96, variant: 'pill' as const }]
                  : []),
              ]}
            />
          </div>
        ) : data && data.items.length === 0 && board.error === undefined ? (
          <div className="border-t border-line p-4">
            <EmptyState
              icon={<ClipboardCheck size={28} />}
              title="No one to show"
              description="No employee was on the payroll on this day, or the filters match no one."
            />
          </div>
        ) : (
          <DataTable
            embedded
            columns={columns}
            rows={data?.items ?? []}
            rowKey={(r) => r.employee_id}
          />
        )}
      </Card>

      {bulkOpen && (
        <BulkAttendanceDrawer
          employees={selectedRows}
          day={day}
          onClose={() => setBulkOpen(false)}
          onDone={() => {
            setSelectedEmployeeIds(new Set())
            bump()
          }}
        />
      )}
      {entry && (
        <EntryDrawer
          key={entry === 'new' ? 'new' : entry.employee_id}
          row={entry === 'new' ? null : entry}
          day={day}
          onClose={() => setEntry(null)}
          onDone={() => {
            setSelectedEmployeeIds(new Set())
            bump()
          }}
        />
      )}
    </div>
  )
}

function BulkAttendanceDrawer({
  employees,
  day,
  onClose,
  onDone,
}: {
  employees: DailyRow[]
  day: string
  onClose: () => void
  onDone: () => void
}) {
  const toast = useToast()
  const sites = useAsync('hrms:sites:pick', loadWorkSites)
  const [siteId, setSiteId] = useState('')
  const [checkIn, setCheckIn] = useState(`${day}T09:00`)
  const [checkOut, setCheckOut] = useState('')
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const valid =
    employees.length > 0 &&
    reason.trim().length >= 3 &&
    checkIn !== '' &&
    (checkOut === '' || checkOut >= checkIn)
  const countLabel = `${employees.length} ${employees.length === 1 ? 'employee' : 'employees'}`

  const save = async () => {
    setSaving(true)
    setError(undefined)
    try {
      await addManualAttendanceBulk({
        employee_ids: employees.map((employee) => employee.employee_id),
        ...(siteId ? { work_site_id: siteId } : {}),
        check_in_at: fromInputTime(checkIn),
        ...(checkOut ? { check_out_at: fromInputTime(checkOut) } : {}),
        reason: reason.trim(),
      })
      toast(`Attendance added for ${countLabel}`)
      onDone()
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={`Bulk attendance for ${countLabel}`}
      subtitle="This marks the selected employees present. Existing records are not changed."
      closeOnBackdrop={!saving}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!valid || saving} onClick={save}>
            {saving ? 'Saving…' : `Save for ${countLabel}`}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {error && <Problem>{error}</Problem>}
        {sites.error !== undefined && <Problem>{errorMessage(sites.error)}</Problem>}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-label font-medium text-foreground-ink">Selected employees</p>
            <span className="text-caption text-foreground-muted">
              {employees.length} {employees.length === 1 ? 'person' : 'people'}
            </span>
          </div>
          <div className="thin-scroll flex max-h-[140px] flex-wrap gap-1.5 overflow-y-auto rounded-control border border-line bg-canvas p-2.5">
            {employees.map((employee) => (
              <span
                key={employee.employee_id}
                className="inline-flex items-center gap-1.5 rounded-control border border-line bg-surface px-2.5 py-1 text-caption font-medium text-foreground-ink"
              >
                <span>{employee.full_name}</span>
                <span className="text-foreground-muted">{employee.employee_code}</span>
              </span>
            ))}
          </div>
        </div>
        <FormField label="Site">
          <IdSelect
            label="Site"
            value={siteId}
            onChange={setSiteId}
            options={(sites.data ?? []).map((site) => ({
              id: site.id,
              label: `${site.name} · ${site.project_name}`,
            }))}
            empty="No site"
          />
        </FormField>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Check-in" required>
            <Input
              type="datetime-local"
              value={checkIn}
              onChange={(event) => setCheckIn(event.target.value)}
            />
          </FormField>
          <FormField
            label="Check-out"
            error={checkOut !== '' && checkOut < checkIn ? 'Before the check-in' : undefined}
          >
            <Input
              type="datetime-local"
              value={checkOut}
              onChange={(event) => setCheckOut(event.target.value)}
            />
          </FormField>
        </div>
        <FormField label="Reason" required>
          <Textarea
            value={reason}
            maxLength={500}
            placeholder="Phone unavailable, QR scan missed…"
            onChange={(event) => setReason(event.target.value)}
          />
        </FormField>
      </div>
    </Drawer>
  )
}

/**
 * A supervisor adds a day for someone (a forgotten scan, a worker with no phone), or fixes a time.
 * Either way a reason is required and stays on the record.
 */
function EntryDrawer({
  row,
  day,
  onClose,
  onDone,
}: {
  row: DailyRow | null
  day: string
  onClose: () => void
  onDone: () => void
}) {
  const toast = useToast()
  const people = useEmployeeOptions()
  const sites = useAsync('hrms:sites:pick', loadWorkSites)
  const existing = useAsync(`hrms:records:${row?.employee_id ?? 'none'}:${day}`, () =>
    row?.record_id ? loadRecords(day, row.employee_id) : Promise.resolve(null),
  )
  const records = existing.data?.items ?? []
  const [recordId, setRecordId] = useState('')
  const chosen = records.find((r) => r.id === recordId) ?? records[0]
  const correcting = Boolean(row?.record_id)

  const [employeeId, setEmployeeId] = useState(row?.employee_id ?? '')
  const [siteId, setSiteId] = useState('')
  const [checkIn, setCheckIn] = useState(`${day}T09:00`)
  const [checkOut, setCheckOut] = useState('')
  const [edited, setEdited] = useState<string>()
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()

  // When correcting, start from the record on show; typing replaces it.
  const shownIn = edited === undefined && chosen ? toInputTime(chosen.check_in_at) : checkIn
  const shownOut =
    edited === undefined && chosen?.check_out_at ? toInputTime(chosen.check_out_at) : checkOut
  const valid =
    reason.trim().length >= 3 &&
    shownIn !== '' &&
    (!correcting ? employeeId !== '' : Boolean(chosen)) &&
    (shownOut === '' || shownOut >= shownIn)

  const save = async () => {
    setSaving(true)
    setError(undefined)
    try {
      if (correcting && chosen) {
        await correctAttendance(chosen.id, {
          check_in_at: fromInputTime(shownIn),
          ...(shownOut ? { check_out_at: fromInputTime(shownOut) } : {}),
          reason: reason.trim(),
        })
      } else {
        await addManualAttendance({
          employee_id: employeeId,
          ...(siteId ? { work_site_id: siteId } : {}),
          check_in_at: fromInputTime(shownIn),
          ...(shownOut ? { check_out_at: fromInputTime(shownOut) } : {}),
          reason: reason.trim(),
        })
      }
      toast(correcting ? 'Attendance corrected' : 'Attendance added')
      onDone()
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={correcting ? `Correct ${row?.full_name}` : 'Add attendance'}
      subtitle={correcting ? 'The reason stays on the record.' : 'For someone who did not scan.'}
      closeOnBackdrop={!saving}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!valid || saving} onClick={save}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {error && <Problem>{error}</Problem>}
        {existing.error !== undefined && <Problem>{errorMessage(existing.error)}</Problem>}
        {!correcting && (
          <>
            {row ? (
              <FormField label="Employee" required>
                <p className="text-sm font-medium">
                  {row.full_name}
                  <span className="ml-2 text-foreground-muted">{row.employee_code}</span>
                </p>
              </FormField>
            ) : (
              <FormField label="Employee" required>
                <IdSelect
                  label="Employee"
                  value={employeeId}
                  onChange={setEmployeeId}
                  options={people}
                  empty="Choose a person"
                />
              </FormField>
            )}
            <FormField label="Site">
              <IdSelect
                label="Site"
                value={siteId}
                onChange={setSiteId}
                options={(sites.data ?? []).map((s) => ({
                  id: s.id,
                  label: `${s.name} · ${s.project_name}`,
                }))}
                empty="No site"
              />
            </FormField>
          </>
        )}
        {correcting && records.length > 1 && (
          <FormField label="Which stretch of work">
            <IdSelect
              label="Which stretch of work"
              value={chosen?.id ?? ''}
              onChange={(id) => {
                setRecordId(id)
                setEdited(undefined)
              }}
              options={records.map((r) => ({
                id: r.id,
                label: `${timeOf(r.check_in_at)} to ${timeOf(r.check_out_at)}`,
              }))}
            />
          </FormField>
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Check-in" required>
            <Input
              type="datetime-local"
              value={shownIn}
              onChange={(e) => {
                setEdited('yes')
                setCheckIn(e.target.value)
                if (edited === undefined) setCheckOut(shownOut)
              }}
            />
          </FormField>
          <FormField
            label="Check-out"
            error={shownOut !== '' && shownOut < shownIn ? 'Before the check-in' : undefined}
          >
            <Input
              type="datetime-local"
              value={shownOut}
              onChange={(e) => {
                setEdited('yes')
                setCheckOut(e.target.value)
                if (edited === undefined) setCheckIn(shownIn)
              }}
            />
          </FormField>
        </div>
        <FormField label="Reason" required>
          <Textarea
            value={reason}
            maxLength={500}
            placeholder="Forgot to scan, phone dead, left early…"
            onChange={(e) => setReason(e.target.value)}
          />
        </FormField>
      </div>
    </Drawer>
  )
}
