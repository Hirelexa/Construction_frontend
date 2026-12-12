import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, PhoneCall, Plus } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  MenuItem,
  PageHeader,
  Popover,
  SearchField,
  Segmented,
  ToastProvider,
} from '@shared/components'
import { authedFetch } from '@shared/auth/authedFetch'
import { useSession } from '@shared/auth/session'
import { useCan } from '@shared/auth/useCan'
import { useAsync } from '@shared/api/useAsync'
import { fmtDay } from '@shared/utils/format'
import { AddLeadDrawer, BulkImportDrawer } from '../sales/components/LeadFormDrawers'
import { liveProjectId, useLiveLeads } from '../sales/liveLeads'
import SiteVisitsPage from '../sales/pages/SiteVisitsPage'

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

type PreSalesTab = 'all' | 'new' | 'mine' | 'qualified' | 'followup' | 'visits'

export default function PreSalesModule() {
  const liveState = useLiveLeads()
  const projectId = liveState === 'live' ? liveProjectId() : liveProjectId()
  const user = useSession()
  const canPresalesEdit = useCan('presales:edit')
  const canSalesEdit = useCan('sales:edit')
  const canEdit = canPresalesEdit || canSalesEdit
  const [tab, setTab] = useState<PreSalesTab>('all')
  const [q, setQ] = useState('')
  const [rev, setRev] = useState(0)
  const [add, setAdd] = useState<'one' | 'bulk' | null>(null)

  const statusFilter =
    tab === 'new' ? 'Not Contacted' : tab === 'qualified' ? 'Qualified' : undefined

  const leads = useAsync<{ items: PreSalesLeadRow[]; total: number }>(
    `presales:${projectId ?? 'none'}:${tab}:${q}:${rev}`,
    () => {
      if (!projectId || tab === 'visits') return Promise.resolve({ items: [], total: 0 })
      const params = new URLSearchParams({ limit: '50' })
      if (statusFilter) params.set('status', statusFilter)
      if (tab === 'mine' && user?.id) params.set('owner_id', user.id)
      if (tab === 'followup') params.set('follow_up_due', 'true')
      if (q.trim()) params.set('q', q.trim())
      return authedFetch<{ items: PreSalesLeadRow[]; total: number }>(
        `/projects/${projectId}/leads?${params.toString()}`,
      )
    },
  )

  const rows = leads.data?.items ?? []

  return (
    <ToastProvider>
      <div className="flex flex-col gap-5">
        <PageHeader
          eyebrow="CRM · Pre-Sales"
          title="Pre-Sales Qualification & Follow-Ups"
          subtitle="Qualify incoming leads, manage personal follow-ups, and schedule site visits before handing off to Sales."
          actions={
            canEdit ? (
              <Popover
                align="right"
                trigger={({ toggle }) => (
                  <Button variant="primary" size="lg" onClick={toggle}>
                    <Plus size={14} className="mr-2" /> Add lead{' '}
                    <ChevronDown size={14} className="ml-2" />
                  </Button>
                )}
              >
                {(close) => (
                  <>
                    <MenuItem onClick={() => (close(), setAdd('one'))}>Add one lead</MenuItem>
                    <MenuItem onClick={() => (close(), setAdd('bulk'))}>Bulk import</MenuItem>
                  </>
                )}
              </Popover>
            ) : undefined
          }
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented<PreSalesTab>
            value={tab}
            onChange={setTab}
            options={[
              { id: 'all', label: 'All Leads' },
              { id: 'new', label: 'New Leads' },
              { id: 'mine', label: 'My Leads' },
              { id: 'qualified', label: 'Qualified Leads' },
              { id: 'followup', label: 'Follow-ups' },
              { id: 'visits', label: 'Site Visit Scheduling' },
            ]}
          />
          {tab !== 'visits' && (
            <div className="w-full sm:w-[280px]">
              <SearchField
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search name, phone, or lead #"
              />
            </div>
          )}
        </div>

        {tab === 'visits' ? (
          <SiteVisitsPage />
        ) : !projectId ? (
          <Card>
            <EmptyState
              icon={<PhoneCall size={28} />}
              title="Select a project to view Pre-Sales"
              description="Pre-Sales queues load live leads for the active project."
            />
          </Card>
        ) : leads.loading ? (
          <Card className="p-6 text-body text-foreground-muted">Loading pre-sales queue…</Card>
        ) : rows.length === 0 ? (
          <Card>
            <EmptyState
              icon={<PhoneCall size={28} />}
              title="No leads in this Pre-Sales queue"
              description="Try another filter or add/import new leads from Marketing or Sales."
            />
          </Card>
        ) : (
          <Card className="overflow-x-auto p-0">
            <table className="w-full text-left text-body">
              <thead className="border-b border-line bg-canvas/60 text-caption font-semibold text-foreground-muted">
                <tr>
                  <th className="px-4 py-3">Lead #</th>
                  <th className="px-4 py-3">Prospect</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Pre-Sales Owner</th>
                  <th className="px-4 py-3">Next Follow-Up</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((lead) => (
                  <tr key={lead.id} className="hover:bg-canvas/40">
                    <td className="px-4 py-3 font-mono text-caption text-foreground-muted">
                      {lead.lead_number}
                    </td>
                    <td className="px-4 py-3 font-medium text-foreground-ink">
                      <Link
                        to={`/crm/sales/leads/${lead.id}`}
                        className="hover:text-brand hover:underline"
                      >
                        {`${lead.first_name} ${lead.last_name}`.trim() || 'Unnamed'}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-caption">{lead.phone ?? '—'}</td>
                    <td className="px-4 py-3 text-caption">{lead.source_name ?? '—'}</td>
                    <td className="px-4 py-3 text-caption">{lead.owner_name ?? 'Unassigned'}</td>
                    <td className="px-4 py-3 text-caption">
                      {lead.next_follow_up_at ? fmtDay(lead.next_follow_up_at) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={lead.status === 'Qualified' ? 'success' : 'neutral'}>
                        {lead.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link to={`/crm/sales/leads/${lead.id}`}>
                        <Button size="sm">Qualify / Visit</Button>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
        <AddLeadDrawer
          open={add === 'one'}
          onClose={() => {
            setAdd(null)
            setRev((r) => r + 1)
          }}
        />
        <BulkImportDrawer
          open={add === 'bulk'}
          onClose={() => {
            setAdd(null)
            setRev((r) => r + 1)
          }}
          lists={[]}
        />
      </div>
    </ToastProvider>
  )
}
