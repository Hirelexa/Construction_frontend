import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  Badge,
  Button,
  Card,
  DataTable,
  FormField,
  Modal,
  PageHeader,
  StatTile,
  Textarea,
  useToast,
  type Column,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import {
  actionPermission,
  IntentKeys,
  isPending,
  isStaleVersion,
  planning,
  salesPlans,
  type Plan,
  type PlanAction,
  type SalesPlanPerformance,
  everyPage,
} from '@shared/api/planning'
import {
  ProjectBoundary,
  QueryBoundary,
  displayCount,
  displayMoney,
  monthLabel,
  useRc2Query,
  useDirectory,
  usePlanningCan,
  useSpcfProject,
} from '@shared/planning'
import { AllocationsPanel, ExclusionsPanel, RevisionsPanel } from './PlanRc3Panels'
import { STATE_TONE, label } from './statusTone'

const NEEDS_REASON = new Set(['return', 'cancel', 'reject', 'revise'])
const NEEDS_APPROVAL = new Set(['approve', 'return', 'reject'])

export default function PlanDetailPage() {
  const { planId = '' } = useParams()
  const project = useSpcfProject()
  return (
    <ProjectBoundary project={project}>
      {(id) => <Detail projectId={id} planId={planId} />}
    </ProjectBoundary>
  )
}

function Detail({ projectId, planId }: { projectId: string; planId: string }) {
  const plan = useRc2Query(`sales-plan:${projectId}:${planId}`, () =>
    salesPlans.get(projectId, planId),
  )
  return (
    <QueryBoundary query={plan} what="Sales plan" operations={['getSalesPlan']}>
      {(p) => (
        <PlanBody
          key={`${p.id}:${p.version}`}
          projectId={projectId}
          plan={p}
          reload={plan.reload}
        />
      )}
    </QueryBoundary>
  )
}

function PlanBody({
  projectId,
  plan,
  reload,
}: {
  projectId: string
  plan: Plan
  reload: () => void
}) {
  const toast = useToast()
  const can = usePlanningCan(projectId)
  const keys = useRef(new IntentKeys())
  const [pendingAction, setPendingAction] = useState<PlanAction['action'] | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [conflict, setConflict] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = async (action: PlanAction['action'], why: string) => {
    const body: PlanAction = {
      action,
      expected_version: plan.version,
      ...(why ? { reason: why.trim() } : {}),
      ...(NEEDS_APPROVAL.has(action) && plan.approval_id
        ? { approval_request_id: plan.approval_id }
        : {}),
    }
    setBusy(true)
    setError(null)
    try {
      // The key follows the command intent: a timeout retry of the same body reuses it.
      await salesPlans.act(
        projectId,
        keys.current.keyFor(`${plan.id}:${action}`, body),
        plan.id,
        body,
      )
      keys.current.settle(`${plan.id}:${action}`)
      toast(`${label(action)} done`)
      setPendingAction(null)
      setReason('')
      reload()
    } catch (e) {
      if (isStaleVersion(e)) setConflict(true)
      else
        setError(isPending(e) ? 'The server has not confirmed this action yet.' : errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  const click = (a: string) => {
    const action = a as PlanAction['action']
    if (NEEDS_REASON.has(a)) {
      setPendingAction(action)
      setReason('')
    } else void run(action, '')
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow={`Version ${plan.version}`}
        title={plan.name}
        subtitle={
          <>
            <Badge tone={STATE_TONE[plan.status] ?? 'neutral'}>{label(plan.status)}</Badge>{' '}
            {monthLabel(plan.date_from)} – {monthLabel(plan.date_to)} (end excluded) ·{' '}
            {label(plan.method)}
          </>
        }
        actions={
          <>
            {plan.allowed_actions
              .filter((a) => can(actionPermission('sales_plan', a)))
              .map((a) => (
                <Button
                  key={a}
                  size="sm"
                  variant={
                    a === 'approve' || a === 'submit'
                      ? 'primary'
                      : a === 'reject' || a === 'cancel'
                        ? 'danger'
                        : 'outline'
                  }
                  disabled={busy}
                  onClick={() => click(a)}
                >
                  {label(a)}
                </Button>
              ))}
            <Link to="/crm/sales/planning">
              <Button size="sm">All plans</Button>
            </Link>
            {plan.baseline_id && (
              <Link to={`/crm/sales/planning/${plan.id}/compare?with=${plan.baseline_id}`}>
                <Button size="sm">Compare with baseline</Button>
              </Link>
            )}
          </>
        }
      />
      {conflict && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-card border border-warning/30 bg-warning-soft px-4 py-3"
        >
          <p className="text-body">
            This plan changed on the server after you opened it, so your action was not applied.
          </p>
          <Button
            size="sm"
            onClick={() => {
              setConflict(false)
              reload()
            }}
          >
            Reload latest
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-body text-danger">
          {error}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <StatTile label="Units planned" value={displayCount(plan.totals.units)} />
        <StatTile label="Area (sq ft)" value={plan.totals.area_sqft} />
        <StatTile
          label="Sales value"
          value={displayMoney(plan.totals.sales_value, plan.currency)}
        />
      </div>
      <Performance projectId={projectId} plan={plan} />
      <AllocationsPanel projectId={projectId} plan={plan} onSaved={reload} />
      <ExclusionsPanel projectId={projectId} plan={plan} onSaved={reload} />
      <Approvals projectId={projectId} plan={plan} />
      <RevisionsPanel projectId={projectId} plan={plan} />
      <Modal
        open={pendingAction !== null}
        onClose={() => setPendingAction(null)}
        title={`${label(pendingAction ?? '')} this plan`}
        footer={
          <>
            <Button onClick={() => setPendingAction(null)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || reason.trim().length < 3}
              onClick={() => pendingAction && run(pendingAction, reason)}
            >
              Confirm
            </Button>
          </>
        }
      >
        <FormField label="Reason (3–300 characters)" required>
          <Textarea value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
        </FormField>
      </Modal>
    </div>
  )
}

const perfColumns = (
  currency: string,
  dir: ReturnType<typeof useDirectory>,
): Column<SalesPlanPerformance>[] => [
  { id: 'month', header: 'Month', render: (r) => monthLabel(r.month) },
  {
    id: 'tower',
    header: 'Tower',
    render: (r) => dir.towerName(r.tower_id),
  },
  { id: 'baseline', header: 'Approved target', render: (r) => r.baseline },
  { id: 'carry', header: 'Prior shortfall (carry)', render: (r) => r.carry },
  { id: 'revised', header: 'Operational target', render: (r) => r.revised },
  {
    id: 'actual',
    header: 'Actual net bookings',
    render: (r) =>
      r.booking_ids.length > 0 ? (
        <details>
          <summary className="cursor-pointer text-brand">{r.actual}</summary>
          <ul className="mt-1">
            {r.booking_ids.map((b) => (
              <li key={b}>
                <Link className="text-brand hover:underline" to={`/crm/sales/bookings/${b}`}>
                  {dir.bookingName(b)}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      ) : (
        <span title="No matching bookings">{r.actual}</span>
      ),
  },
  {
    id: 'variance',
    header: 'Variance',
    render: (r) => (
      <Badge tone={r.variance < 0 ? 'danger' : r.variance > 0 ? 'success' : 'neutral'}>
        {r.variance > 0 ? `+${r.variance}` : r.variance}
      </Badge>
    ),
  },
  {
    id: 'value',
    header: 'Sales (target / actual)',
    render: (r) =>
      `${displayMoney(r.sales_target, currency)} / ${displayMoney(r.sales_actual, currency)}`,
  },
]

function Performance({ projectId, plan }: { projectId: string; plan: Plan }) {
  const dir = useDirectory(projectId)
  const q = useRc2Query(`sales-perf:${projectId}:${plan.id}:${plan.version}`, () =>
    everyPage((cursor, limit) => salesPlans.performance(projectId, plan.id, { cursor, limit })),
  )
  return (
    <section aria-labelledby="perf-h" className="flex flex-col gap-2">
      <h2 id="perf-h" className="text-subheading text-foreground-ink">
        Target, carry and actual
      </h2>
      <p className="text-desc text-foreground-muted">
        Carry is shown beside the approved target and never changes it. Capacity per tower is
        checked when the plan is previewed.
      </p>
      <QueryBoundary
        query={q}
        what="Performance"
        operations={['salesPerformance']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="No performance rows yet"
        emptyHint="Rows appear once the plan is approved and bookings arrive."
      >
        {(d) => (
          <Card padded={false}>
            <DataTable
              columns={perfColumns(plan.currency, dir)}
              rows={d.items}
              rowKey={(r) => `${r.tower_id}:${r.month}`}
            />
          </Card>
        )}
      </QueryBoundary>
    </section>
  )
}

function Approvals({ projectId, plan }: { projectId: string; plan: Plan }) {
  const dir = useDirectory(projectId)
  const q = useRc2Query(`sales-approvals:${projectId}:${plan.id}:${plan.version}`, () =>
    planning.approvals(projectId, { source_id: plan.id, limit: 50 }),
  )
  return (
    <section aria-labelledby="appr-h" className="flex flex-col gap-2">
      <h2 id="appr-h" className="text-subheading text-foreground-ink">
        Approval timeline
      </h2>
      <QueryBoundary
        query={q}
        what="Approvals"
        operations={['listPlanningApprovals']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="Not submitted yet"
      >
        {(d) => (
          <Card>
            <ol className="flex flex-col gap-2">
              {d.items.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-2 text-body">
                  <Badge
                    tone={
                      a.status === 'approved'
                        ? 'success'
                        : a.status === 'rejected'
                          ? 'danger'
                          : 'info'
                    }
                  >
                    {label(a.status)}
                  </Badge>
                  <span>Version {a.version}</span>
                  {a.owner_id && (
                    <span className="text-foreground-muted">owner {dir.userName(a.owner_id)}</span>
                  )}
                  {a.allowed_actions.length > 0 && (
                    <span className="text-caption text-foreground-muted">
                      can: {a.allowed_actions.join(', ')}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </Card>
        )}
      </QueryBoundary>
    </section>
  )
}
