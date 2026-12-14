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
  Pagination,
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
import { fmtDateTime } from '../sales/format'
import { loadProjectSiteVisits } from '../sales/leadsApi'
import { liveProjectId, useLiveLeads } from '../sales/liveLeads'
import SiteVisitsPage, { ScheduleVisitDrawer } from '../sales/pages/SiteVisitsPage'
import type { SiteVisit } from '../sales/types'

type PreSalesLeadRow = {
  id: string
  lead_number: string
  first_name: string
  last_name: string
  phone: string | null
  source_name: string | null
  sub_source_name: string | null
  partner_id?: string | null
  partner_name?: string | null
  owner_name: string | null
  status: string
  rating?: string | null
  temperature_band?: string | null
  site_visit_count?: number | null
  next_follow_up_at: string | null
}

type PreSalesTab = 'all' | 'new' | 'mine' | 'qualified' | 'followup' | 'visits'

function HighlightMatch({ text, query }: { text: string; query: string }) {
  const q = query.trim()
  if (!q) return <>{text}</>
  const idx = text.toLowerCase().indexOf(q.toLowerCase())
  if (idx < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, idx)}
      <mark className="rounded bg-amber-200/80 px-0.5 text-foreground-ink">
        {text.slice(idx, idx + q.length)}
      </mark>
      {text.slice(idx + q.length)}
    </>
  )
}

export default function PreSalesModule() {
  const liveState = useLiveLeads()
  const projectId = liveState === 'live' ? liveProjectId() : liveProjectId()
  const user = useSession()
  const canPresalesEdit = useCan('presales:edit')
  const canSalesEdit = useCan('sales:edit')
  const canEdit = canPresalesEdit || canSalesEdit
  const [tab, setTab] = useState<PreSalesTab>('all')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(20)
  const [rev, setRev] = useState(0)
  const [add, setAdd] = useState<'one' | 'bulk' | null>(null)
  const [scheduleLeadId, setScheduleLeadId] = useState<string | null>(null)

  const statusFilter =
    tab === 'new' ? 'Not Contacted' : tab === 'qualified' ? 'Qualified' : undefined

  const leads = useAsync<{ items: PreSalesLeadRow[]; total: number }>(
    `presales:${projectId ?? 'none'}:${tab}:${q}:${page}:${rowsPerPage}:${rev}`,
    () => {
      if (!projectId || tab === 'visits') return Promise.resolve({ items: [], total: 0 })
      const params = new URLSearchParams({
        limit: String(rowsPerPage),
        offset: String((page - 1) * rowsPerPage),
      })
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

  const visits = useAsync<SiteVisit[]>(
    `presales-visits:${projectId ?? 'none'}:${rev}`,
    () => (projectId && tab !== 'visits' ? loadProjectSiteVisits(projectId).catch(() => []) : Promise.resolve([])),
  )

  const visitByLead = new Map<string, SiteVisit>()
  const visitStatsByLead = new Map<string, { total: number; completed: number; scheduled: number }>()
  for (const v of visits.data ?? []) {
    const stats = visitStatsByLead.get(v.entityId) ?? { total: 0, completed: 0, scheduled: 0 }
    stats.total += 1
    if (v.status === 'Completed') stats.completed += 1
    if (v.status === 'Scheduled') stats.scheduled += 1
    visitStatsByLead.set(v.entityId, stats)

    const existing = visitByLead.get(v.entityId)
    if (!existing || v.status === 'Scheduled' || v.scheduledAt > existing.scheduledAt) {
      visitByLead.set(v.entityId, v)
    }
  }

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
            onChange={(v) => {
              setTab(v)
              setPage(1)
            }}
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
                onChange={(e) => {
                  setQ(e.target.value)
                  setPage(1)
                }}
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
          <>
            <Card className="overflow-x-auto p-0">
            <table className="w-full text-left text-body">
              <thead className="border-b border-line bg-canvas/60 text-caption font-semibold text-foreground-muted">
                <tr>
                  <th className="px-4 py-3">Lead #</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Sub Source</th>
                  <th className="px-4 py-3">Pre-Sales Owner</th>
                  <th className="px-4 py-3">Next Follow-Up</th>
                  <th className="px-4 py-3">Site Visit</th>
                  <th className="px-4 py-3">Temperature</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((lead) => {
                  const visit = visitByLead.get(lead.id)
                  const stats = visitStatsByLead.get(lead.id)
                  const totalVisits = stats?.total ?? lead.site_visit_count ?? 0
                  const temp = lead.temperature_band || lead.rating || 'Cold'
                  const displayStatus =
                    visit?.status === 'Scheduled' && lead.status === 'Not Contacted'
                      ? 'Site Visit Scheduled'
                      : lead.status
                  const fullName = `${lead.first_name} ${lead.last_name}`.trim() || 'Unnamed'
                  const subSourceText = lead.sub_source_name || lead.partner_name || ''
                  const ownerText = lead.owner_name ?? 'Unassigned'
                  const term = q.trim().toLowerCase()
                  const matchedOn = term
                    ? ([
                        ['Name', fullName],
                        ['Phone', lead.phone ?? ''],
                        ['Lead #', lead.lead_number],
                        ['Source', lead.source_name ?? ''],
                        ['Sub Source', subSourceText],
                        ['Owner', ownerText],
                      ] as const)
                        .filter(([, val]) => val.toLowerCase().includes(term))
                        .map(([label]) => label)
                    : []
                  return (
                  <tr key={lead.id} className="hover:bg-canvas/40">
                    <td className="px-4 py-3 font-mono text-caption text-foreground-muted">
                      <HighlightMatch text={lead.lead_number} query={q} />
                    </td>
                    <td className="px-4 py-3 font-medium text-foreground-ink">
                      <Link
                        to={`/crm/sales/leads/${lead.id}`}
                        className="hover:text-brand hover:underline"
                      >
                        <HighlightMatch text={fullName} query={q} />
                      </Link>
                      {matchedOn.length > 0 && (
                        <div className="mt-0.5 text-[11px] font-normal text-foreground-muted">
                          Matched: <span className="font-medium text-brand">{matchedOn.join(', ')}</span>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-caption">
                      <HighlightMatch text={lead.phone ?? '—'} query={q} />
                    </td>
                    <td className="px-4 py-3 text-caption">
                      <HighlightMatch text={lead.source_name ?? '—'} query={q} />
                    </td>
                    <td className="px-4 py-3 text-caption">
                      {lead.sub_source_name ? (
                        <HighlightMatch text={lead.sub_source_name} query={q} />
                      ) : lead.partner_name ? (
                        lead.partner_id ? (
                          <Link
                            to={`/crm/partners/${lead.partner_id}`}
                            className="text-brand hover:underline"
                          >
                            <HighlightMatch text={lead.partner_name} query={q} />
                          </Link>
                        ) : (
                          <HighlightMatch text={lead.partner_name} query={q} />
                        )
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3 text-caption">
                      <HighlightMatch text={ownerText} query={q} />
                    </td>
                    <td className="px-4 py-3 text-caption">
                      {lead.next_follow_up_at ? fmtDay(lead.next_follow_up_at) : '—'}
                    </td>
                    <td className="px-4 py-3 text-caption">
                      {visit ? (
                        <button
                          type="button"
                          onClick={() => setTab('visits')}
                          className="flex flex-col items-start gap-0.5 text-left hover:underline"
                        >
                          <Badge
                            tone={
                              visit.status === 'Completed'
                                ? 'success'
                                : visit.status === 'Overdue'
                                  ? 'danger'
                                  : visit.status === 'Scheduled'
                                    ? 'info'
                                    : 'neutral'
                            }
                          >
                            {visit.status} · {fmtDateTime(visit.scheduledAt)}
                          </Badge>
                          <span className="text-[11px] text-foreground-muted">
                            {totalVisits} {totalVisits === 1 ? 'visit' : 'visits'}
                            {stats && stats.completed > 0 ? ` (${stats.completed} completed)` : ''}
                          </span>
                        </button>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        tone={
                          temp === 'Hot'
                            ? 'danger'
                            : temp === 'Warm'
                              ? 'warning'
                              : 'info'
                        }
                      >
                        {temp}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        tone={
                          displayStatus === 'Qualified'
                            ? 'success'
                            : displayStatus === 'Site Visit Scheduled'
                              ? 'info'
                              : 'neutral'
                        }
                      >
                        {displayStatus}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <Link to={`/crm/sales/leads/${lead.id}`}>
                          <Button size="sm">Engage</Button>
                        </Link>
                        {canEdit && (
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => setScheduleLeadId(lead.id)}
                          >
                            {visit ? '+ New visit' : 'Schedule site visit'}
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                  )
                })}
              </tbody>
            </table>
          </Card>
          <Pagination
            page={page}
            rows={rowsPerPage}
            total={leads.data?.total ?? rows.length}
            rowOptions={[20, 50, 100]}
            onPage={setPage}
            onRows={(r) => {
              setRowsPerPage(r)
              setPage(1)
            }}
          />
        </>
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
        {scheduleLeadId && (
          <ScheduleVisitDrawer
            initialLeadId={scheduleLeadId}
            onClose={() => {
              setScheduleLeadId(null)
              setRev((r) => r + 1)
            }}
          />
        )}
      </div>
    </ToastProvider>
  )
}
