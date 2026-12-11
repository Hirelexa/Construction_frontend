import { useCan } from '@shared/auth/useCan'
import { PageHeader } from '@shared/components'
import ClearancePanel from '../../ClearancePanel'
import SafetyChecklistsPanel from '../../SafetyChecklistsPanel'

/** SITE-013: who on my sites is safety-ready, and their QR gate passes. */
export function SiteClearancePage() {
  const canManage = useCan('hrms:clearance_manage')
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Site operations"
        title="Workforce clearance & gate passes"
        subtitle="Documents, induction, medical fitness and PPE for every worker deployed today. Gaps are warnings: workers can still be marked present."
      />
      <ClearancePanel canManage={canManage} />
    </div>
  )
}

/** SITE-011: daily tower and zone inspections, with an owner for every failure. */
export function SiteChecklistsPage() {
  const canSubmit = useCan('hrms:clearance_manage')
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Site operations"
        title="Safety checklists"
        subtitle="Inspect towers and zones each day and log who will fix what failed."
      />
      <SafetyChecklistsPanel canSubmit={canSubmit} siteManager />
    </div>
  )
}
