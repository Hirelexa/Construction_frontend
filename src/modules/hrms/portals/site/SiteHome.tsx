import { Card, EmptyState, PageHeader } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { fmtDay } from '@shared/utils/format'
import { loadSiteScope } from './api'

export default function SiteHome() {
  const scope = useAsync('hrms:site:scope', loadSiteScope)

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
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
