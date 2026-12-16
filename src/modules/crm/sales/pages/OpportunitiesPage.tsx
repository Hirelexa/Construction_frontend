import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { LayoutGrid, List } from 'lucide-react'
import { useCan } from '@shared/auth/useCan'
import { Badge, Button } from '@shared/components'
import { CURRENT_USER_ID, STAGES } from '../constants'
import LogCallDrawer from '../components/LogCallDrawer'
import DataListPage from '../list/DataListPage'
import { listOpportunityRows, moveStage, type OppRow } from '../services/opportunityService'
import { useDb } from '../store'
import { oppBulkActions, oppColumns, oppFilters, oppSourceBulkAction, oppTabs } from './oppConfig'
import { useSourceOptions } from '../useSourceOptions'
import type { OpportunityStage } from '../types'

function Board({ rows, canEdit }: { rows: OppRow[]; canEdit: boolean }) {
  const [dragging, setDragging] = useState<string | null>(null)
  return (
    <div className="thin-scroll flex gap-3 overflow-x-auto pb-2">
      {STAGES.map((stage) => {
        const items = rows.filter((r) => r.stage === stage)
        return (
          <section
            key={stage}
            aria-label={stage}
            onDragOver={(e) => canEdit && e.preventDefault()}
            onDrop={() => {
              if (canEdit && dragging) moveStage(CURRENT_USER_ID, dragging, stage as OpportunityStage)
              setDragging(null)
            }}
            className="w-[260px] shrink-0 rounded-card border border-line bg-surface p-2"
          >
            <h3 className="mb-2 flex items-center justify-between text-subheading">
              {stage} <Badge>{items.length}</Badge>
            </h3>
            <ul className="flex max-h-[60vh] flex-col gap-2 overflow-y-auto">
              {items.slice(0, 50).map((r) => (
                <li
                  key={r.id}
                  draggable={canEdit}
                  onDragStart={() => canEdit && setDragging(r.id)}
                  className="rounded-control border border-line bg-canvas p-2 text-body"
                >
                  <div className="font-medium">{r.name}</div>
                  <div className="text-caption text-foreground-muted">
                    {r.opportunityId} · {r.configuration} · {r.preferredBudget}
                  </div>
                  {canEdit && (
                    <label className="text-caption">
                      <span className="sr-only">Move {r.name} to stage</span>
                      <select
                        className="mt-1 w-full rounded-control border border-line-input bg-surface"
                        value={r.stage}
                        onChange={(e) =>
                          moveStage(CURRENT_USER_ID, r.id, e.target.value as OpportunityStage)
                        }
                      >
                        {STAGES.map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </label>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

export default function OpportunitiesPage() {
  const db = useDb()
  const canEdit = useCan('sales:edit')
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'board' ? 'board' : 'list'
  const rows = useMemo(() => listOpportunityRows(db), [db])
  const [callLead, setCallLead] = useState<string | null>(null)
  const columns = useMemo(() => oppColumns({ onCall: setCallLead }), [])
  const sourceOptions = useSourceOptions()
  const filters = useMemo(() => oppFilters(sourceOptions), [sourceOptions])
  const bulkActions = useMemo(
    () =>
      canEdit
        ? oppBulkActions.map((a) => (a.id === 'source' ? oppSourceBulkAction(sourceOptions) : a))
        : [],
    [canEdit, sourceOptions],
  )
  const setView = (v: 'list' | 'board') => {
    const next = new URLSearchParams(params)
    next.set('view', v)
    setParams(next, { replace: true })
  }

  return (
    <>
      <DataListPage
        entity="opportunity"
        title="Opportunities"
        rows={rows}
        rowKey={(r) => r.id}
        tabs={oppTabs}
        defaultTab="open"
        columns={columns}
        filters={filters}
        bulkActions={bulkActions}
        board={view === 'board' ? (filtered) => <Board rows={filtered} canEdit={canEdit} /> : undefined}
        headerActions={
          <div role="group" aria-label="View" className="flex gap-1">
            <Button
              aria-label="List view"
              aria-pressed={view === 'list'}
              onClick={() => setView('list')}
            >
              <List size={16} />
            </Button>
            <Button
              aria-label="Board view"
              aria-pressed={view === 'board'}
              onClick={() => setView('board')}
            >
              <LayoutGrid size={16} />
            </Button>
          </div>
        }
      />
      <LogCallDrawer leadId={callLead} onClose={() => setCallLead(null)} />
    </>
  )
}
