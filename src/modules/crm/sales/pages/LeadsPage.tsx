import { useMemo, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { ChevronDown, Plus } from 'lucide-react'
import { listLists, type LeadList } from '@shared/api/audiences'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { Button, MenuItem, Popover } from '@shared/components'
import { AddLeadDrawer, BulkImportDrawer } from '../components/LeadFormDrawers'
import LogCallDrawer from '../components/LogCallDrawer'
import DeactivatedLeadsButton from '../components/DeactivatedLeads'
import { useLeadActions } from '../components/useLeadActions'
import DataListPage from '../list/DataListPage'
import { liveProjectId, type LiveState } from '../liveLeads'
import { listLeadRows } from '../services/leadService'
import { useDb } from '../store'
import {
  addToListAction,
  leadBulkActions,
  leadColumns,
  leadFilters,
  leadTabs,
  sourceBulkAction,
} from './leadConfig'
import { useSourceOptions } from '../useSourceOptions'

const NO_LISTS: readonly LeadList[] = []

export default function LeadsPage() {
  const db = useDb()
  const navigate = useNavigate()
  const rows = useMemo(() => listLeadRows(db), [db])
  const [callLead, setCallLead] = useState<string | null>(null)
  const [add, setAdd] = useState<'one' | 'bulk' | null>(null)
  const actions = useLeadActions()
  const { menu } = actions
  const columns = useMemo(() => leadColumns({ onCall: setCallLead, ...menu }), [menu])
  const sourceOptions = useSourceOptions()
  const filters = useMemo(() => leadFilters(sourceOptions), [sourceOptions])

  // Lists live on the server only: offered when the leads are live and the role may manage lists.
  const liveState = useOutletContext<LiveState | undefined>()
  const canList = useCan('marketing:campaign')
  const projectId = liveState === 'live' && canList ? liveProjectId() : null
  const loadedLists = useAsync(`lead-lists:${projectId ?? ''}`, () =>
    projectId ? listLists(projectId) : Promise.resolve(NO_LISTS),
  )
  const lists = loadedLists.data ?? NO_LISTS
  const bulkActions = useMemo(() => {
    const own = leadBulkActions.map((a) =>
      a.id === 'source' ? sourceBulkAction(sourceOptions) : a,
    )
    return projectId && lists.length > 0 ? [addToListAction(projectId, lists), ...own] : own
  }, [projectId, lists, sourceOptions])

  return (
    <>
      <DataListPage
        entity="lead"
        title="Leads"
        rows={rows}
        rowKey={(r) => r.id}
        tabs={leadTabs}
        defaultTab="all"
        columns={columns}
        filters={filters}
        bulkActions={bulkActions}
        headerActions={
          <>
            <DeactivatedLeadsButton />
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
          </>
        }
      />
      <LogCallDrawer
        leadId={callLead}
        onClose={() => setCallLead(null)}
        onSavedAndList={() => navigate('/crm/sales/leads')}
      />
      {actions.dialogs}
      <AddLeadDrawer open={add === 'one'} onClose={() => setAdd(null)} />
      <BulkImportDrawer open={add === 'bulk'} onClose={() => setAdd(null)} lists={lists} />
    </>
  )
}
