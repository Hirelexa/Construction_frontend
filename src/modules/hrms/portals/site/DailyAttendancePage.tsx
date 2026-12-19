import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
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
  createSiteAttendance,
  loadSiteAttendance,
  loadSiteAttendanceOptions,
  loadSiteScope,
  type SiteAttendanceCreate,
} from './api'
import { ListShimmer, PageShimmer, PanelShimmer } from '../../TableShimmer'

const localDate = () => {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const localTime = (hour: number, minute: number) =>
  `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`

export default function DailyAttendancePage() {
  const toast = useToast()
  const [revision, setRevision] = useState(0)
  const [projectId, setProjectId] = useState('')
  const [workSiteId, setWorkSiteId] = useState('')
  const [workDate, setWorkDate] = useState(localDate)
  const [workerId, setWorkerId] = useState('')
  const [shiftId, setShiftId] = useState('')
  const [status, setStatus] = useState<SiteAttendanceCreate['status']>('present')
  const [checkIn, setCheckIn] = useState(`${localDate()}T${localTime(8, 0)}`)
  const [checkOut, setCheckOut] = useState(`${localDate()}T${localTime(17, 0)}`)
  const [breakMinutes, setBreakMinutes] = useState('30')
  const [overtimeHours, setOvertimeHours] = useState('0')
  const [locationId, setLocationId] = useState('')
  const [activityId, setActivityId] = useState('')
  const [activityFilterId, setActivityFilterId] = useState('')
  const [remarks, setRemarks] = useState('')
  const [busy, setBusy] = useState(false)

  const scope = useAsync('hrms:site:scope', loadSiteScope)
  const assignments = scope.data?.assignments ?? []
  const projects = [
    ...new Map(assignments.map((assignment) => [assignment.project_id, assignment])).values(),
  ]
  const selectedProjectId = projectId || projects[0]?.project_id || ''
  const specificAssignment = assignments.find(
    (assignment) => assignment.project_id === selectedProjectId && assignment.site_id,
  )
  const selectedSiteId = workSiteId || specificAssignment?.site_id || ''
  const optionsKey = `hrms:site:attendance-options:${selectedProjectId}:${workDate}:${selectedSiteId}`
  const options = useAsync(
    optionsKey,
    () => loadSiteAttendanceOptions(selectedProjectId, workDate, selectedSiteId || undefined),
    { enabled: Boolean(selectedProjectId) },
  )
  const attendanceKey = `hrms:site:attendance:${revision}:${selectedProjectId}:${selectedSiteId}:${workDate}`
  const attendance = useAsync(
    attendanceKey,
    () => loadSiteAttendance(workDate, selectedProjectId, selectedSiteId || undefined),
    { enabled: Boolean(selectedProjectId) },
  )
  const workers = options.data?.workers ?? []
  const filteredWorkers = activityFilterId
    ? workers.filter((worker) => worker.default_activity_id === activityFilterId)
    : workers
  const selectedWorker = workers.find((worker) => worker.worker_id === workerId)
  const selectedShiftId = shiftId || selectedWorker?.shift_id || ''

  if (scope.error !== undefined) return <ErrorState error={scope.error} />
  if (!scope.data) return <PageShimmer label="Loading site access" header variant="form" rows={4} />
  if (assignments.length === 0) {
    return (
      <EmptyState
        title="No active site assignments"
        description="Ask HR to assign you to a project or site before recording attendance."
      />
    )
  }
  if (options.error !== undefined) return <ErrorState error={options.error} />

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedWorker || !selectedShiftId || !selectedSiteId) return
    setBusy(true)
    try {
      await createSiteAttendance({
        client_ref: crypto.randomUUID(),
        work_date: workDate,
        project_id: selectedProjectId,
        work_site_id: selectedSiteId,
        location_id: locationId || null,
        activity_id: activityId || null,
        contractor_id: selectedWorker.contractor_id,
        work_order_id: selectedWorker.work_order_id,
        worker_id: selectedWorker.worker_id,
        shift_id: selectedShiftId,
        status,
        check_in_at: status === 'absent' ? null : new Date(checkIn).toISOString(),
        check_out_at: status === 'absent' ? null : new Date(checkOut).toISOString(),
        break_minutes: Number(breakMinutes),
        overtime_hours: status === 'absent' ? '0' : overtimeHours || '0',
        remarks: remarks.trim() || null,
      })
      setWorkerId('')
      setRemarks('')
      setRevision((value) => value + 1)
      toast('Attendance recorded.')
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
        title="Daily attendance"
        subtitle="Record attendance for workers actively allocated to your assigned sites."
      />
      <Card>
        <form className="grid gap-3 md:grid-cols-2" onSubmit={submit}>
          <FormField label="Project">
            <select
              className="input"
              value={selectedProjectId}
              onChange={(event) => {
                setProjectId(event.target.value)
                setWorkSiteId('')
                setWorkerId('')
                setShiftId('')
              }}
              required
            >
              {projects.map((project) => (
                <option key={project.project_id} value={project.project_id}>
                  {project.project_code} · {project.project_name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Work date">
            <Input
              type="date"
              value={workDate}
              onChange={(event) => {
                setWorkDate(event.target.value)
                setCheckIn(`${event.target.value}T${checkIn.slice(11, 16)}`)
                setCheckOut(`${event.target.value}T${checkOut.slice(11, 16)}`)
                setWorkerId('')
                setShiftId('')
              }}
              required
            />
          </FormField>
          {options.loading || !options.data ? (
            <div className="md:col-span-2">
              <PanelShimmer label="Loading attendance options" lines={2} bordered={false} />
            </div>
          ) : (
            <>
              <FormField label="Site">
                <select
                  className="input"
                  value={selectedSiteId}
                  onChange={(event) => {
                    setWorkSiteId(event.target.value)
                    setWorkerId('')
                    setShiftId('')
                  }}
                  required
                >
                  <option value="">Select a site</option>
                  {options.data.sites.map((site) => (
                    <option key={site.id} value={site.id}>
                      {site.name}
                    </option>
                  ))}
                </select>
              </FormField>
              {options.data.activities.length > 0 && (
                <FormField label="Filter workers by default activity">
                  <select
                    className="input"
                    value={activityFilterId}
                    onChange={(event) => {
                      setActivityFilterId(event.target.value)
                      setWorkerId('')
                      setShiftId('')
                    }}
                  >
                    <option value="">All activities ({workers.length})</option>
                    {options.data.activities.map((activity) => (
                      <option key={activity.id} value={activity.id}>
                        {activity.code} · {activity.name}
                      </option>
                    ))}
                  </select>
                </FormField>
              )}
              <FormField label="Worker">
                <select
                  className="input"
                  value={workerId}
                  onChange={(event) => {
                    const worker = options.data?.workers.find(
                      (item) => item.worker_id === event.target.value,
                    )
                    setWorkerId(event.target.value)
                    setShiftId(worker?.shift_id ?? '')
                    setLocationId(worker?.default_location_id ?? '')
                    setActivityId(worker?.default_activity_id ?? '')
                  }}
                  required
                  disabled={!selectedSiteId}
                >
                  <option value="">Select an allocated worker</option>
                  {filteredWorkers.map((worker) => (
                    <option key={worker.worker_id} value={worker.worker_id}>
                      {worker.full_name} · {worker.trade_name} · {worker.contractor_name}
                      {worker.default_activity_name ? ` · ${worker.default_activity_name}` : ''}
                    </option>
                  ))}
                </select>
              </FormField>
              {selectedWorker && (
                <div className="rounded-control bg-canvas p-3 md:col-span-2">
                  <Text as="p" variant="caption" tone="muted">
                    {selectedWorker.worker_code} · {selectedWorker.trade_name} ·{' '}
                    {selectedWorker.skill_level}
                  </Text>
                  <Text as="p" variant="body">
                    {selectedWorker.contractor_name} · Work order {selectedWorker.work_order_no}
                  </Text>
                  {(selectedWorker.default_activity_name ||
                    selectedWorker.default_location_label) && (
                    <Text as="p" variant="caption" tone="muted">
                      Default allocation:{' '}
                      {selectedWorker.default_activity_name ?? 'No default activity'}
                      {selectedWorker.default_location_label
                        ? ` · ${selectedWorker.default_location_label}`
                        : ''}
                    </Text>
                  )}
                </div>
              )}
              <FormField label="Shift">
                <select
                  className="input"
                  value={selectedShiftId}
                  onChange={(event) => {
                    const shift = options.data?.shifts.find(
                      (item) => item.id === event.target.value,
                    )
                    setShiftId(event.target.value)
                    if (shift) setBreakMinutes(String(shift.break_minutes))
                  }}
                  required
                  disabled={!selectedWorker || Boolean(selectedWorker.shift_id)}
                >
                  <option value="">Select a shift</option>
                  {options.data.shifts.map((shift) => (
                    <option key={shift.id} value={shift.id}>
                      {shift.name} · {shift.start_time}–{shift.end_time}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Attendance status">
                <select
                  className="input"
                  value={status}
                  onChange={(event) =>
                    setStatus(event.target.value as SiteAttendanceCreate['status'])
                  }
                >
                  <option value="present">Present</option>
                  <option value="half_day">Half day</option>
                  <option value="absent">Absent</option>
                </select>
              </FormField>
              {status !== 'absent' && (
                <>
                  <FormField label="Check in">
                    <Input
                      type="datetime-local"
                      value={checkIn}
                      onChange={(event) => setCheckIn(event.target.value)}
                      required
                    />
                  </FormField>
                  <FormField label="Check out">
                    <Input
                      type="datetime-local"
                      value={checkOut}
                      onChange={(event) => setCheckOut(event.target.value)}
                      required
                    />
                  </FormField>
                  <FormField label="Break (minutes)">
                    <Input
                      type="number"
                      min="0"
                      max="240"
                      value={breakMinutes}
                      onChange={(event) => setBreakMinutes(event.target.value)}
                      required
                    />
                  </FormField>
                  <FormField label="Overtime (hours)">
                    <Input
                      type="number"
                      min="0"
                      max="24"
                      step="0.25"
                      value={overtimeHours}
                      onChange={(event) => setOvertimeHours(event.target.value)}
                      required
                    />
                  </FormField>
                </>
              )}
              {options.data.locations.length > 0 && (
                <FormField label="Tower / floor / zone">
                  <select
                    className="input"
                    value={locationId}
                    onChange={(event) => setLocationId(event.target.value)}
                  >
                    <option value="">No location detail</option>
                    {options.data.locations.map((location) => (
                      <option key={location.id} value={location.id}>
                        {location.label}
                      </option>
                    ))}
                  </select>
                </FormField>
              )}
              {options.data.activities.length > 0 && (
                <FormField label="WBS activity">
                  <select
                    className="input"
                    value={activityId}
                    onChange={(event) => setActivityId(event.target.value)}
                  >
                    <option value="">No activity</option>
                    {options.data.activities.map((activity) => (
                      <option key={activity.id} value={activity.id}>
                        {activity.code} · {activity.name}
                      </option>
                    ))}
                  </select>
                </FormField>
              )}
              <FormField label="Remarks">
                <Textarea
                  value={remarks}
                  onChange={(event) => setRemarks(event.target.value)}
                  maxLength={500}
                />
              </FormField>
              <div className="md:col-span-2">
                <Button
                  type="submit"
                  disabled={
                    busy ||
                    !selectedWorker ||
                    !selectedShiftId ||
                    !selectedSiteId ||
                    options.data.workers.length === 0
                  }
                >
                  {busy ? 'Recording…' : 'Record attendance'}
                </Button>
              </div>
            </>
          )}
        </form>
      </Card>

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <Text as="h2" variant="subheading">
            Recorded for {fmtDayYear(workDate)}
          </Text>
          <Link className="text-caption text-brand underline" to="/hrms/site/home">
            Site overview
          </Link>
        </div>
        {attendance.error !== undefined ? (
          <ErrorState error={attendance.error} />
        ) : attendance.loading || !attendance.data ? (
          <ListShimmer label="Loading attendance records" rows={4} />
        ) : attendance.data.items.length === 0 ? (
          <EmptyState title="No attendance recorded for this date" />
        ) : (
          <Card padded={false}>
            <ul className="divide-y divide-line">
              {attendance.data.items.map((record) => {
                const worker = options.data?.workers.find(
                  (item) => item.worker_id === record.worker_id,
                )
                return (
                  <li
                    key={record.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <span>
                      {worker?.full_name ?? record.worker_id} · {record.attendance_code}
                    </span>
                    <span>
                      {record.status.replace('_', ' ')} · {record.regular_hours} regular /{' '}
                      {record.overtime_hours} OT hours
                    </span>
                    <Badge tone={record.overtime_status === 'pending_hr' ? 'warning' : 'info'}>
                      {record.overtime_status.replaceAll('_', ' ')}
                    </Badge>
                  </li>
                )
              })}
            </ul>
          </Card>
        )}
      </section>
    </div>
  )
}

function ErrorState({ error }: { error: unknown }) {
  return (
    <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger">
      {errorMessage(error)}
    </p>
  )
}
