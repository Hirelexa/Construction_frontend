import { useState, type FormEvent } from 'react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useSession } from '@shared/auth/session'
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
  acknowledgeSiteHandover,
  createSiteHandover,
  loadSiteAttendanceOptions,
  loadSiteHandovers,
  loadSiteScope,
} from './api'
import { localDate } from './today'
import { ListShimmer, PageShimmer, PanelShimmer } from '../../TableShimmer'

export default function HandoverPage() {
  const toast = useToast()
  const session = useSession()
  const [revision, setRevision] = useState(0)
  const [projectId, setProjectId] = useState('')
  const [workSiteId, setWorkSiteId] = useState('')
  const [handoverDate, setHandoverDate] = useState(localDate)
  const [shiftId, setShiftId] = useState('')
  const [activeSummary, setActiveSummary] = useState('')
  const [manpowerSummary, setManpowerSummary] = useState('')
  const [openIssues, setOpenIssues] = useState('')
  const [statusFilter, setStatusFilter] = useState<'' | 'submitted' | 'acknowledged'>('')
  const [ackId, setAckId] = useState<string | null>(null)
  const [ackNote, setAckNote] = useState('')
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

  const options = useAsync(
    `hrms:site:handover-options:${selectedProjectId}:${handoverDate}:${selectedSiteId}`,
    () => loadSiteAttendanceOptions(selectedProjectId, handoverDate, selectedSiteId || undefined),
    { enabled: Boolean(selectedProjectId) },
  )

  const handovers = useAsync(
    `hrms:site:handovers:${revision}:${selectedProjectId}:${selectedSiteId}:${statusFilter}`,
    () =>
      loadSiteHandovers({
        project_id: selectedProjectId,
        work_site_id: selectedSiteId || undefined,
        status: statusFilter || undefined,
      }),
    { enabled: Boolean(selectedProjectId) },
  )

  if (scope.error !== undefined) return <ErrorState error={scope.error} />
  if (!scope.data) return <PageShimmer label="Loading site access" header variant="form" rows={4} />
  if (assignments.length === 0) {
    return (
      <EmptyState
        title="No active site assignments"
        description="Ask HR to assign you to a project or site before submitting a shift handover."
      />
    )
  }
  if (options.error !== undefined) return <ErrorState error={options.error} />

  const shifts = options.data?.shifts ?? []
  const selectedShiftId = shiftId || shifts[0]?.id || ''

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedSiteId || !selectedShiftId || !activeSummary.trim()) return
    setBusy(true)
    try {
      await createSiteHandover({
        project_id: selectedProjectId,
        work_site_id: selectedSiteId,
        shift_id: selectedShiftId,
        handover_date: handoverDate,
        active_activities_summary: activeSummary.trim(),
        manpower_summary: manpowerSummary.trim() || null,
        open_issues: openIssues.trim() || null,
      })
      setActiveSummary('')
      setManpowerSummary('')
      setOpenIssues('')
      setRevision((value) => value + 1)
      toast('Shift handover submitted.')
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const submitAck = async (event: FormEvent<HTMLFormElement>, handoverId: string) => {
    event.preventDefault()
    setBusy(true)
    try {
      await acknowledgeSiteHandover(handoverId, ackNote.trim() || null)
      setAckId(null)
      setAckNote('')
      setRevision((value) => value + 1)
      toast('Shift handover acknowledged.')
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
        title="Shift handovers"
        subtitle="Record outgoing shift notes, crew strength, and open blockers for incoming supervisors to acknowledge."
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
          <FormField label="Handover date">
            <Input
              type="date"
              value={handoverDate}
              max={localDate()}
              onChange={(event) => setHandoverDate(event.target.value)}
              required
            />
          </FormField>

          {options.loading || !options.data ? (
            <div className="md:col-span-2">
              <PanelShimmer label="Loading site & shift options" lines={2} bordered={false} />
            </div>
          ) : (
            <>
              <FormField label="Site">
                <select
                  className="input"
                  value={selectedSiteId}
                  onChange={(event) => setWorkSiteId(event.target.value)}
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
              <FormField label="Shift">
                <select
                  className="input"
                  value={selectedShiftId}
                  onChange={(event) => setShiftId(event.target.value)}
                  required
                >
                  <option value="">Select a shift</option>
                  {shifts.map((shift) => (
                    <option key={shift.id} value={shift.id}>
                      {shift.name} · {shift.start_time}–{shift.end_time}
                    </option>
                  ))}
                </select>
              </FormField>
              <div className="md:col-span-2">
                <FormField label="Active activities summary">
                  <Textarea
                    value={activeSummary}
                    onChange={(event) => setActiveSummary(event.target.value)}
                    maxLength={2000}
                    placeholder="Describe active work packages, completed pours, or stage status…"
                    required
                  />
                </FormField>
              </div>
              <FormField label="Manpower summary (optional — auto-fills from attendance if blank)">
                <Textarea
                  value={manpowerSummary}
                  onChange={(event) => setManpowerSummary(event.target.value)}
                  maxLength={2000}
                  placeholder="Leave blank to auto-summarize today's shift headcount"
                />
              </FormField>
              <FormField label="Open issues & blockers (optional)">
                <Textarea
                  value={openIssues}
                  onChange={(event) => setOpenIssues(event.target.value)}
                  maxLength={2000}
                  placeholder="Equipment downtime, permit holds, material shortages…"
                />
              </FormField>
              <div className="md:col-span-2">
                <Button
                  type="submit"
                  disabled={busy || !selectedSiteId || !selectedShiftId || !activeSummary.trim()}
                >
                  {busy ? 'Submitting…' : 'Submit handover'}
                </Button>
              </div>
            </>
          )}
        </form>
      </Card>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Text as="h2" variant="subheading">
            Handover log
          </Text>
          <select
            aria-label="Filter handovers by status"
            className="input max-w-[180px]"
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value as '' | 'submitted' | 'acknowledged')
            }
          >
            <option value="">All statuses</option>
            <option value="submitted">Submitted</option>
            <option value="acknowledged">Acknowledged</option>
          </select>
        </div>

        {handovers.error !== undefined ? (
          <ErrorState error={handovers.error} />
        ) : handovers.loading || !handovers.data ? (
          <ListShimmer label="Loading handovers" rows={3} />
        ) : handovers.data.items.length === 0 ? (
          <EmptyState title="No shift handovers recorded yet" />
        ) : (
          <div className="grid gap-3">
            {handovers.data.items.map((item) => {
              const isOwn = Boolean(session?.id && session.id === item.outgoing_account_id)
              return (
                <Card key={item.id}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <Text as="h3" variant="subheading">
                        {item.work_site_name} · {item.shift_name}
                      </Text>
                      <Text as="p" variant="caption" tone="muted">
                        {fmtDayYear(item.handover_date)} · Outgoing: {item.outgoing_name}
                      </Text>
                    </div>
                    <Badge tone={item.status === 'acknowledged' ? 'success' : 'warning'}>
                      {item.status}
                    </Badge>
                  </div>

                  <div className="mt-3 space-y-1.5 text-caption">
                    <p>
                      <span className="font-medium text-foreground-ink">Activities: </span>
                      {item.active_activities_summary}
                    </p>
                    {item.manpower_summary && (
                      <p>
                        <span className="font-medium text-foreground-ink">Manpower: </span>
                        {item.manpower_summary}
                      </p>
                    )}
                    {item.open_issues && (
                      <p className="text-warning">
                        <span className="font-medium">Open issues: </span>
                        {item.open_issues}
                      </p>
                    )}
                    {item.status === 'acknowledged' && (
                      <p className="text-foreground-muted">
                        Acknowledged by {item.incoming_name ?? 'Incoming supervisor'}
                        {item.acknowledgement_note ? ` — “${item.acknowledgement_note}”` : ''}
                      </p>
                    )}
                  </div>

                  {item.status === 'submitted' && !isOwn && (
                    <div className="mt-3 border-t border-line pt-3">
                      {ackId === item.id ? (
                        <form
                          className="flex flex-wrap items-end gap-2"
                          onSubmit={(event) => void submitAck(event, item.id)}
                        >
                          <Input
                            aria-label="Acknowledgement note"
                            value={ackNote}
                            onChange={(event) => setAckNote(event.target.value)}
                            maxLength={300}
                            placeholder="Optional note for outgoing crew…"
                            className="min-w-[220px] flex-1"
                          />
                          <Button type="submit" size="sm" disabled={busy}>
                            Confirm acknowledgement
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                              setAckId(null)
                              setAckNote('')
                            }}
                          >
                            Cancel
                          </Button>
                        </form>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => {
                            setAckId(item.id)
                            setAckNote('')
                          }}
                        >
                          Acknowledge handover
                        </Button>
                      )}
                    </div>
                  )}
                </Card>
              )
            })}
          </div>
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
