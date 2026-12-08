import { useState } from 'react'
import { useAsync } from '@shared/api/useAsync'
import { errorMessage } from '@shared/api/client'
import { Button, Card, EmptyState, FormField, Input, PageHeader, Text } from '@shared/components'
import {
  loadSiteAttendanceOptions,
  loadSiteMusterPreview,
  loadSiteScope,
} from './api'

const localDate = () => {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export default function MusterPreviewPage() {
  const [projectId, setProjectId] = useState('')
  const [workSiteId, setWorkSiteId] = useState('')
  const [workDate, setWorkDate] = useState(localDate)
  const [requested, setRequested] = useState(false)
  const [revision, setRevision] = useState(0)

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
    () =>
      loadSiteAttendanceOptions(
        selectedProjectId,
        workDate,
        selectedSiteId || undefined,
      ),
    { enabled: Boolean(selectedProjectId) },
  )
  const preview = useAsync(
    `hrms:site:muster:preview:${revision}:${selectedProjectId}:${selectedSiteId}:${workDate}`,
    () => loadSiteMusterPreview(selectedProjectId, selectedSiteId, workDate),
    { enabled: requested && Boolean(selectedProjectId && selectedSiteId) },
  )
  const previewData = preview.data

  if (scope.error !== undefined) return <ErrorState error={scope.error} />
  if (!scope.data) return <p className="text-body text-foreground-muted">Loading site access…</p>
  if (assignments.length === 0) {
    return <EmptyState title="No active site assignments" description="Ask HR to assign your site." />
  }
  if (options.error !== undefined) return <ErrorState error={options.error} />

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Site operations"
        title="Muster roll preview"
        subtitle="Calculated from recorded attendance. This preview is not saved or submitted; HR review and locking are not available yet."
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
                setRequested(false)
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
                setRequested(false)
              }}
              disabled={options.loading || !options.data}
              required
            >
              <option value="">Select a site</option>
              {options.data?.sites.map((site) => (
                <option key={site.id} value={site.id}>{site.name}</option>
              ))}
            </select>
          </FormField>
          <FormField label="Work date">
            <Input
              type="date"
              value={workDate}
              onChange={(event) => {
                setWorkDate(event.target.value)
                setRequested(false)
              }}
              required
            />
          </FormField>
        </div>
        <div className="mt-4">
          <Button
            type="button"
            disabled={!selectedProjectId || !selectedSiteId || preview.loading}
            onClick={() => {
              setRevision((value) => value + 1)
              setRequested(true)
            }}
          >
            {preview.loading ? 'Calculating…' : 'Generate preview'}
          </Button>
        </div>
      </Card>
      {preview.error !== undefined ? (
        <ErrorState error={preview.error} />
      ) : previewData ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Summary label="Attendance records" value={previewData.total_attendance} />
            <Summary label="Present / absent" value={`${previewData.present} / ${previewData.absent}`} />
            <Summary label="Payable days" value={previewData.total_payable_days} />
            <Summary
              label="Regular / overtime hours"
              value={`${previewData.total_regular_hours} / ${previewData.total_overtime_hours}`}
            />
          </div>
          <Card>
            <Text as="h2" variant="subheading">Attendance lines</Text>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-caption">
                <thead>
                  <tr className="border-b border-line text-foreground-muted">
                    <th className="p-2">Worker</th>
                    <th className="p-2">Contractor / work order</th>
                    <th className="p-2">Shift</th>
                    <th className="p-2">Status</th>
                    <th className="p-2">Days</th>
                    <th className="p-2">Regular hours</th>
                    <th className="p-2">Overtime</th>
                    {previewData.total_wage !== undefined && <th className="p-2">Wage</th>}
                  </tr>
                </thead>
                <tbody>
                  {previewData.lines.map((line) => (
                    <tr key={line.attendance_id} className="border-b border-line">
                      <td className="p-2">{line.worker_code} · {line.worker_name}</td>
                      <td className="p-2">{line.contractor_name} · {line.work_order_no}</td>
                      <td className="p-2">{line.shift_name}</td>
                      <td className="p-2">{line.status.replaceAll('_', ' ')}</td>
                      <td className="p-2">{line.payable_days}</td>
                      <td className="p-2">{line.regular_hours}</td>
                      <td className="p-2">{line.overtime_hours} ({line.overtime_status.replaceAll('_', ' ')})</td>
                      {previewData.total_wage !== undefined && (
                        <td className="p-2">{line.total_wage ?? '—'}</td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      ) : requested && preview.loading ? (
        <p className="text-caption text-foreground-muted">Calculating muster preview…</p>
      ) : null}
    </div>
  )
}

function Summary({ label, value }: { label: string; value: string | number }) {
  return (
    <Card>
      <Text variant="caption" tone="muted">{label}</Text>
      <Text as="p" variant="heading">{value}</Text>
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
