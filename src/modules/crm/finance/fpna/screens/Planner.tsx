import { Link, useSearchParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { Badge, Button, Card, DataTable, Select, StatTile } from '@shared/components'
import { fpna } from '@shared/api/planning'
import { QueryBoundary, displayMoney } from '@shared/planning'
import { useRc2Query } from '../fpnaQuery'
import { useFpna } from '../fpnaState'
import AnnualReconciliation from '../AnnualReconciliation'
import { useLabels, useUserNames } from '../lookupApi'
import { usePagedList } from '../usePagedList'
import { LoadMore, Money, Panel, StatusBadge, DecisionBar } from '../ui'
import { label } from '../format'
import { route } from '../screens'
import { DeptLimitNote, PlanVersionStrip, useDeptView } from './planParts'

const STATUSES = [
  '',
  'draft',
  'submitted',
  'returned',
  'approved',
  'active',
  'rejected',
  'superseded',
  'cancelled',
  'closed',
]

/**
 * S02 Annual planner. A budget is a proposal until it is approved AND activated; only an active
 * budget is spending authority. Every version is kept: a revision is a new draft, never an edit.
 */
export default function Planner() {
  const { projectId, fiscalStart, can } = useFpna()
  const [search, setSearch] = useSearchParams()
  const status = search.get('status') ?? ''
  const selected = search.get('plan') ?? ''
  const list = usePagedList(`fpna-budgets:${projectId}:${fiscalStart}:${status}`, (cursor) =>
    fpna.budgets.list(projectId, { fiscal_start: fiscalStart, status, limit: 20, cursor }),
  )
  const set = (k: string, v: string) =>
    setSearch(
      (p) => {
        const n = new URLSearchParams(p)
        if (v) n.set(k, v)
        else n.delete(k)
        return n
      },
      { replace: true },
    )
  const userName = useUserNames()
  return (
    <div className="flex flex-col gap-4">
      <DeptLimitNote />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="flex flex-col gap-1 text-label font-medium">
          Status
          <Select
            options={STATUSES.slice(1).map((s) => label(s))}
            placeholder="All statuses"
            value={status ? label(status) : ''}
            onChange={(e) => set('status', e.target.value.replaceAll(' ', '_'))}
          />
        </label>
        <Link to={`${route('monthly')}?new=1`}>
          <Button
            variant="primary"
            disabled={!can('fpna_budget:edit')}
            title={can('fpna_budget:edit') ? undefined : 'Your role cannot draft budgets'}
          >
            <Plus size={14} aria-hidden="true" /> New annual budget
          </Button>
        </Link>
      </div>
      <QueryBoundary
        query={list.query}
        what="Budgets"
        operations={['rc4ListBudgets']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="No budgets for this fiscal year"
        emptyHint="Draft one in the twelve-month grid, preview it, and send it for approval."
      >
        {() => (
          <Card padded={false}>
            <DataTable
              rowKey={(b) => b.id}
              rows={list.items}
              columns={[
                {
                  id: 'name',
                  header: 'Budget',
                  render: (b) => (
                    <button
                      className="text-left text-brand hover:underline"
                      onClick={() => set('plan', b.id)}
                    >
                      {b.data.name}
                    </button>
                  ),
                },
                { id: 'v', header: 'Version', render: (b) => `v${b.version}` },
                { id: 's', header: 'Status', render: (b) => <StatusBadge status={b.status} /> },
                { id: 'o', header: 'Owner', render: (b) => userName(b.data.owner_id) },
                { id: 'p', header: 'Policy', render: (b) => label(b.data.policy) },
                { id: 't', header: 'Annual total', render: (b) => <Money value={b.total} /> },
              ]}
            />
            <LoadMore list={list} />
          </Card>
        )}
      </QueryBoundary>
      {selected && <PlanDetail id={selected} onChanged={list.reload} />}
      {selected && <AnnualReconciliation planId={selected} />}
    </div>
  )
}

function PlanDetail({ id, onChanged }: { id: string; onChanged: () => void }) {
  const { projectId } = useFpna()
  const { limited } = useDeptView()
  const labels = useLabels()
  const q = useRc2Query(`fpna-budget:${projectId}:${id}`, () => fpna.budgets.get(projectId, id))
  return (
    <QueryBoundary query={q} what="Budget" operations={['rc4GetBudget']}>
      {(p) => (
        <Panel title={p.data.name} actions={<StatusBadge status={p.status} />}>
          <PlanVersionStrip plan={p} />
          {limited && (
            <p role="note" className="mt-3 rounded-control bg-info-soft px-3 py-2 text-caption">
              The annual total and the lines cover your departments only
              {p.actions.length === 0
                ? '. No action is open to you on this budget: it is read only from your view.'
                : '.'}
            </p>
          )}
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <StatTile label="Annual total" value={displayMoney(p.total)} />
            <StatTile label="Lines" value={String(p.data.lines.length)} />
            <StatTile label="Policy at month end" value={label(p.data.policy)} />
          </div>
          <div className="mt-3">
            <DataTable
              embedded
              rowKey={(l) => l.key}
              rows={p.data.lines}
              columns={[
                {
                  id: 'd',
                  header: 'Department',
                  render: (l) => labels(l.dimensions.department_id),
                },
                {
                  id: 'c',
                  header: 'Cost centre',
                  render: (l) => labels(l.dimensions.cost_center_id),
                },
                { id: 'k', header: 'Category', render: (l) => labels(l.dimensions.category_id) },
                {
                  id: 'g',
                  header: 'Campaign',
                  render: (l) =>
                    l.dimensions.campaign_id ? labels(l.dimensions.campaign_id) : '—',
                },
                { id: 'm', header: 'Method', render: (l) => <Badge>{label(l.method)}</Badge> },
                { id: 'a', header: 'Annual', render: (l) => <Money value={l.annual} /> },
              ]}
            />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <DecisionBar
              record={{
                id: p.id,
                version: p.version,
                status: p.status,
                approval_id: p.approval_id,
                actions: p.actions,
              }}
              noun="budget"
              permission="fpna_budget:act"
              submitPermission="fpna_budget:submit"
              run={(key, body) => fpna.budgets.act(projectId, key, p.id, body)}
              onDone={() => {
                q.reload()
                onChanged()
              }}
            />
            <Link className="text-brand hover:underline" to={`${route('monthly')}?plan=${p.id}`}>
              {limited && p.actions.length === 0
                ? 'View your lines in the twelve-month grid'
                : 'Open in the twelve-month grid'}
            </Link>
            {!(limited && p.actions.length === 0) && (
              <Link
                className="text-brand hover:underline"
                to={`${route('revisions')}?plan=${p.id}`}
              >
                Versions and revisions
              </Link>
            )}
          </div>
        </Panel>
      )}
    </QueryBoundary>
  )
}
