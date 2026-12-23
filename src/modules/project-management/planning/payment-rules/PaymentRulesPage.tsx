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
  milestoneOptions,
  towerOptions,
  useRc2Query,
} from '@shared/planning'
import { useCan } from '@shared/auth/useCan'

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
  const canManage = canCreate || canEdit
  const plans = useAsync(`pr-plans:${projectId}`, () => loadPaymentPlans(projectId))
  const towers = useAsync(`pr-towers:${projectId}`, () => loadTowers(projectId))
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
  const problems = [
    !/^(?:[1-9]|[12]\d|30)$/.test(f.sequence) && 'Line number runs from 1 to 30.',
    !/^(100(\.0{1,2})?|[1-9]\d?(\.\d{1,2})?|0\.(0[1-9]|[1-9]\d?))$/.test(f.percentage) &&
      'Percent is above zero, up to 100, with two decimals at most.',
    !(/^\d+$/.test(f.offset_days) && Number(f.offset_days) <= 365) &&
      'Offset runs from 0 to 365 days.',
    f.tower_id === '?' && 'Choose the tower this rule is for.',
    f.trigger === 'on_stage' &&
      !f.milestone_id &&
      'A stage trigger needs the construction milestone.',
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
      scope: f.tower_id ? { kind: 'tower', tower_id: f.tower_id } : { kind: 'project' },
      offset_days: Number(f.offset_days),
      certificate_policy: f.certificate_policy as MappingDraft['certificate_policy'],
      percentage: f.percentage,
      ...(f.milestone_id ? { milestone_id: f.milestone_id } : {}),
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
          <Select
            options={LEGACY_TRIGGERS}
            value={f.trigger}
            onChange={(e) => set('trigger', e.target.value)}
          />
        </FormField>
        <FormField label="Applies to">
          <Select
            options={['Whole project', 'One tower']}
            value={f.tower_id ? 'One tower' : 'Whole project'}
            onChange={(e) => set('tower_id', e.target.value === 'One tower' ? '?' : '')}
          />
        </FormField>
        {f.tower_id !== '' && (
          <PickerField
            label="Tower"
            required
            value={f.tower_id === '?' ? '' : f.tower_id}
            onChange={(id) => set('tower_id', id || '?')}
            load={towerOptions(projectId)}
            placeholder="Search towers"
          />
        )}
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
          <PickerField
            label="Construction milestone"
            required
            value={f.milestone_id}
            onChange={(id) => set('milestone_id', id)}
            load={milestoneOptions(
              projectId,
              f.tower_id && f.tower_id !== '?' ? { towerId: f.tower_id } : {},
            )}
            placeholder="Search milestones"
          />
        )}
      </div>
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
