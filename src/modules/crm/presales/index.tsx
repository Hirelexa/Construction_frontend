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
import { authedFetch } from '@shared/auth/authedFetch'
import { useCan } from '@shared/auth/useCan'
import { useAsync } from '@shared/api/useAsync'
import { fmtDay } from '@shared/utils/format'
import { liveProjectId } from '../sales/liveLeads'

type PreSalesLeadRow = {
  id: string
  lead_number: string
  first_name: string
  last_name: string
  phone: string | null
  source_name: string | null
  owner_name: string | null
  status: string
  next_follow_up_at: string | null
}

type PreSalesTab = 'all' | 'new' | 'qualified' | 'followup'

export default function PreSalesModule() {
  const projectId = liveProjectId()
  const canPresalesEdit = useCan('presales:edit')
  const canSalesEdit = useCan('sales:edit')
  const canEdit = canPresalesEdit || canSalesEdit
  const [tab, setTab] = useState<PreSalesTab>('all')
  const [q, setQ] = useState('')

  const statusFilter =
    tab === 'new' ? 'Not Contacted' : tab === 'qualified' ? 'Qualified' : undefined

  const leads = useAsync<{ items: PreSalesLeadRow[]; total: number }>(
    `presales:${projectId ?? 'none'}:${tab}:${q}`,
    () => {
      if (!projectId) return Promise.resolve({ items: [], total: 0 })
      const params = new URLSearchParams({ limit: '50' })
      if (q.trim()) params.set('q', q.trim())
      if (statusFilter) params.set('status', statusFilter)
      return authedFetch<{ items: PreSalesLeadRow[]; total: number }>(
        `/projects/${projectId}/leads?${params.toString()}`,
      )
    },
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
            {rows.map((lead) => {
              const name = [lead.first_name, lead.last_name].filter(Boolean).join(' ') || lead.lead_number
              return (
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
                        {name}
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
              )
            })}
          </div>
        )}
      </Card>
    </div>
  )
}
