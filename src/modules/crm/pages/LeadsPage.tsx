import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronDown, Plus } from 'lucide-react'
import { Button, MenuItem, Popover } from '@shared/components'
import { AddLeadDrawer, BulkImportDrawer } from '../components/LeadFormDrawers'
import LogCallDrawer from '../components/LogCallDrawer'
import DataListPage from '../list/DataListPage'
import { listLeadRows } from '../services/leadService'
import { useDb } from '../store'
import { leadBulkActions, leadColumns, leadFilters, leadTabs } from './leadConfig'

export default function LeadsPage() {
  const db = useDb()
  const navigate = useNavigate()
  const rows = useMemo(() => listLeadRows(db), [db])
  const [callLead, setCallLead] = useState<string | null>(null)
  const [add, setAdd] = useState<'one' | 'bulk' | null>(null)
  const columns = useMemo(() => leadColumns({ onCall: setCallLead }), [])
  const filters = useMemo(() => leadFilters(), [])

  return (
    <>
      <DataListPage
        entity="lead"
        title="Leads"
        subtitle="All enquiries across channels, with assigned owner, qualification status and scheduled follow-ups."
        rows={rows}
        rowKey={(r) => r.id}
        tabs={leadTabs}
        defaultTab="all"
        columns={columns}
        filters={filters}
        bulkActions={leadBulkActions}
        headerActions={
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
        }
      />
      <LogCallDrawer
        leadId={callLead}
        onClose={() => setCallLead(null)}
        onSavedAndList={() => navigate('/crm/leads')}
      />
      <AddLeadDrawer open={add === 'one'} onClose={() => setAdd(null)} />
      <BulkImportDrawer open={add === 'bulk'} onClose={() => setAdd(null)} />
    </>
  )
}
