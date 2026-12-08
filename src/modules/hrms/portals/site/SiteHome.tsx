import { Badge, Card, EmptyState, PageHeader, Text } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { fmtDay } from '@shared/utils/format'
import { loadSiteHomeSummary, loadSiteScope } from './api'

const localDate = () => {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export default function SiteHome() {
  const scope = useAsync('hrms:site:scope', loadSiteScope)
  const date = localDate()
  const summary = useAsync(`hrms:site:home:summary:${date}`, () => loadSiteHomeSummary(date))

  if (scope.error !== undefined) {
    return (
      <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger">
        {errorMessage(scope.error)}
      </p>
    )
  }
  if (!scope.data) return <p className="text-body text-foreground-muted">Loading assigned sites…</p>

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Site operations"
        title="Site Manager home"
        subtitle={`Your active site assignments as of ${fmtDay(scope.data.as_of)}.`}
      />
      {summary.error !== undefined ? (
        <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger">
          {errorMessage(summary.error)}
        </p>
      ) : summary.data ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <Card>
            <Text variant="caption" tone="muted">Attendance recorded today</Text>
            <Text as="p" variant="heading">{summary.data.attendance_recorded}</Text>
          </Card>
          <Card>
            <Text variant="caption" tone="muted">Present</Text>
            <Text as="p" variant="heading">
              {summary.data.present}
            </Text>
          </Card>
          <Card>
            <Text variant="caption" tone="muted">Absent / half-day</Text>
            <Text as="p" variant="heading">
              {summary.data.absent} / {summary.data.half_day}
            </Text>
          </Card>
          <Card>
            <Text variant="caption" tone="muted">Overtime pending HR</Text>
            <Text as="p" variant="heading">
              {summary.data.overtime_pending_hr}
            </Text>
          </Card>
          <Card>
            <Text variant="caption" tone="muted">Attendance exceptions</Text>
            <Text as="p" variant="heading">{summary.data.attendance_exceptions}</Text>
          </Card>
        </div>
      ) : (
        <p className="text-caption text-foreground-muted">Loading today’s attendance…</p>
      )}
      {scope.data.assignments.length === 0 ? (
        <EmptyState
          title="No active site assignments"
          description="Ask HR to assign you to a project or site. Access is limited to assigned sites."
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {scope.data.assignments.map((assignment) => (
            <Card key={`${assignment.project_id}-${assignment.site_id ?? 'all'}-${assignment.role}`}>
              <p className="text-caption font-medium uppercase tracking-wide text-foreground-muted">
                {assignment.project_code} · {assignment.role.replace('_', ' ')}
              </p>
              <h2 className="mt-1 text-heading">{assignment.project_name}</h2>
              <p className="mt-2 text-body">
                {assignment.site_name ?? 'All sites in this project'}
              </p>
              <p className="mt-2 text-caption text-foreground-muted">
                {assignment.valid_to
                  ? `Assignment ends ${fmtDay(assignment.valid_to)}`
                  : 'No scheduled end date'}
              </p>
              <Badge tone="info">Assigned</Badge>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
