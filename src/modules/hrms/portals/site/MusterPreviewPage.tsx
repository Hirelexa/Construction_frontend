import { useState } from 'react'
import { useAsync } from '@shared/api/useAsync'
import { errorMessage } from '@shared/api/client'
import { Button, Card, EmptyState, FormField, Input, PageHeader, Text } from '@shared/components'
import {
  generateSiteMusterRolls,
  loadSiteAttendanceOptions,
  loadSiteMusterRolls,
  loadSiteScope,
  submitSiteMusterRoll,
  type SiteMusterRoll,
} from './api'
import { ListShimmer, PageShimmer } from '../../TableShimmer'

const localDate = () => {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export default function MusterPreviewPage() {
  const [projectId, setProjectId] = useState('')
  const [workSiteId, setWorkSiteId] = useState('')
  const [workDate, setWorkDate] = useState(localDate)
  const [revision, setRevision] = useState(0)
  const [pendingRollId, setPendingRollId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<unknown>()

  const scope = useAsync('hrms:site:scope', loadSiteScope)
  const assignments = scope.data?.assignments ?? []
  const projects = [
    ...new Map(assignments.map((assignment) => [assignment.project_id, assignment])).values(),
  ]
  const selectedProjectId = projectId || projects[0]?.project_id || ''
  const projectSite = assignments.find(
    (assignment) => assignment.project_id === selectedProjectId && assignment.site_id,
  )
  const selectedSiteId = workSiteId || projectSite?.site_id || ''
  const options = useAsync(
    `hrms:site:muster:options:${selectedProjectId}:${workDate}:${selectedSiteId}`,
    () => loadSiteAttendanceOptions(selectedProjectId, workDate, selectedSiteId || undefined),
    { enabled: Boolean(selectedProjectId) },
  )
  const rolls = useAsync(
    `hrms:site:muster:rolls:${revision}:${workDate}`,
    () => loadSiteMusterRolls(workDate),
    { enabled: Boolean(workDate) },
  )

  if (scope.error !== undefined) return <ErrorState error={scope.error} />
  if (!scope.data) return <PageShimmer label="Loading site access" header variant="form" rows={4} />
  if (assignments.length === 0) {
    return (
      <EmptyState title="No active site assignments" description="Ask HR to assign your site." />
    )
  }
  if (options.error !== undefined) return <ErrorState error={options.error} />

  const generate = async () => {
    setActionError(undefined)
    try {
      await generateSiteMusterRolls({
        project_id: selectedProjectId,
        work_site_id: selectedSiteId,
        work_date: workDate,
      })
      setRevision((value) => value + 1)
    } catch (error) {
      setActionError(error)
    }
  }

  const submit = async (roll: SiteMusterRoll) => {
    setPendingRollId(roll.id)
    setActionError(undefined)
    try {
      await submitSiteMusterRoll(roll.id)
      setRevision((value) => value + 1)
    } catch (error) {
      setActionError(error)
    } finally {
      setPendingRollId(null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Site operations"
        title="Muster rolls"
        subtitle="Generate saved contractor, work-order, and shift rolls from recorded attendance, then submit them to HR."
      />
      <Card>
        <div className="grid gap-3 md:grid-cols-3">
          <FormField label="Project">
            <select
              className="input"
              value={selectedProjectId}
              onChange={(event) => {
                setProjectId(event.target.value)
                setWorkSiteId('')
              }}
            >
              {projects.map((project) => (
                <option key={project.project_id} value={project.project_id}>
                  {project.project_code} · {project.project_name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Site">
            <select
              className="input"
              value={selectedSiteId}
              onChange={(event) => {
                setWorkSiteId(event.target.value)
              }}
              disabled={options.loading || !options.data}
              required
            >
              <option value="">Select a site</option>
              {options.data?.sites.map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name}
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
              }}
              required
            />
          </FormField>
        </div>
        <div className="mt-4">
          <Button
            type="button"
            disabled={!selectedProjectId || !selectedSiteId || options.loading}
            onClick={() => void generate()}
          >
            Generate and save rolls
          </Button>
        </div>
      </Card>
      {actionError !== undefined && <ErrorState error={actionError} />}
      {rolls.error !== undefined ? (
        <ErrorState error={rolls.error} />
      ) : rolls.loading && !rolls.data ? (
        <ListShimmer label="Loading saved muster rolls" rows={3} />
      ) : rolls.data?.length ? (
        rolls.data.map((roll) => (
          <Card key={roll.id}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <Text as="h2" variant="subheading">
                  {roll.contractor_name} · {roll.work_order_no} · {roll.shift_name}
                </Text>
                <Text variant="caption" tone="muted">
                  {roll.work_date} · {roll.attendance_count} workers ·{' '}
                  {roll.status.replaceAll('_', ' ')}
                </Text>
              </div>
              {roll.status === 'draft' && (
                <Button
                  type="button"
                  disabled={pendingRollId !== null}
                  onClick={() => void submit(roll)}
                >
                  {pendingRollId === roll.id ? 'Submitting…' : 'Submit to HR'}
                </Button>
              )}
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Summary
                label="Present / absent"
                value={`${roll.present_count} / ${roll.absent_count}`}
              />
              <Summary label="Payable days" value={roll.total_payable_days} />
              <Summary
                label="Regular / overtime hours"
                value={`${roll.total_regular_hours} / ${roll.total_overtime_hours}`}
              />
              {roll.total_wage !== undefined && (
                <Summary label="Total wages" value={roll.total_wage} />
              )}
            </div>
            {roll.return_reason && (
              <p role="alert" className="mt-3 text-caption text-danger">
                Returned by HR: {roll.return_reason}
              </p>
            )}
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-caption">
                <thead>
                  <tr className="border-b border-line text-foreground-muted">
                    <th className="p-2">Worker</th>
                    <th className="p-2">Trade</th>
                    <th className="p-2">Status</th>
                    <th className="p-2">Days</th>
                    <th className="p-2">Regular hours</th>
                    <th className="p-2">Overtime</th>
                    {roll.total_wage !== undefined && <th className="p-2">Wage</th>}
                  </tr>
                </thead>
                <tbody>
                  {roll.lines.map((line) => (
                    <tr key={line.id} className="border-b border-line">
                      <td className="p-2">
                        {line.worker_code} · {line.worker_name}
                      </td>
                      <td className="p-2">{line.trade_name}</td>
                      <td className="p-2">{line.status.replaceAll('_', ' ')}</td>
                      <td className="p-2">{line.payable_days}</td>
                      <td className="p-2">{line.regular_hours}</td>
                      <td className="p-2">
                        {line.overtime_hours} ({line.overtime_status.replaceAll('_', ' ')})
                      </td>
                      {roll.total_wage !== undefined && (
                        <td className="p-2">{line.total_wage ?? '—'}</td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        ))
      ) : (
        <EmptyState
          title="No muster rolls for this date"
          description="Generate rolls after recording attendance and resolving all exceptions."
        />
      )}
    </div>
  )
}

function Summary({ label, value }: { label: string; value: string | number }) {
  return (
    <Card>
      <Text variant="caption" tone="muted">
        {label}
      </Text>
      <Text as="p" variant="heading">
        {value}
      </Text>
    </Card>
  )
}

function ErrorState({ error }: { error: unknown }) {
  return (
    <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger">
      {errorMessage(error)}
    </p>
  )
}
