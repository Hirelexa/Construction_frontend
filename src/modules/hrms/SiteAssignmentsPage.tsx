import { EmptyState, PageHeader } from '@shared/components'
import { useCan } from '@shared/auth/useCan'
import SiteAssignmentsPanel from './SiteAssignmentsPanel'

/** HR assigns Site Managers to projects (or one site of a project), from the live records. */
export default function SiteAssignmentsPage() {
  // The server allows these requests only with "Manage HRMS"; say so instead of failing.
  const canManage = useCan('hrms:manage')
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="HR administration"
        title="Site assignments"
        subtitle="Choose which project, or which site of it, each Site Manager works on."
      />
      {canManage ? (
        <SiteAssignmentsPanel />
      ) : (
        <EmptyState
          title="You cannot manage site assignments"
          description="Assigning Site Managers needs the Manage HRMS permission. Ask your HR head if you need it."
        />
      )}
    </div>
  )
}
