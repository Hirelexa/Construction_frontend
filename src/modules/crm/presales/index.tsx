import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PhoneCall, Plus } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  SearchField,
  Segmented,
} from '@shared/components'
import { useCan } from '@shared/auth/useCan'
import { useAsync } from '@shared/api/useAsync'
import { loadLeadsPageApi } from '../sales/leadsApi'
import { useLiveProjectId } from '../sales/liveLeads'
import { fmtDay } from '@shared/utils/format'

type PreSalesTab = 'all' | 'new' | 'qualified' | 'followup'

export default function PreSalesModule() {
  const projectId = useLiveProjectId()
  const canEdit = useCan('presales:edit') || useCan('sales:edit')
  const [tab, setTab] = useState<PreSalesTab>('all')
  const [q, setQ] = useState('')

  const statusFilter =
    tab === 'new' ? 'Not Contacted' : tab === 'qualified' ? 'Qualified' : undefined

  const leads = useAsync(
    `presales:${projectId ?? 'none'}:${tab}:${q}`,
    () =>
      projectId
        ? loadLeadsPageApi(projectId, {
            limit: 50,
            q: q.trim() || undefined,
            status: statusFilter,
          })
        : Promise.resolve({ items: [], total: 0, next_cursor: null }),
  )

  const rows = leads.data?.items ?? []

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Pre-Sales"
        title="Pre-Sales Workspace"
        subtitle="Telecalling queue, structured lead qualification, and site visit scheduling."
        actions={
          <div className="flex gap-2">
            {canEdit && (
              <Link to="/crm/sales/leads">
                <Button variant="primary">
                  <Plus size={14} className="mr-1.5" />
                  New Lead / Qualify
                </Button>
              </Link>
            )}
            <Link to="/crm/sales/visits">
              <Button>
                <PhoneCall size={14} className="mr-1.5" />
                Site Visit Queue
              </Button>
            </Link>
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="Pre-Sales queue"
          value={tab}
          onChange={setTab}
          options={[
            { id: 'all', label: 'All Enquiries' },
            { id: 'new', label: 'New / Uncontacted' },
            { id: 'qualified', label: 'Qualified' },
            { id: 'followup', label: 'Follow-ups' },
          ]}
        />
        <SearchField
          placeholder="Search name, phone, source..."
          className="w-full sm:w-[260px]"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onClear={() => setQ('')}
        />
      </div>

      <Card>
        {!projectId ? (
          <EmptyState
            title="Select a project"
            description="Choose a project from the top bar to view its Pre-Sales queue."
          />
        ) : rows.length === 0 ? (
          <EmptyState
            title="No leads in this queue"
            description="New enquiries and telecalling follow-ups appear here."
          />
        ) : (
          <div className="divide-y divide-line">
            {rows.map((lead) => (
              <div
                key={lead.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <Link
                      to={`/crm/sales/leads/${lead.id}`}
                      className="text-subheading text-foreground-ink hover:text-brand hover:underline"
                    >
                      {lead.name}
                    </Link>
                    <Badge tone={lead.status === 'Qualified' ? 'success' : 'neutral'}>
                      {lead.status}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-caption text-foreground-muted">
                    {[lead.phone, lead.source_name, lead.owner_name ?? 'Unassigned']
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {lead.next_follow_up_at && (
                    <span className="text-caption text-foreground-muted">
                      Follow-up: {fmtDay(lead.next_follow_up_at)}
                    </span>
                  )}
                  <Link to={`/crm/sales/leads/${lead.id}`}>
                    <Button size="sm">Open &amp; Qualify</Button>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}
