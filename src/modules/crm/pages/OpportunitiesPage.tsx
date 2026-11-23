import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { LayoutGrid, List } from 'lucide-react'
import { Badge } from '@shared/components'
import { CURRENT_USER_ID, STAGES } from '../constants'
import LogCallDrawer from '../components/LogCallDrawer'
import DataListPage from '../list/DataListPage'
import { listOpportunityRows, moveStage, type OppRow } from '../services/opportunityService'
import { useDb } from '../store'
import { oppBulkActions, oppColumns, oppFilters, oppTabs } from './oppConfig'
import { salesFigures, salesHeadline } from './salesFigures'
import type { OpportunityStage } from '../types'

function Board({ rows }: { rows: OppRow[] }) {
  const [dragging, setDragging] = useState<string | null>(null)
  return (
    <div className="thin-scroll flex gap-3 overflow-x-auto pb-2">
      {STAGES.map((stage) => {
        const items = rows.filter((r) => r.stage === stage)
        return (
          <section
            key={stage}
            aria-label={stage}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (dragging) moveStage(CURRENT_USER_ID, dragging, stage as OpportunityStage)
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
                  draggable
                  onDragStart={() => setDragging(r.id)}
                  className="rounded-control border border-line bg-canvas p-2 text-body"
                >
                  <div className="font-medium">{r.name}</div>
                  <div className="text-caption text-foreground-muted">
                    {r.opportunityId} · {r.configuration} · {r.preferredBudget}
                  </div>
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
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'board' ? 'board' : 'list'
  const rows = useMemo(() => listOpportunityRows(db), [db])
  const [callLead, setCallLead] = useState<string | null>(null)
  const columns = useMemo(() => oppColumns({ onCall: setCallLead }), [])
  const filters = useMemo(() => oppFilters(), [])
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
        headline={salesHeadline(salesFigures(db))}
        subtitle="Qualified prospects in the sales pipeline, from site visit through negotiation to booking."
        rows={rows}
        rowKey={(r) => r.id}
        tabs={oppTabs}
        defaultTab="open"
        columns={columns}
        filters={filters}
        bulkActions={oppBulkActions}
        board={view === 'board' ? (filtered) => <Board rows={filtered} /> : undefined}
        headerActions={
          <div
            role="group"
            aria-label="View"
            className="inline-flex rounded-control border border-line bg-surface p-[3px]"
          >
            {(
              [
                ['list', 'List view', 'List', List],
                ['board', 'Board view', 'Board', LayoutGrid],
              ] as const
            ).map(([id, aria, text, Icon]) => (
              <button
                key={id}
                type="button"
                aria-label={aria}
                aria-pressed={view === id}
                onClick={() => setView(id)}
                className={`inline-flex h-[32px] items-center gap-2 rounded-[6px] px-3 text-button ${
                  view === id
                    ? 'bg-pale text-brand'
                    : 'text-foreground-muted hover:text-foreground-ink'
                }`}
              >
                <Icon size={15} /> {text}
              </button>
            ))}
          </div>
        }
      />
      <LogCallDrawer leadId={callLead} onClose={() => setCallLead(null)} />
    </>
  )
}
