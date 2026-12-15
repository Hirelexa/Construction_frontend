import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAsync } from '@shared/api/useAsync'
import LogCallDrawer from '../sales/components/LogCallDrawer'
import DeactivatedLeadsButton from '../sales/components/DeactivatedLeads'
import { useLeadActions } from '../sales/components/useLeadActions'
import { loadLiveLeadPage } from '../sales/leadsApi'
import DataListPage from '../sales/list/DataListPage'
import { leadBulkActions, leadFilters, leadTabs, sourceBulkAction } from '../sales/pages/leadConfig'
import { useSourceOptions } from '../sales/useSourceOptions'
import { listLeadRows } from '../sales/services/leadService'
import { replaceLeads, useDb } from '../sales/store'
import { channelLeadColumns } from './channelLeadColumns'
import { leadIsFromChannel } from './groups'

/**
 * The leads one channel brought in, in the same table Sales uses (tabs, filters, columns, export,
 * bulk actions, paging). Paginates on the server (`limit=20`) by `source_id`.
 */
export default function ChannelLeads({
  channel,
  projectId,
  sourceId,
  rev = 0,
}: {
  channel: string
  projectId?: string
  sourceId?: string
  rev?: number
}) {
  const db = useDb()
  const [params] = useSearchParams()
  const page = Math.max(1, Number(params.get('page')) || 1)
  const pageRows = Number(params.get('rows')) || 20
  const filterKey = `${projectId ?? 'none'}:${sourceId ?? 'none'}:${pageRows}:${rev}`
  const [cursors, setCursors] = useState<{ key: string; map: Record<number, string | undefined> }>({
    key: filterKey,
    map: {},
  })
  const cursorMap = cursors.key === filterKey ? cursors.map : {}
  const [callLead, setCallLead] = useState<string | null>(null)

  const cursor = page > 1 ? cursorMap[page] : undefined
  const serverPage = useAsync(
    `channel-leads:${filterKey}:${page}:${cursor ?? ''}`,
    async () => {
      if (!projectId || !sourceId) return null
      const res = await loadLiveLeadPage(projectId, {
        sourceId,
        limit: pageRows,
        cursor,
      })
      if (res.nextCursor) {
        setCursors((prev) => {
          const base = prev.key === filterKey ? prev.map : {}
          if (base[page + 1] === res.nextCursor) return prev
          return { key: filterKey, map: { ...base, [page + 1]: res.nextCursor! } }
        })
      }
      replaceLeads(res.leads, [...db.users, ...res.owners])
      return res
    },
  )

  const rows = useMemo(
    () =>
      projectId && sourceId
        ? listLeadRows(db)
        : listLeadRows(db).filter((l) => leadIsFromChannel(l, channel)),
    [db, channel, projectId, sourceId],
  )
  const actions = useLeadActions()
  const { menu } = actions
  const columns = useMemo(() => channelLeadColumns({ onCall: setCallLead, ...menu }), [menu])
  const sourceOptions = useSourceOptions()
  const filters = useMemo(() => leadFilters(sourceOptions), [sourceOptions])
  // Emailing, drip campaigns and AI calls only write a made-up note today, so they are not offered.
  const bulkActions = useMemo(
    () =>
      leadBulkActions
        .filter((a) => !['email', 'drip', 'ai'].includes(a.id))
        .map((a) => (a.id === 'source' ? sourceBulkAction(sourceOptions) : a)),
    [sourceOptions],
  )

  return (
    <section aria-label={`Leads from ${channel}`} className="flex flex-col gap-2">
      <p className="text-caption text-foreground-muted">
        Every lead from {channel}, whatever its date. The numbers above cover only the dates chosen.
      </p>
      <DataListPage
        embedded
        storageKey="channel-leads"
        entity="lead"
        title={`Leads from ${channel}`}
        rows={rows}
        rowKey={(r) => r.id}
        tabs={leadTabs}
        defaultTab="all"
        columns={columns}
        filters={filters}
        bulkActions={bulkActions}
        headerActions={<DeactivatedLeadsButton />}
        serverTotal={projectId && sourceId ? (serverPage.data?.total ?? rows.length) : undefined}
      />
      {actions.dialogs}
      <LogCallDrawer leadId={callLead} onClose={() => setCallLead(null)} />
    </section>
  )
}
