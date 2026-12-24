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
  Select,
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
  type MappingUpdate,
  everyPage,
} from '@shared/api/planning'
import {
  type PaymentPlanRef,
  NamedSelect,
  PermissionGate,
  PickerField,
  QueryBoundary,
  loadPaymentPlans,
  loadTowers,
  loadUnitMilestones,
  milestoneOptions,
  towerOptions,
  unitMilestoneLabel,
  useRc2Query,
} from '@shared/planning'
import { useCan } from '@shared/auth/useCan'
import { towerTitle } from '@modules/crm/milestones/milestonesApi'
import ReleaseConditions from './ReleaseConditions'
import { loadTowerMilestones, towerMilestoneLabel, towerMilestoneOptions } from './towerMilestones'

const TRIGGER_LABEL: Record<string, string> = {
  on_booking: 'On booking',
  on_agreement: 'On agreement',
  on_registration: 'On registration',
  on_date: 'On a date',
  on_stage: 'On a construction stage',
}
/** Older plans store their triggers under these names; the server reads them the same way. */
const OLDER_TRIGGER: Record<string, string> = {
  booking: 'on_booking',
  registration_handover: 'on_registration',
  date: 'on_date',
}
type PlanLine = NonNullable<PaymentPlanRef['milestones']>[number]
/** The server refuses a rule whose trigger, percent or days differ from its plan line. */
const fromLine = (l: PlanLine) => ({
  trigger: TRIGGER_LABEL[l.trigger] ? l.trigger : (OLDER_TRIGGER[l.trigger] ?? 'on_stage'),
  sequence: String(l.seq),
  offset_days: String(l.due_in_days),
  percentage: Number(l.percent).toFixed(2),
})
const blank = {
  payment_plan_id: '',
  sequence: '1',
  trigger: 'on_stage',
  offset_days: '0',
  percentage: '',
  certificate_policy: 'required',
  /** What a stage rule covers; `keep` leaves an existing rule's scope and milestone as they are. */
  target: 'unit' as 'unit' | 'tower' | 'keep',
  milestone_id: '',
  unit_id: '',
  tower_id: '',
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
  const [editing, setEditing] = useState<Mapping | null>(null)
  const plans = useAsync(`pr-plans:${projectId}`, () => loadPaymentPlans(projectId))
  const [planId, setPlanId] = useState('')
  const rules = useRc2Query(`pay-rules:${projectId}:${planId}`, () =>
    everyPage((cursor, limit) =>
      paymentRules.list(projectId, { payment_plan_id: planId, cursor, limit }),
    ),
  )
  // Names for the rules' milestones. Without access to them the scope is still shown.
  const milestones = useAsync(`pr-milestones:${projectId}`, () => loadUnitMilestones(projectId))
  const towers = useAsync(`pr-towers:${projectId}`, () => loadTowers(projectId))
  const ruleTowers = [
    ...new Set((rules.data?.items ?? []).flatMap((m) => m.scope.tower_id ?? [])),
  ].sort()
  const towerMilestones = useAsync(
    `pr-tower-milestones:${projectId}:${ruleTowers.join(',')}`,
    async () =>
      (
        await Promise.all(
          ruleTowers.map((id) => loadTowerMilestones(projectId, id).catch(() => [])),
        )
      ).flat(),
    { enabled: ruleTowers.length > 0 },
  )
  const appliesTo = (m: Mapping) => {
    const milestone = milestones.data?.find((x) => x.id === m.milestone_id)
    if (m.scope.kind === 'tower') {
      const name = towers.data?.find((t) => t.id === m.scope.tower_id)?.name
      const whole = name ? `Whole of ${towerTitle(name)}` : 'One whole tower'
      const stage = towerMilestones.data?.find((x) => x.id === m.milestone_id)
      const after = stage
        ? towerMilestoneLabel(stage)
        : milestone
          ? unitMilestoneLabel(milestone)
          : ''
      return after ? `${whole}, after ${after}` : whole
    }
    if (milestone && m.scope.kind === 'unit') return unitMilestoneLabel(milestone)
    const scope = m.scope.kind === 'unit' ? 'One unit' : 'Whole project'
    return milestone ? `${scope}, after ${unitMilestoneLabel(milestone)}` : scope
  }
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
              onChange={(id) => {
                setPlanId(id)
                setEditing(null)
              }}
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
                { id: 'scope', header: 'Applies to', render: appliesTo },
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
                ...(canEdit && planId && version.status === 'ready'
                  ? [
                      {
                        id: 'edit',
                        header: <span className="sr-only">Actions</span>,
                        headerLabel: 'Actions',
                        // A rule of an older plan version still serves the agreements accepted
                        // under it, and saving would move it to the current version.
                        render: (m: Mapping) =>
                          m.plan_version === version.data.plan_version ? (
                            <Button
                              size="sm"
                              aria-label={`Edit the rule for line ${m.sequence}`}
                              onClick={() => setEditing(m)}
                            >
                              Edit
                            </Button>
                          ) : null,
                      },
                    ]
                  : []),
              ]}
            />
          </Card>
        )}
      </QueryBoundary>
      {planId && version.status === 'ready' && (editing ? canEdit : canCreate) && (
        <RuleForm
          key={`${planId}:${version.data.plan_version}:${editing?.id ?? 'new'}`}
          rule={editing}
          covers={editing ? appliesTo(editing) : ''}
          onCancel={() => setEditing(null)}
          lines={plans.data?.find((p) => p.id === planId)?.milestones ?? []}
          projectId={projectId}
          planId={planId}
          planVersion={version.data.plan_version}
          onSaved={() => {
            setEditing(null)
            rules.reload()
          }}
        />
      )}
      <ReleaseConditions projectId={projectId} />
    </div>
  )
}

function RuleForm({
  rule,
  covers,
  onCancel,
  lines,
  projectId,
  planId,
  planVersion,
  onSaved,
}: {
  /** The rule being edited, or null to add one. */
  rule: Mapping | null
  /** What the edited rule covers now, in words. */
  covers: string
  onCancel: () => void
  lines: PlanLine[]
  projectId: string
  planId: string
  planVersion: number
  onSaved: () => void
}) {
  const toast = useToast()
  const keys = useRef(new IntentKeys())
  const canSeeStages = useCan('inventory:view') // the server's permission for tower schedules
  const [f, setF] = useState(() =>
    rule
      ? {
          ...blank,
          sequence: String(rule.sequence),
          trigger: rule.trigger as string,
          offset_days: String(rule.offset_days),
          percentage: rule.percentage,
          certificate_policy: rule.certificate_policy as string,
          target: 'keep' as const,
        }
      : lines[0]
        ? { ...blank, ...fromLine(lines[0]) }
        : blank,
  )
  const [error, setError] = useState<string | null>(null)
  const set = (k: keyof typeof blank, v: string) => setF((c) => ({ ...c, [k]: v }))
  const problems = [
    !/^(?:[1-9]|[12]\d|30)$/.test(f.sequence) && 'Line number runs from 1 to 30.',
    !/^(100(\.0{1,2})?|[1-9]\d?(\.\d{1,2})?|0\.(0[1-9]|[1-9]\d?))$/.test(f.percentage) &&
      'Percent is above zero, up to 100, with two decimals at most.',
    !(/^\d+$/.test(f.offset_days) && Number(f.offset_days) <= 365) &&
      'Offset runs from 0 to 365 days.',
    f.trigger === 'on_stage' &&
      f.target === 'unit' &&
      !f.milestone_id &&
      'A stage trigger needs the unit milestone it waits for.',
    f.target === 'tower' && !f.tower_id && 'Choose the tower.',
    f.trigger === 'on_stage' &&
      f.target === 'tower' &&
      f.tower_id &&
      !f.milestone_id &&
      'Choose the tower milestone the rule waits for.',
    f.trigger === 'on_stage' &&
      f.certificate_policy !== 'required' &&
      'A stage trigger requires a certificate.',
  ].filter(Boolean) as string[]
  // A milestone releases what it belongs to: a unit milestone that unit, a tower milestone every
  // unit of that tower. A project-wide stage rule would also stop the normal billing of the rest.
  const stage: Pick<MappingDraft, 'scope' | 'milestone_id'> = {
    scope:
      f.target === 'tower'
        ? { kind: 'tower', tower_id: f.tower_id }
        : { kind: 'unit', unit_id: f.unit_id },
    milestone_id: f.milestone_id,
  }
  const save = async () => {
    setError(null)
    const change: MappingUpdate | null = rule && {
      expected_version: rule.version,
      offset_days: Number(f.offset_days),
      certificate_policy: f.certificate_policy as MappingDraft['certificate_policy'],
      percentage: f.percentage,
      ...(f.trigger === 'on_stage' && f.target !== 'keep' ? stage : {}),
    }
    const draft: MappingDraft = {
      payment_plan_id: planId,
      plan_version: planVersion,
      sequence: Number(f.sequence),
      trigger: f.trigger as MappingDraft['trigger'],
      // Any other trigger covers the whole project, or one tower.
      scope: f.target === 'tower' ? { kind: 'tower', tower_id: f.tower_id } : { kind: 'project' },
      offset_days: Number(f.offset_days),
      certificate_policy: f.certificate_policy as MappingDraft['certificate_policy'],
      percentage: f.percentage,
      ...(f.trigger === 'on_stage' ? stage : {}),
    }
    try {
      if (rule && change)
        await paymentRules.update(projectId, keys.current.keyFor('save', change), rule.id, change)
      else await paymentRules.create(projectId, keys.current.keyFor('save', draft), draft)
      keys.current.settle('save')
      toast('Rule saved')
      onSaved()
    } catch (e) {
      setError(
        isStaleVersion(e)
          ? `The ${rule ? 'rule or its plan' : 'plan'} changed since you opened it. Reload and try again.`
          : isPending(e)
            ? 'The server has not confirmed payment rules yet.'
            : errorMessage(e),
      )
    }
  }
  return (
    <Card>
      <h2 className="text-subheading">
        {rule ? `Edit the rule for line ${rule.sequence}` : 'Add a rule'}
      </h2>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <FormField label="Plan line">
          {lines.length > 0 ? (
            <NamedSelect
              disabled={rule !== null}
              options={lines.map((l) => ({ id: String(l.seq), label: `${l.seq}. ${l.name}` }))}
              value={f.sequence}
              onChange={(seq) => {
                const line = lines.find((l) => String(l.seq) === seq)
                if (line) setF((c) => ({ ...c, ...fromLine(line) }))
              }}
            />
          ) : (
            <Input
              inputMode="numeric"
              disabled={rule !== null}
              value={f.sequence}
              onChange={(e) => set('sequence', e.target.value.trim())}
            />
          )}
        </FormField>
        <FormField label="Trigger">
          <Select
            options={LEGACY_TRIGGERS}
            disabled={rule !== null}
            value={f.trigger}
            onChange={(e) => set('trigger', e.target.value)}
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
          <Select
            options={['required', 'contract_only']}
            value={f.certificate_policy}
            onChange={(e) => set('certificate_policy', e.target.value)}
          />
        </FormField>
        {f.trigger === 'on_stage' && (
          <FormField label="Applies to">
            <NamedSelect
              options={[
                ...(rule ? [{ id: 'keep', label: `As now: ${covers}` }] : []),
                { id: 'unit', label: 'One unit' },
                { id: 'tower', label: 'Whole tower' },
              ]}
              value={f.target}
              onChange={(target) =>
                setF((c) => ({
                  ...c,
                  target: target as typeof blank.target,
                  milestone_id: '',
                  unit_id: '',
                  tower_id: '',
                }))
              }
            />
          </FormField>
        )}
        {f.trigger !== 'on_stage' && !rule && (
          <FormField label="Applies to">
            <NamedSelect
              options={[
                { id: 'unit', label: 'Whole project' },
                { id: 'tower', label: 'One tower' },
              ]}
              value={f.target}
              onChange={(target) =>
                setF((c) => ({
                  ...c,
                  target: target as typeof blank.target,
                  milestone_id: '',
                  unit_id: '',
                  tower_id: '',
                }))
              }
            />
          </FormField>
        )}
        {f.trigger === 'on_stage' && f.target === 'tower' && !canSeeStages && (
          <p role="alert" className="self-end text-body text-danger">
            Your role cannot read tower construction milestones, so a rule for a whole tower cannot
            be set up here. Ask an administrator for access to inventory.
          </p>
        )}
        {f.target === 'tower' && (f.trigger !== 'on_stage' || canSeeStages) && (
          <PickerField
            label="Tower"
            required
            value={f.tower_id}
            onChange={(id) => setF((c) => ({ ...c, tower_id: id, milestone_id: '' }))}
            load={towerOptions(projectId)}
          />
        )}
        {f.trigger === 'on_stage' && f.target === 'tower' && f.tower_id && (
          <PickerField
            key={f.tower_id}
            label="Tower milestone"
            required
            value={f.milestone_id}
            onChange={(id) => set('milestone_id', id)}
            load={towerMilestoneOptions(projectId, f.tower_id)}
            placeholder="Search by milestone"
          />
        )}
        {f.trigger === 'on_stage' && f.target === 'unit' && (
          <PickerField
            label="Unit milestone"
            required
            value={f.milestone_id}
            onChange={(id, option) =>
              setF((c) => ({
                ...c,
                milestone_id: id,
                unit_id: String(option?.meta?.unit_id ?? ''),
              }))
            }
            load={milestoneOptions(projectId)}
            placeholder="Search by unit or milestone"
          />
        )}
      </div>
      {f.trigger === 'on_stage' && f.target !== 'keep' && (
        <p className="mt-2 text-caption text-foreground-muted">
          {f.target === 'tower'
            ? 'One rule covers every unit of the tower. A unit with its own rule for this line follows that rule instead.'
            : 'The rule covers only the unit of the milestone you choose, and overrides a whole-tower rule for that unit. To cover every unit of a tower with one rule, choose Whole tower.'}
        </p>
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
        {rule && <Button onClick={onCancel}>Cancel</Button>}
        {problems[0] && <span className="text-caption text-foreground-muted">{problems[0]}</span>}
      </div>
    </Card>
  )
}
