import { Link } from 'react-router-dom'
import { Badge, Card, EmptyState, PageHeader, Text } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { fmtDay } from '@shared/utils/format'
import { loadSiteHomeSummary, loadSiteScope } from './api'
import { localDate } from './today'
import { PageShimmer } from '../../TableShimmer'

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
  if (!scope.data)
    return <PageShimmer label="Loading assigned sites" header kpis={4} rows={3} variant="cards" />

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Site operations"
        title="Site Manager home"
        subtitle={`Your active site assignments as of ${fmtDay(scope.data.as_of)}.`}
      />
      {summary.error !== undefined ? (
        <p
          role="alert"
          className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
        >
          {errorMessage(summary.error)}
        </p>
      ) : summary.data ? (
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {[
            {
              label: 'Deployed workers',
              value: `${summary.data.deployed_manpower ?? summary.data.deployed_workers} / ${summary.data.planned_manpower ?? summary.data.deployed_workers}`,
              to: '/hrms/site/workforce',
            },
            {
              label: 'Manpower shortage',
              value: summary.data.manpower_shortage ?? 0,
              to: '/hrms/site/workforce',
            },
            {
              label: 'Active contractors',
              value: summary.data.active_contractors ?? 0,
              to: '/hrms/site/workforce',
            },
            {
              label: 'Open safety issues',
              value: summary.data.open_safety_issues ?? 0,
              to: '/hrms/site/safety',
            },
            { label: 'Present today', value: summary.data.present, to: '/hrms/site/corrections' },
            {
              label: 'Absent / half-day',
              value: `${summary.data.absent} / ${summary.data.half_day}`,
              to: '/hrms/site/corrections',
            },
            {
              label: 'Not yet marked',
              value: summary.data.not_yet_marked,
              to: '/hrms/site/exceptions',
            },
            {
              label: 'Attendance exceptions',
              value: summary.data.attendance_exceptions,
              to: '/hrms/site/exceptions',
            },
            {
              label: 'Overtime pending HR',
              value: summary.data.overtime_pending_hr,
              to: '/hrms/site/overtime',
            },
            {
              label: 'Muster rolls to submit',
              value: summary.data.musters_to_submit,
              to: '/hrms/site/muster',
            },
            {
              label: 'Muster rolls returned',
              value: summary.data.musters_returned,
              to: '/hrms/site/muster',
            },
          ].map((tile) => (
            <Link key={tile.label} to={tile.to} className="block">
              <Card className="h-full transition hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-md">
                <Text variant="caption" tone="muted">
                  {tile.label}
                </Text>
                <Text as="p" variant="heading">
                  {tile.value}
                </Text>
              </Card>
            </Link>
          ))}
        </div>
      ) : (
        <PageShimmer label="Loading today’s attendance" kpis={4} rows={0} />
      )}
      {scope.data.assignments.length === 0 ? (
        <EmptyState
          title="No active site assignments"
          description="Ask HR to assign you to a project or site. Access is limited to assigned sites."
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {scope.data.assignments.map((assignment) => (
            <Card
              key={`${assignment.project_id}-${assignment.site_id ?? 'all'}-${assignment.role}`}
            >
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
