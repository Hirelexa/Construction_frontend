import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Badge,
  Button,
  Card,
  DataTable,
  FormField,
  Input,
  PageHeader,
  useToast,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import {
  IntentKeys,
  LEGACY_TRIGGERS,
  isPending,
  isStaleVersion,
  paymentRules,
  type Mapping,
  type MappingDraft,
  everyPage,
} from '@shared/api/planning'
import {
  NamedSelect,
  PendingNotice,
  PermissionGate,
  PickerField,
  QueryBoundary,
  loadPaymentPlans,
  loadTowers,
  unitOptions,
  useRc2Query,
} from '@shared/planning'
import { useCan } from '@shared/auth/useCan'
import { listUnitMilestones, type UnitMilestone } from '@modules/crm/milestones/milestonesApi'

const TRIGGER_LABEL: Record<string, string> = {
  on_booking: 'On booking',
  on_agreement: 'On agreement',
  on_registration: 'On registration',
  on_date: 'On a date',
  on_stage: 'On a construction stage',
}
const blank = {
  payment_plan_id: '',
  sequence: '1',
  trigger: 'on_stage',
  offset_days: '0',
  percentage: '',
  certificate_policy: 'required',
  milestone_id: '',
  scope: 'project',
  tower_id: '',
  unit_id: '',
  milestone_tower: '',
  milestone_unit: '',
}

/**
 * Payment-milestone rules: which construction stage or event triggers each line of a payment plan.
 * Plan lines themselves are edited in the CRM Finance plan editor; possession is never treated as
 * registration. A new rule affects future bookings only: agreements already accepted are frozen.
 */
export default function PaymentRulesPage({ projectId }: { projectId: string }) {
  return (
    <PermissionGate any={['billing_rules:view', 'roles:manage']}>
      <PaymentRules projectId={projectId} />
    </PermissionGate>
  )
}

function PaymentRules({ projectId }: { projectId: string }) {
  const canCreate = useCan('billing_rules:create')
  const canEdit = useCan('billing_rules:edit')
  const canManage = canCreate || canEdit
  const plans = useAsync(`pr-plans:${projectId}`, () => loadPaymentPlans(projectId))
  const towers = useAsync(`pr-towers:${projectId}`, () => loadTowers(projectId))
  const stageNames = useAsync(`pr-stage-names:${projectId}`, async () => {
    const ts = await loadTowers(projectId)
    const all = await Promise.all(ts.map((t) => listUnitMilestones(projectId, t.id)))
    return new Map(all.flat().map((m) => [m.id, `${m.name} · unit ${m.unit_number ?? '?'}`]))
  })
  const towerName = (id?: string) => (towers.data ?? []).find((t) => t.id === id)?.name ?? 'a tower'
  const [planId, setPlanId] = useState('')
  const rules = useRc2Query(`pay-rules:${projectId}:${planId}`, () =>
    everyPage((cursor, limit) =>
      paymentRules.list(projectId, { payment_plan_id: planId, cursor, limit }),
    ),
  )
  const version = useRc2Query(
    `pay-plan-version:${projectId}:${planId}`,
    () => paymentRules.planVersion(projectId, planId),
    Boolean(planId),
  )
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Planning & Commercial"
        title="Billing & payment rules"
        subtitle="Tie each payment-plan line to the event that makes it due. New rules apply to future bookings; accepted agreements keep their frozen schedule."
      />
      <Card>
        <div className="grid items-end gap-3 sm:grid-cols-3">
          <FormField label="Payment plan">
            <NamedSelect
              options={(plans.data ?? []).map((p) => ({ id: p.id, label: p.name }))}
              placeholder="Choose a plan"
              value={planId}
              onChange={setPlanId}
            />
          </FormField>
          <p className="text-caption text-foreground-muted">
            {planId && version.status === 'ready'
              ? `Plan version ${version.data.plan_version}`
              : planId && version.status === 'pending'
                ? 'Plan version lookup is waiting for the server.'
                : 'Rules are written against an explicit plan version.'}
          </p>
          <Link className="text-body text-brand hover:underline" to="/crm/finance/invoices">
            Edit the plan lines in Finance
          </Link>
        </div>
      </Card>
      <QueryBoundary
        query={rules}
        what="Payment rules"
        operations={['listPaymentRules']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="No rules yet"
        emptyHint="Without a rule a plan line follows its own legacy trigger."
      >
        {(d) => (
          <Card padded={false}>
            <DataTable
              rowKey={(m) => m.id}
              rows={d.items}
              columns={[
                { id: 'seq', header: 'Line', render: (m: Mapping) => m.sequence },
                {
                  id: 'trig',
                  header: 'Trigger',
                  render: (m) => TRIGGER_LABEL[m.trigger] ?? m.trigger,
                },
                {
                  id: 'stage',
                  header: 'Waits for',
                  render: (m: Mapping) =>
                    m.milestone_id ? (stageNames.data?.get(m.milestone_id) ?? 'A stage') : '—',
                },
                {
                  id: 'scope',
                  header: 'Applies to',
                  render: (m: Mapping) =>
                    m.scope.kind === 'tower'
                      ? `Tower ${towerName(m.scope.tower_id)}`
                      : m.scope.kind === 'unit'
                        ? 'One unit'
                        : 'Whole project',
                },
                { id: 'pct', header: 'Percent', render: (m) => `${m.percentage}%` },
                { id: 'off', header: 'Offset', render: (m) => `${m.offset_days} days` },
                {
                  id: 'cert',
                  header: 'Certificate',
                  render: (m) => (
                    <Badge tone={m.certificate_policy === 'required' ? 'info' : 'neutral'}>
                      {m.certificate_policy.replace('_', ' ')}
                    </Badge>
                  ),
                },
                { id: 'ver', header: 'Plan version', render: (m) => `v${m.plan_version}` },
              ]}
            />
          </Card>
        )}
      </QueryBoundary>
      {canManage && planId && version.status === 'ready' && (
        <RuleForm
          projectId={projectId}
          planId={planId}
          planVersion={version.data.plan_version}
          onSaved={rules.reload}
        />
      )}
      <PendingNotice
        what="Affected-agreement preview (future versus frozen)"
        operations={['previewBilling']}
      />
    </div>
  )
}

/** One stage of one unit, as a person reads it. */
const stageLabel = (m: UnitMilestone) =>
  `${m.name} (${m.code}) · ${m.status.replaceAll('_', ' ')}${m.baseline_date ? ` · planned ${m.baseline_date}` : ''}`

function RuleForm({
  projectId,
  planId,
  planVersion,
  onSaved,
}: {
  projectId: string
  planId: string
  planVersion: number
  onSaved: () => void
}) {
  const toast = useToast()
  const keys = useRef(new IntentKeys())
  const [f, setF] = useState(blank)
  const [error, setError] = useState<string | null>(null)
  const set = (k: keyof typeof blank, v: string) => setF((c) => ({ ...c, [k]: v }))
  const towers = useAsync(`pr-towers:${projectId}`, () => loadTowers(projectId))
  // A certificate for one unit's stage releases the plan line for everything the rule covers, so the stage is chosen
  // as tower, then unit, then stage: the server accepts the milestone of one unit, never a template or a tower stage.
  const stages = useAsync(
    `pr-unit-stages:${projectId}:${f.milestone_tower}`,
    () => listUnitMilestones(projectId, f.milestone_tower),
    { enabled: Boolean(f.milestone_tower) },
  )
  const stageRows = f.milestone_tower ? (stages.data ?? []) : []
  const units = [
    ...new Map(stageRows.map((m) => [m.unit_id, m.unit_number ?? 'a unit'])).entries(),
  ].sort((a, b) => a[1].localeCompare(b[1], undefined, { numeric: true }))
  const unitStages = stageRows
    .filter((m) => m.unit_id === f.milestone_unit)
    .sort((a, b) => a.seq - b.seq)
  const chosen = unitStages.find((m) => m.id === f.milestone_id)
  const towerName = (id: string) =>
    (towers.data ?? []).find((t) => t.id === id)?.name ?? 'the tower'
  const problems = [
    !/^(?:[1-9]|[12]\d|30)$/.test(f.sequence) && 'Line number runs from 1 to 30.',
    !/^(100(\.0{1,2})?|[1-9]\d?(\.\d{1,2})?|0\.(0[1-9]|[1-9]\d?))$/.test(f.percentage) &&
      'Percent is above zero, up to 100, with two decimals at most.',
    !(/^\d+$/.test(f.offset_days) && Number(f.offset_days) <= 365) &&
      'Offset runs from 0 to 365 days.',
    f.scope === 'tower' && !f.tower_id && 'Choose the tower this rule is for.',
    f.scope === 'unit' && !f.unit_id && 'Choose the unit this rule is for.',
    f.trigger === 'on_stage' &&
      !f.milestone_tower &&
      'Choose the tower of the stage the rule waits for.',
    f.trigger === 'on_stage' &&
      f.milestone_tower &&
      !f.milestone_unit &&
      'Choose the unit whose stage the rule waits for.',
    f.trigger === 'on_stage' &&
      f.milestone_unit &&
      !f.milestone_id &&
      'Choose the stage the rule waits for.',
    f.trigger === 'on_stage' &&
      f.certificate_policy !== 'required' &&
      'A stage trigger requires a certificate.',
  ].filter(Boolean) as string[]
  const save = async () => {
    const body: MappingDraft = {
      payment_plan_id: planId,
      plan_version: planVersion,
      sequence: Number(f.sequence),
      trigger: f.trigger as MappingDraft['trigger'],
      scope:
        f.scope === 'tower'
          ? { kind: 'tower', tower_id: f.tower_id }
          : f.scope === 'unit'
            ? { kind: 'unit', unit_id: f.unit_id }
            : { kind: 'project' },
      offset_days: Number(f.offset_days),
      certificate_policy: f.certificate_policy as MappingDraft['certificate_policy'],
      percentage: f.percentage,
      ...(f.trigger === 'on_stage' && f.milestone_id ? { milestone_id: f.milestone_id } : {}),
    }
    try {
      await paymentRules.create(projectId, keys.current.keyFor('create', body), body)
      keys.current.settle('create')
      toast('Rule saved')
      onSaved()
    } catch (e) {
      setError(
        isStaleVersion(e)
          ? 'The plan changed since you opened it. Reload and try again.'
          : isPending(e)
            ? 'The server has not confirmed payment rules yet.'
            : errorMessage(e),
      )
    }
  }
  return (
    <Card>
      <h2 className="text-subheading">Add a rule</h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <FormField label="Plan line (sequence)">
          <Input
            inputMode="numeric"
            value={f.sequence}
            onChange={(e) => set('sequence', e.target.value.trim())}
          />
        </FormField>
        <FormField label="Trigger">
          <NamedSelect
            options={LEGACY_TRIGGERS.map((t) => ({ id: t, label: TRIGGER_LABEL[t] ?? t }))}
            value={f.trigger}
            onChange={(t) => set('trigger', t)}
          />
        </FormField>
        <FormField label="Percent">
          <Input
            inputMode="decimal"
            value={f.percentage}
            onChange={(e) => set('percentage', e.target.value.trim())}
          />
        </FormField>
        <FormField label="Due after (days)">
          <Input
            inputMode="numeric"
            value={f.offset_days}
            onChange={(e) => set('offset_days', e.target.value.trim())}
          />
        </FormField>
        <FormField label="Certificate">
          <NamedSelect
            options={[
              { id: 'required', label: 'Required: a certificate releases it' },
              { id: 'contract_only', label: 'Contract only: its date releases it' },
            ]}
            value={f.certificate_policy}
            onChange={(v) => set('certificate_policy', v)}
          />
        </FormField>
        <FormField label="Applies to">
          <NamedSelect
            options={[
              { id: 'project', label: 'Whole project' },
              { id: 'tower', label: 'One tower' },
              { id: 'unit', label: 'One unit' },
            ]}
            value={f.scope}
            onChange={(scope) => setF((c) => ({ ...c, scope, tower_id: '', unit_id: '' }))}
          />
        </FormField>
        {f.scope === 'tower' && (
          <FormField label="Tower this rule covers">
            <NamedSelect
              options={(towers.data ?? []).map((t) => ({ id: t.id, label: t.name }))}
              placeholder="Choose a tower"
              value={f.tower_id}
              onChange={(id) =>
                setF((c) => ({
                  ...c,
                  tower_id: id,
                  milestone_tower: c.trigger === 'on_stage' ? id : c.milestone_tower,
                  milestone_unit: '',
                  milestone_id: '',
                }))
              }
            />
          </FormField>
        )}
        {f.scope === 'unit' && (
          <PickerField
            label="Unit this rule covers"
            required
            value={f.unit_id}
            onChange={(id) => set('unit_id', id)}
            load={unitOptions(projectId)}
            placeholder="Search units"
          />
        )}
      </div>
      {f.trigger === 'on_stage' && (
        <fieldset className="mt-3 rounded-card border border-line p-3">
          <legend className="px-1 text-label font-medium">Stage the rule waits for</legend>
          <p className="mb-2 text-caption text-foreground-muted">
            A certificate for this stage of this unit releases the plan line
            {f.scope === 'tower' && f.tower_id
              ? ` for every booking in ${towerName(f.tower_id)}`
              : f.scope === 'unit'
                ? ' for the unit chosen above'
                : ' for every booking the rule covers'}
            . Stages come from the milestone template applied to the tower.
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label="Tower of the stage">
              <NamedSelect
                options={(towers.data ?? []).map((t) => ({ id: t.id, label: t.name }))}
                placeholder="Choose a tower"
                value={f.milestone_tower}
                onChange={(id) =>
                  setF((c) => ({ ...c, milestone_tower: id, milestone_unit: '', milestone_id: '' }))
                }
              />
            </FormField>
            <FormField label="Unit whose stage it is">
              <NamedSelect
                options={units.map(([id, number]) => ({ id, label: `Unit ${number}` }))}
                placeholder={f.milestone_tower ? 'Choose a unit' : 'Choose a tower first'}
                value={f.milestone_unit}
                onChange={(id) => setF((c) => ({ ...c, milestone_unit: id, milestone_id: '' }))}
              />
            </FormField>
            <FormField label="Stage">
              <NamedSelect
                options={unitStages.map((m) => ({ id: m.id, label: stageLabel(m) }))}
                placeholder={f.milestone_unit ? 'Choose a stage' : 'Choose a unit first'}
                value={f.milestone_id}
                onChange={(id) => set('milestone_id', id)}
              />
            </FormField>
          </div>
          {f.milestone_tower && stages.data && stageRows.length === 0 && (
            <p role="status" className="mt-2 text-caption text-warning">
              {towerName(f.milestone_tower)} has no stages yet. Apply a milestone template to the
              tower on the Milestones screen first.
            </p>
          )}
          {chosen && (
            <p className="mt-2 text-caption text-foreground-muted">
              {chosen.name} is {chosen.status.replaceAll('_', ' ')}
              {chosen.actual_approved_date
                ? `, approved on ${chosen.actual_approved_date}`
                : chosen.revised_forecast_date
                  ? `, now expected ${chosen.revised_forecast_date}`
                  : ''}
              .
            </p>
          )}
        </fieldset>
      )}
      {error && (
        <p role="alert" className="mt-2 text-danger">
          {error}
        </p>
      )}
      <div className="mt-3 flex items-center gap-3">
        <Button variant="primary" disabled={problems.length > 0} onClick={save}>
          Save rule
        </Button>
        {problems[0] && <span className="text-caption text-foreground-muted">{problems[0]}</span>}
      </div>
    </Card>
  )
}
