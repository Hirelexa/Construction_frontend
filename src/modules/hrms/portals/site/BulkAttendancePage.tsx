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
  useToast,
} from '@shared/components'
import {
  createSiteAttendanceBulk,
  loadSiteAttendanceOptions,
  loadSiteScope,
  type SiteAttendanceBulkResult,
  type SiteAttendanceCreate,
} from './api'
import { ListShimmer, PageShimmer, PanelShimmer } from '../../TableShimmer'

const localDate = () => {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const localTime = (hour: number, minute: number) =>
  `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`

type AttendanceStatus = SiteAttendanceCreate['status']

export default function BulkAttendancePage() {
  const toast = useToast()
  const [projectId, setProjectId] = useState('')
  const [workSiteId, setWorkSiteId] = useState('')
  const [workDate, setWorkDate] = useState(localDate)
  const [contractorId, setContractorId] = useState('')
  const [tradeId, setTradeId] = useState('')
  const [activityFilterId, setActivityFilterId] = useState('')
  const [overrideActivityId, setOverrideActivityId] = useState('')
  const [overrideLocationId, setOverrideLocationId] = useState('')
  const [shiftId, setShiftId] = useState('')
  const [checkIn, setCheckIn] = useState(`${localDate()}T${localTime(8, 0)}`)
  const [checkOut, setCheckOut] = useState(`${localDate()}T${localTime(17, 0)}`)
  const [breakMinutes, setBreakMinutes] = useState('30')
  const [selected, setSelected] = useState<Record<string, boolean>>({})
  const [statuses, setStatuses] = useState<Record<string, AttendanceStatus>>({})
  const [overtime, setOvertime] = useState<Record<string, string>>({})
  const [clientRefs, setClientRefs] = useState<Record<string, string>>({})
  const [results, setResults] = useState<SiteAttendanceBulkResult[]>([])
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
  const optionsKey = `hrms:site:bulk-options:${selectedProjectId}:${workDate}:${selectedSiteId}`
  const options = useAsync(
    optionsKey,
    () => loadSiteAttendanceOptions(selectedProjectId, workDate, selectedSiteId || undefined),
    { enabled: Boolean(selectedProjectId) },
  )
  const workers = options.data?.workers ?? []
  const contractors = [...new Map(workers.map((worker) => [worker.contractor_id, worker])).values()]
  const trades = [...new Map(workers.map((worker) => [worker.trade_id, worker])).values()]
  const visibleWorkers = workers.filter(
    (worker) =>
      (!contractorId || worker.contractor_id === contractorId) &&
      (!tradeId || worker.trade_id === tradeId) &&
      (!activityFilterId || worker.default_activity_id === activityFilterId),
  )
  const selectedWorkers = visibleWorkers.filter((worker) => selected[worker.worker_id])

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

  const clearBatch = () => {
    setSelected({})
    setStatuses({})
    setOvertime({})
    setClientRefs({})
    setResults([])
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (selectedWorkers.length === 0 || !selectedSiteId) return
    if (selectedWorkers.length > 200) {
      toast('Bulk attendance is limited to 200 workers per request.')
      return
    }

    const refs = { ...clientRefs }
    const records: SiteAttendanceCreate[] = selectedWorkers.map((worker) => {
      const status = statuses[worker.worker_id] ?? 'present'
      const clientRef = refs[worker.worker_id] ?? crypto.randomUUID()
      refs[worker.worker_id] = clientRef
      return {
        client_ref: clientRef,
        work_date: workDate,
        project_id: selectedProjectId,
        work_site_id: selectedSiteId,
        location_id: overrideLocationId || worker.default_location_id || null,
        activity_id: overrideActivityId || worker.default_activity_id || null,
        contractor_id: worker.contractor_id,
        work_order_id: worker.work_order_id,
        worker_id: worker.worker_id,
        shift_id: worker.shift_id ?? shiftId,
        status,
        check_in_at: status === 'absent' ? null : new Date(checkIn).toISOString(),
        check_out_at: status === 'absent' ? null : new Date(checkOut).toISOString(),
        break_minutes: Number(breakMinutes),
        overtime_hours: status === 'absent' ? '0' : overtime[worker.worker_id] || '0',
        remarks: null,
      }
    })
    if (records.some((record) => !record.shift_id)) {
      toast('Choose a shift for each selected worker without an allocated shift.')
      return
    }
    setClientRefs(refs)
    setBusy(true)
    try {
      const response = await createSiteAttendanceBulk(records)
      setResults(response.results)
      setSelected((previous) => {
        const next = { ...previous }
        response.results.forEach((result) => {
          if (result.result !== 'rejected') {
            const worker = records[result.index]?.worker_id
            if (worker) next[worker] = false
          }
        })
        return next
      })
      const created = response.results.filter((result) => result.result === 'created').length
      toast(`${created} attendance record${created === 1 ? '' : 's'} created.`)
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
        title="Bulk attendance"
        subtitle="Record up to 200 allocated workers in one request. Per-worker outcomes are returned independently."
      />
      <Card>
        <div className="grid gap-3 md:grid-cols-2">
          <FormField label="Project">
            <select
              className="input"
              value={selectedProjectId}
              onChange={(event) => {
                setProjectId(event.target.value)
                setWorkSiteId('')
                clearBatch()
              }}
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
                clearBatch()
              }}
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
                    clearBatch()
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
              <FormField label="Fallback shift for unassigned workers">
                <select
                  className="input"
                  value={shiftId}
                  onChange={(event) => setShiftId(event.target.value)}
                >
                  <option value="">Select a shift</option>
                  {options.data.shifts.map((shift) => (
                    <option key={shift.id} value={shift.id}>
                      {shift.name} · {shift.start_time}–{shift.end_time}
                    </option>
                  ))}
                </select>
              </FormField>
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
              <FormField label="Contractor filter">
                <select
                  className="input"
                  value={contractorId}
                  onChange={(event) => setContractorId(event.target.value)}
                >
                  <option value="">All contractors</option>
                  {contractors.map((worker) => (
                    <option key={worker.contractor_id} value={worker.contractor_id}>
                      {worker.contractor_name}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Trade filter">
                <select
                  className="input"
                  value={tradeId}
                  onChange={(event) => setTradeId(event.target.value)}
                >
                  <option value="">All trades</option>
                  {trades.map((worker) => (
                    <option key={worker.trade_id} value={worker.trade_id}>
                      {worker.trade_name}
                    </option>
                  ))}
                </select>
              </FormField>
              {options.data.activities.length > 0 && (
                <>
                  <FormField label="Default activity filter">
                    <select
                      className="input"
                      value={activityFilterId}
                      onChange={(event) => setActivityFilterId(event.target.value)}
                    >
                      <option value="">All activities</option>
                      {options.data.activities.map((activity) => (
                        <option key={activity.id} value={activity.id}>
                          {activity.code} · {activity.name}
                        </option>
                      ))}
                    </select>
                  </FormField>
                  <FormField label="Batch activity override">
                    <select
                      className="input"
                      value={overrideActivityId}
                      onChange={(event) => setOverrideActivityId(event.target.value)}
                    >
                      <option value="">Use worker default</option>
                      {options.data.activities.map((activity) => (
                        <option key={activity.id} value={activity.id}>
                          {activity.code} · {activity.name}
                        </option>
                      ))}
                    </select>
                  </FormField>
                </>
              )}
              {options.data.locations.length > 0 && (
                <FormField label="Batch location override">
                  <select
                    className="input"
                    value={overrideLocationId}
                    onChange={(event) => setOverrideLocationId(event.target.value)}
                  >
                    <option value="">Use worker default</option>
                    {options.data.locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.label}
                      </option>
                    ))}
                  </select>
                </FormField>
              )}
            </>
          )}
        </div>
      </Card>

      {options.loading || !options.data ? (
        <ListShimmer label="Loading allocated workers" rows={5} />
      ) : visibleWorkers.length === 0 ? (
        <EmptyState
          title={selectedSiteId ? 'No active workers allocated to this site' : 'Select a site'}
          description="Only active workers with an allocation covering this date can be recorded."
        />
      ) : (
        <form className="flex flex-col gap-3" onSubmit={submit}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-caption text-foreground-muted">
              {selectedWorkers.length} selected · maximum 200
            </span>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                onClick={() =>
                  setSelected((previous) => ({
                    ...previous,
                    ...Object.fromEntries(visibleWorkers.map((worker) => [worker.worker_id, true])),
                  }))
                }
              >
                Select visible
              </Button>
              <Button type="button" onClick={() => setSelected({})}>
                Clear selection
              </Button>
            </div>
          </div>
          <Card padded={false}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-caption">
                <thead className="bg-canvas text-foreground-muted">
                  <tr>
                    <th className="px-3 py-2">Select</th>
                    <th className="px-3 py-2">Worker</th>
                    <th className="px-3 py-2">Contractor</th>
                    <th className="px-3 py-2">Trade / shift</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">OT hours</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {visibleWorkers.map((worker) => (
                    <tr key={worker.worker_id}>
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          aria-label={`Select ${worker.full_name}`}
                          checked={Boolean(selected[worker.worker_id])}
                          onChange={(event) =>
                            setSelected((previous) => ({
                              ...previous,
                              [worker.worker_id]: event.target.checked,
                            }))
                          }
                        />
                      </td>
                      <td className="px-3 py-2">
                        {worker.full_name}
                        <br />
                        <span className="text-foreground-muted">{worker.worker_code}</span>
                      </td>
                      <td className="px-3 py-2">{worker.contractor_name}</td>
                      <td className="px-3 py-2">
                        {worker.trade_name}
                        <br />
                        <span className="text-foreground-muted">
                          {worker.shift_name ?? 'Uses fallback shift'}
                          {worker.default_activity_name ? ` · ${worker.default_activity_name}` : ''}
                          {worker.default_location_label
                            ? ` · ${worker.default_location_label}`
                            : ''}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        <select
                          className="input"
                          aria-label={`Status for ${worker.full_name}`}
                          value={statuses[worker.worker_id] ?? 'present'}
                          onChange={(event) =>
                            setStatuses((previous) => ({
                              ...previous,
                              [worker.worker_id]: event.target.value as AttendanceStatus,
                            }))
                          }
                        >
                          <option value="present">Present</option>
                          <option value="half_day">Half day</option>
                          <option value="absent">Absent</option>
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <Input
                          type="number"
                          min="0"
                          max="24"
                          step="0.25"
                          aria-label={`Overtime hours for ${worker.full_name}`}
                          value={overtime[worker.worker_id] ?? '0'}
                          onChange={(event) =>
                            setOvertime((previous) => ({
                              ...previous,
                              [worker.worker_id]: event.target.value,
                            }))
                          }
                          disabled={(statuses[worker.worker_id] ?? 'present') === 'absent'}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <Button
            type="submit"
            disabled={
              busy ||
              selectedWorkers.length === 0 ||
              selectedWorkers.length > 200 ||
              selectedWorkers.some((worker) => !worker.shift_id && !shiftId)
            }
          >
            {busy ? 'Recording…' : `Record ${selectedWorkers.length} workers`}
          </Button>
        </form>
      )}

      {results.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-subheading">Bulk result</h2>
          <Card padded={false}>
            <ul className="divide-y divide-line">
              {results.map((result) => (
                <li
                  key={result.client_ref}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <span>{result.attendance_code ?? `Line ${result.index + 1}`}</span>
                  <Badge
                    tone={
                      result.result === 'created'
                        ? 'success'
                        : result.result === 'rejected'
                          ? 'warning'
                          : 'info'
                    }
                  >
                    {result.result}
                  </Badge>
                  {result.message && <span role="alert">{result.message}</span>}
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}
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
