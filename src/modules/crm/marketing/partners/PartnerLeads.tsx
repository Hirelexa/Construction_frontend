import { Link } from 'react-router-dom'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { findProjectId } from '@shared/api/projects'
import { useCan } from '@shared/auth/useCan'
import { useProject } from '@shared/project/project'
import { Badge, Card } from '@shared/components'
import { statusLabel } from '@shared/utils/leadStatus'
import { fmtDayYear } from '@shared/utils/format'
import { listLeadsOfPartner } from '../../sales/leadsApi'

/**
 * The leads this partner brought to the selected project, each linking to the lead. Shown to
 * people who can see leads; a person sees the leads they may see, as in the Sales list.
 */
export default function PartnerLeads({ partnerId }: { partnerId: string }) {
  const canSeeLeads = useCan('sales:view')
  const { name } = useProject()
  const loaded = useAsync(`partner-leads:${partnerId}:${name}:${canSeeLeads}`, async () => {
    if (!canSeeLeads) return null
    const projectId = await findProjectId(name)
    return projectId ? await listLeadsOfPartner(projectId, partnerId) : null
  })
  if (!canSeeLeads) return null

  const leads = loaded.data?.leads ?? []
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-heading">Leads brought</h2>
        <span className="text-caption text-foreground-muted">{name}</span>
      </div>
      {loaded.error ? (
        <p role="alert" className="text-caption text-danger">
          Could not load the leads: {errorMessage(loaded.error)}
        </p>
      ) : loaded.loading ? (
        <p role="status" className="text-body text-foreground-muted">
          Loading leads…
        </p>
      ) : leads.length === 0 ? (
        <p className="text-body text-foreground-muted">No leads from this partner in {name} yet.</p>
      ) : (
        <>
          <ul className="flex flex-col divide-y divide-line">
            {leads.map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <Link
                    to={`/crm/sales/leads/${l.id}`}
                    className="block truncate text-body text-info"
                  >
                    {l.firstName} {l.lastName}
                  </Link>
                  <span className="text-caption text-foreground-muted">
                    {l.leadId} · {fmtDayYear(l.createdAt.slice(0, 10))}
                  </span>
                </div>
                {l.rating === 'Booked' ? (
                  <Badge tone="success">Booked</Badge>
                ) : l.siteVisitCompletedCount > 0 && l.status === 'Not Contacted' ? (
                  <Badge tone="info">Site Visit Done</Badge>
                ) : (
                  <Badge tone="outline">{statusLabel(l.status)}</Badge>
                )}
              </li>
            ))}
          </ul>
          {loaded.data?.more && (
            <p className="text-caption text-foreground-muted">
              Showing the latest {leads.length}. Filter the Sales leads by this partner for all.
            </p>
          )}
        </>
      )}
    </Card>
  )
}
