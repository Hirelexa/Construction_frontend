import { useMemo, useState } from 'react'
import LogCallDrawer from '../sales/components/LogCallDrawer'
import DataListPage from '../sales/list/DataListPage'
import { useLiveLeads } from '../sales/liveLeads'
import { leadBulkActions, leadFilters, leadTabs } from '../sales/pages/leadConfig'
import { listLeadRows } from '../sales/services/leadService'
import { useDb } from '../sales/store'
import { channelLeadColumns } from './channelLeadColumns'
import { leadIsFromChannel } from './groups'

/**
 * The leads one channel brought in, in the same table Sales uses (tabs, filters, columns, export,
 * bulk actions, paging). The rows are the project's real leads, narrowed to this channel.
 */
export default function ChannelLeads({ channel }: { channel: string }) {
  useLiveLeads() // loads this project's real leads into the Sales store
  const db = useDb()
  const [callLead, setCallLead] = useState<string | null>(null)
  const rows = useMemo(
    () => listLeadRows(db).filter((l) => leadIsFromChannel(l, channel)),
    [db, channel],
  )
  const columns = useMemo(() => channelLeadColumns({ onCall: setCallLead }), [])
  const filters = useMemo(() => leadFilters(), [])
  // Emailing, drip campaigns and AI calls only write a made-up note today, so they are not offered.
  const bulkActions = useMemo(
    () => leadBulkActions.filter((a) => !['email', 'drip', 'ai'].includes(a.id)),
    [],
  )

  return (
    <section aria-label={`Leads from ${channel}`}>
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
      />
      <LogCallDrawer leadId={callLead} onClose={() => setCallLead(null)} />
    </section>
  )
}
