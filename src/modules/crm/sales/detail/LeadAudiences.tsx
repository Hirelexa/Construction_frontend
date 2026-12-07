import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { statusLabel } from '@shared/api/campaigns'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Badge } from '@shared/components'
import { isServerId } from '../leadsApi'
import { isLive, liveProjectId } from '../liveLeads'
import type { Lead } from '../types'
import { getLeadAudiences } from './leadCampaignApi'

/**
 * The lists the lead is in, the segments it matches now and the campaigns it is a member of, in
 * its details panel, each linking to the Campaign page. Only for leads that live on the server.
 */
export default function LeadAudiences({ lead }: { lead: Lead }) {
  const projectId = isLive() && isServerId(lead.id) ? liveProjectId() : null
  if (!projectId) return null
  return <AudiencesPanel key={lead.id} projectId={projectId} leadId={lead.id} />
}

const linkClass = 'text-brand hover:underline'

export function AudiencesPanel({ projectId, leadId }: { projectId: string; leadId: string }) {
  const loaded = useAsync(`lead-audiences:${projectId}:${leadId}`, () =>
    getLeadAudiences(projectId, leadId),
  )
  const a = loaded.data
  return (
    <section aria-label="Lists, segments and campaigns" className="flex flex-col gap-2">
      <h3 className="text-label text-foreground-muted">Lists, segments and campaigns</h3>
      {loaded.error && !a ? (
        <p className="text-caption text-danger">{errorMessage(loaded.error)}</p>
      ) : !a ? (
        <p role="status" className="text-caption text-foreground-muted">
          Loading…
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          <Group label="Lists" empty="In no list.">
            {a.lists.map((l) => (
              <li key={l.id}>
                <Link to={`/crm/campaign/lists/${l.id}`} className={linkClass}>
                  {l.name}
                </Link>
              </li>
            ))}
          </Group>
          <Group
            label="Segments"
            empty="Matches no segment."
            note={`Of the first ${a.segmentsChecked} segments by name, checked now.`}
          >
            {a.segments.map((s) => (
              <li key={s.id}>
                <Link to={`/crm/campaign/segments/${s.id}`} className={linkClass}>
                  {s.name}
                </Link>
              </li>
            ))}
          </Group>
          <Group label="Campaigns" empty="In no campaign.">
            {a.campaigns.map((c) => (
              <li key={c.id} className="flex items-center gap-2">
                <Link to={`/crm/campaign/campaigns/${c.id}`} className={linkClass}>
                  {c.name}
                </Link>
                <Badge tone="neutral">{statusLabel(c.status)}</Badge>
              </li>
            ))}
          </Group>
        </div>
      )}
    </section>
  )
}

function Group({
  label,
  empty,
  note,
  children,
}: {
  label: string
  empty: string
  note?: string
  children: ReactNode[]
}) {
  return (
    <div className="flex flex-col gap-1 rounded-control border border-line px-3 py-2">
      <span className="text-body font-medium text-foreground-ink">{label}</span>
      {children.length === 0 ? (
        <p className="text-caption text-foreground-muted">{empty}</p>
      ) : (
        <ul aria-label={label} className="flex flex-col gap-1 text-caption">
          {children}
        </ul>
      )}
      {note && <p className="text-caption text-foreground-muted">{note}</p>}
    </div>
  )
}
