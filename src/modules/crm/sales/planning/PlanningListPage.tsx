import { Link } from 'react-router-dom'
import { CalendarRange, FileSpreadsheet, Plus } from 'lucide-react'
import { Badge, Button, Card, DataTable, PageHeader, type Column } from '@shared/components'
import { salesPlans, type Plan, everyPage } from '@shared/api/planning'
import {
  ProjectBoundary,
  QueryBoundary,
  displayMoney,
  monthLabel,
  useRc2Query,
  useSpcfProject,
} from '@shared/planning'
import { STATE_TONE, label } from './statusTone'

const columns: Column<Plan>[] = [
  {
    id: 'name',
    header: 'Plan',
    render: (p) => (
      <Link className="font-medium text-brand hover:underline" to={`/crm/sales/planning/${p.id}`}>
        {p.name}
      </Link>
    ),
  },
  {
    id: 'period',
    header: 'Period',
    render: (p) => `${monthLabel(p.date_from)} – ${monthLabel(p.date_to)} (excl.)`,
  },
  { id: 'method', header: 'Method', render: (p) => label(p.method) },
  { id: 'units', header: 'Units', render: (p) => p.totals.units },
  {
    id: 'value',
    header: 'Sales value',
    render: (p) => displayMoney(p.totals.sales_value, p.currency),
  },
  {
    id: 'status',
    header: 'Status',
    render: (p) => <Badge tone={STATE_TONE[p.status] ?? 'neutral'}>{label(p.status)}</Badge>,
  },
  { id: 'version', header: 'Version', render: (p) => `v${p.version}` },
]

/** Sales plans: approved baselines, revisions and drafts. Targets here never reserve a unit. */
export default function PlanningListPage() {
  const project = useSpcfProject()
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Sales planning & projections"
        subtitle="Plan bookings by tower and month, preview the receipts they create, and send the plan for approval. A planned unit is never reserved."
        actions={
          <>
            <Link to="/crm/sales/planning/new">
              <Button variant="primary" size="sm">
                <Plus size={16} aria-hidden="true" /> New plan
              </Button>
            </Link>
            <Link to="/crm/sales/planning/transfer">
              <Button size="sm">
                <FileSpreadsheet size={16} aria-hidden="true" /> Import / export
              </Button>
            </Link>
            <Link to="/crm/sales/targets">
              <Button size="sm">
                <CalendarRange size={16} aria-hidden="true" /> Monthly targets
              </Button>
            </Link>
          </>
        }
      />
      <ProjectBoundary project={project}>
        {(projectId) => <PlanList projectId={projectId} />}
      </ProjectBoundary>
    </div>
  )
}

function PlanList({ projectId }: { projectId: string }) {
  const query = useRc2Query(`sales-plans:${projectId}`, () =>
    everyPage((cursor, limit) => salesPlans.list(projectId, { cursor, limit })),
  )
  return (
    <QueryBoundary
      query={query}
      what="Sales plans"
      operations={['listSalesPlans']}
      isEmpty={(d) => d.items.length === 0}
      emptyTitle="No sales plans yet"
      emptyHint="Create a plan to set a tower-wise booking target with its projected receipts."
    >
      {(page) => (
        <Card padded={false}>
          <DataTable columns={columns} rows={page.items} rowKey={(p) => p.id} />
          {page.next_cursor && (
            <p className="px-4 py-3 text-caption text-foreground-muted">
              Showing the first {page.items.length} plans.
            </p>
          )}
        </Card>
      )}
    </QueryBoundary>
  )
}
