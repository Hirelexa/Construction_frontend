import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Badge, Card, DataTable, EmptyState, PageHeader, type Column } from '@shared/components'
import { salesPlans } from '@shared/api/planning'
import {
  ProjectBoundary,
  QueryBoundary,
  displayMoney,
  monthLabel,
  useDirectory,
  useRc2Query,
  useSpcfProject,
} from '@shared/planning'
import { comparePlans, type CompareRow } from './planCompare'

const columns = (dir: ReturnType<typeof useDirectory>): Column<CompareRow>[] => [
  { id: 'month', header: 'Month', render: (r) => monthLabel(r.month) },
  { id: 'tower', header: 'Tower', render: (r) => dir.towerName(r.tower_id) },
  { id: 'before', header: 'Earlier', render: (r) => r.before },
  { id: 'after', header: 'This revision', render: (r) => r.after },
  {
    id: 'delta',
    header: 'Change',
    render: (r) => (
      <Badge tone={r.delta === 0 ? 'neutral' : r.delta > 0 ? 'success' : 'danger'}>
        {r.delta > 0 ? `+${r.delta}` : r.delta}
      </Badge>
    ),
  },
]

/** Revision comparison: this plan against another version (?with=plan id). */
export default function PlanComparePage() {
  const { planId = '' } = useParams()
  const [search] = useSearchParams()
  const withId = search.get('with') ?? ''
  const project = useSpcfProject()
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Compare revisions"
        subtitle={
          <Link className="text-brand hover:underline" to={`/crm/sales/planning/${planId}`}>
            Back to the plan
          </Link>
        }
      />
      {!withId ? (
        <EmptyState
          title="Choose a plan to compare with"
          description="Open this page from a plan's “Compare with baseline” action."
        />
      ) : (
        <ProjectBoundary project={project}>
          {(id) => <Compare projectId={id} planId={planId} withId={withId} />}
        </ProjectBoundary>
      )}
    </div>
  )
}

function Compare({
  projectId,
  planId,
  withId,
}: {
  projectId: string
  planId: string
  withId: string
}) {
  const dir = useDirectory(projectId)
  const q = useRc2Query(`sales-compare:${projectId}:${planId}:${withId}`, async () => {
    const [after, before] = await Promise.all([
      salesPlans.get(projectId, planId),
      salesPlans.get(projectId, withId),
    ])
    return { before, after }
  })
  return (
    <QueryBoundary query={q} what="Revisions" operations={['getSalesPlan']}>
      {({ before, after }) => (
        <>
          <p className="text-body text-foreground-body">
            {before.name} v{before.version} (
            {displayMoney(before.totals.sales_value, before.currency)}) → {after.name} v
            {after.version} ({displayMoney(after.totals.sales_value, after.currency)})
          </p>
          <Card padded={false}>
            <DataTable
              columns={columns(dir)}
              rows={comparePlans(before, after)}
              rowKey={(r) => `${r.month}${r.tower_id}`}
              emptyMessage="Neither revision has lines."
            />
          </Card>
        </>
      )}
    </QueryBoundary>
  )
}
