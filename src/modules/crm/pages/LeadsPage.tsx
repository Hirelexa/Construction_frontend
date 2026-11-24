import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlarmClock, ChevronDown, Plus, Target } from 'lucide-react'
import { Button, MenuItem, Popover } from '@shared/components'
import { AddLeadDrawer, BulkImportDrawer } from '../components/LeadFormDrawers'
import LogCallDrawer from '../components/LogCallDrawer'
import DataListPage from '../list/DataListPage'
import { listLeadRows } from '../services/leadService'
import { useDb } from '../store'
import SalesOverview from './SalesOverview'
import { salesFigures, salesHeadline } from './salesFigures'
import { leadBulkActions, leadColumns, leadFilters, leadTabs } from './leadConfig'

export default function LeadsPage() {
  const db = useDb()
  const navigate = useNavigate()
  const rows = useMemo(() => listLeadRows(db), [db])
  const figures = useMemo(() => salesFigures(db), [db])
  const [callLead, setCallLead] = useState<string | null>(null)
  const [add, setAdd] = useState<'one' | 'bulk' | null>(null)
  const columns = useMemo(() => leadColumns({ onCall: setCallLead }), [])
  const filters = useMemo(() => leadFilters(), [])

  return (
    <>
      <DataListPage
        entity="lead"
        title="Leads"
        headline={salesHeadline(figures)}
        subtitle={`${figures.leads.toLocaleString('en-IN')} leads have produced ${figures.opps} opportunities and ${figures.won} wins. Every enquiry is listed below with its owner, status and follow-ups.`}
        kpis={[
          {
            label: 'Open opportunities',
            icon: Target,
            tone: 'var(--color-brand)',
            value: String(figures.open),
            note: `of ${figures.opps} raised`,
          },
          {
            label: 'Overdue follow-ups',
            icon: AlarmClock,
            tone: 'var(--color-danger)',
            value: String(figures.overdue),
            note: 'Past their follow-up date',
          },
        ]}
        overview={<SalesOverview db={db} />}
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
