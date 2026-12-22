import { useEffect, useMemo, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { CalendarPlus, Search } from 'lucide-react'
import {
  Badge,
  Button,
  DataTable,
  Drawer,
  EmptyState,
  FormField,
  Input,
  Pagination,
  Select,
  Tabs,
  Text,
  useToast,
  type Column,
} from '@shared/components'
import ExportButton from '@shared/export/ExportButton'
import { errorMessage } from '@shared/api/client'
import { useCan } from '@shared/auth/useCan'
import { CURRENT_USER_ID } from '../constants'
import { fmtDateTime } from '../format'
import { loadProjectSiteVisits } from '../leadsApi'
import { liveProjectId, type LiveState } from '../liveLeads'
import { leadFullName } from '../services/leadService'
import { changeVisitStatus, saveSiteVisit } from '../services/liveEntityService'
import { mutate, useDb } from '../store'
import type { SiteVisit, SiteVisitStatus } from '../types'

type VisitRow = SiteVisit & {
  leadName: string
  leadPhone: string
  leadStatus: string
  hostName: string
}

const STATUS_TABS = [
  { id: 'all', label: 'All visits' },
  { id: 'Scheduled', label: 'Scheduled' },
  { id: 'Overdue', label: 'Overdue' },
  { id: 'Completed', label: 'Completed' },
  { id: 'No show', label: 'No show' },
  { id: 'Cancelled', label: 'Cancelled' },
]

function statusTone(status: SiteVisitStatus) {
  if (status === 'Completed') return 'success' as const
  if (status === 'Overdue') return 'danger' as const
  if (status === 'Cancelled' || status === 'No show') return 'neutral' as const
  return 'info' as const
}

export function ScheduleVisitDrawer({
  onClose,
  initialLeadId,
  initialLeadLabel,
}: {
  onClose: () => void
  initialLeadId?: string
  initialLeadLabel?: string
}) {
  const db = useDb()
  const toast = useToast()
  const leads = useMemo(() => {
    const base = db.leads.map((l) => ({
      id: l.id,
      label: `${leadFullName(l)} (${l.mobile || l.leadId})`,
    }))
    if (initialLeadId && !base.some((l) => l.id === initialLeadId)) {
      base.unshift({ id: initialLeadId, label: initialLeadLabel || initialLeadId })
    }
    return base
  }, [db.leads, initialLeadId, initialLeadLabel])
  const [leadLabel, setLeadLabel] = useState(
    () =>
      (initialLeadId ? leads.find((l) => l.id === initialLeadId)?.label : undefined) ??
      leads[0]?.label ??
      '',
  )
  const [when, setWhen] = useState('')
  const [hostName, setHostName] = useState(
    db.users.find((u) => u.id === CURRENT_USER_ID)?.name ?? db.users[0]?.name ?? '',
  )
  const [busy, setBusy] = useState(false)

  const selectedLead = leads.find((l) => l.label === leadLabel) ?? leads[0]
  const selectedHost = db.users.find((u) => u.name === hostName) ?? db.users[0]

  const save = async () => {
    if (!selectedLead || !when || !selectedHost) return
    setBusy(true)
    try {
      await saveSiteVisit(CURRENT_USER_ID, selectedLead.id, {
        scheduledAt: when,
        assignedToId: selectedHost.id,
      })
      toast('Site visit scheduled')
      onClose()
    } catch (error) {
      toast(errorMessage(error))
      setBusy(false)
    }
  }

  return (
    <Drawer
      open
      title="Schedule site visit"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!selectedLead || !when || !selectedHost || busy}
            onClick={() => void save()}
          >
            Schedule visit
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <FormField label="Lead" required>
          <Select
            aria-label="Lead"
            options={leads.map((l) => l.label)}
            value={leadLabel}
            onChange={(e) => setLeadLabel(e.target.value)}
          />
        </FormField>
        <FormField label="Date & time" required>
          <Input
            aria-label="Date & time"
            type="datetime-local"
            value={when}
            onChange={(e) => setWhen(e.target.value)}
          />
        </FormField>
        <FormField label="Assigned host">
          <Select
            aria-label="Assigned host"
            options={db.users.map((u) => u.name)}
            value={hostName}
            onChange={(e) => setHostName(e.target.value)}
          />
        </FormField>
      </div>
    </Drawer>
  )
}

/** Consolidated Schedule Site Visits screen under Sales. */
export default function SiteVisitsPage() {
  const db = useDb()
  const toast = useToast()
  const liveState = useOutletContext<LiveState | undefined>()
  const projectId = liveState === 'live' || liveState === undefined ? liveProjectId() : null
  const canEdit = useCan('sales:edit') || (liveState !== undefined && liveState !== 'live')
  const [tab, setTab] = useState('all')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(20)
  const [scheduling, setScheduling] = useState(false)

  useEffect(() => {
    if (!projectId) return
    let active = true
    void loadProjectSiteVisits(projectId, rowsPerPage)
      .then((visits) => {
        if (!active) return
        mutate((draft) => {
          draft.siteVisits = visits
        })
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [projectId, rowsPerPage])

  const rows = useMemo<VisitRow[]>(() => {
    const byLead = new Map(db.leads.map((l) => [l.id, l]))
    const byUser = new Map(db.users.map((u) => [u.id, u.name]))
    const needle = query.trim().toLowerCase()
    return db.siteVisits
      .map((v) => {
        const lead = byLead.get(v.entityId)
        return {
          ...v,
          leadName: lead ? leadFullName(lead) : 'Unknown lead',
          leadPhone: lead?.mobile ?? '—',
          leadStatus: lead?.status ?? '—',
          hostName: byUser.get(v.assignedToId) ?? 'Unassigned',
        }
      })
      .filter((r) => (tab === 'all' ? true : r.status === tab))
      .filter((r) =>
        needle ? `${r.leadName} ${r.leadPhone} ${r.hostName}`.toLowerCase().includes(needle) : true,
      )
      .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt))
  }, [db.siteVisits, db.leads, db.users, tab, query])

  const columns: Column<VisitRow>[] = [
    {
      id: 'lead',
      header: 'Lead',
      render: (r) => (
        <div>
          <Link
            to={`/crm/sales/leads/${r.entityId}`}
            className="font-medium text-info hover:underline"
          >
            {r.leadName}
          </Link>
          <div className="text-caption text-foreground-muted">{r.leadPhone}</div>
        </div>
      ),
    },
    {
      id: 'scheduledAt',
      header: 'Scheduled Date & Time',
      render: (r) => fmtDateTime(r.scheduledAt),
    },
    {
      id: 'host',
      header: 'Host',
      render: (r) => r.hostName,
    },
    {
      id: 'status',
      header: 'Status',
      render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge>,
    },
    {
      id: 'notes',
      header: 'Notes',
      render: (r) => r.notes || '—',
    },
    {
      id: 'action',
      header: 'Update outcome',
      render: (r) =>
        r.status === 'Scheduled' || r.status === 'Overdue' ? (
          <Select
            aria-label={`Outcome for ${r.leadName}`}
            className="w-[155px]"
            placeholder="Record outcome"
            options={['Completed', 'No show', 'Cancelled']}
            value=""
            onChange={(e) =>
              void changeVisitStatus(CURRENT_USER_ID, r, e.target.value as SiteVisitStatus).catch(
                (error: unknown) => toast(errorMessage(error)),
              )
            }
          />
        ) : (
          <span className="text-caption text-foreground-muted">—</span>
        ),
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Text as="h1" variant="heading">
            Schedule Site Visits
          </Text>
          <p className="text-desc text-foreground-muted">
            Plan upcoming property visits and track completion outcomes across leads.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportButton
            filename="site-visits"
            rows={rows}
            columns={[
              { header: 'Lead', value: (r) => r.leadName },
              { header: 'Mobile', value: (r) => r.leadPhone },
              { header: 'Scheduled date & time', value: (r) => fmtDateTime(r.scheduledAt) },
              { header: 'Host', value: (r) => r.hostName },
              { header: 'Status', value: (r) => r.status },
              { header: 'Notes', value: (r) => r.notes },
            ]}
          />
          {canEdit && db.leads.length > 0 && rows.length > 0 && (
            <Button variant="primary" onClick={() => setScheduling(true)}>
              <CalendarPlus size={14} className="mr-1.5" /> Schedule site visit
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          items={STATUS_TABS}
          active={tab}
          onChange={(v) => {
            setTab(v)
            setPage(1)
          }}
        />
        <div className="relative w-full max-w-xs">
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-foreground-muted"
          />
          <Input
            aria-label="Search site visits"
            placeholder="Search lead, mobile, host..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setPage(1)
            }}
            className="pl-8"
          />
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="No site visits scheduled"
          description="Schedule a visit for an active lead to coordinate property tours."
          action={
            canEdit && db.leads.length > 0 ? (
              <Button variant="primary" onClick={() => setScheduling(true)}>
                Schedule site visit
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={rows.slice((page - 1) * rowsPerPage, page * rowsPerPage)}
            rowKey={(r) => r.id}
          />
          <Pagination
            page={page}
            rows={rowsPerPage}
            total={rows.length}
            rowOptions={[20, 50, 100]}
            onPage={setPage}
            onRows={(r) => {
              setRowsPerPage(r)
              setPage(1)
            }}
          />
        </>
      )}

      {scheduling && <ScheduleVisitDrawer onClose={() => setScheduling(false)} />}
    </div>
  )
}
