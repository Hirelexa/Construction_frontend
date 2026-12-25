import { useState } from 'react'
import { Plus } from 'lucide-react'
import {
  Badge,
  Button,
  Checkbox,
  DataTable,
  Drawer,
  FormField,
  Input,
  Textarea,
} from '@shared/components'
import { IntentKeys, fpna, moneyInput, type rc4_3_2 } from '@shared/api/planning'
import { NamedSelect, PickerField } from '@shared/planning'
import { errorMessage } from '@shared/api/client'
import ActionDialog from '../../spcf/ActionDialog'
import { useRc2Query } from '../fpnaQuery'
import { useFpna } from '../fpnaState'
import { LookupField } from '../LookupField'
import { useUserNames } from '../lookupApi'
import Rc432Boundary from '../Rc432Boundary'
import { Money, Panel } from '../ui'
import BudgetPolicies from '../BudgetPolicies'
import { AutomationRuns } from '../Recommendations'
import { TRANSACTION_TYPES, policyProjectError } from '../rc432Model'
import { useDeptView } from './planParts'
import { ANY_OF, canAny } from '../screens'

type Policy = rc4_3_2.Rc432Policy
type PolicyInput = rc4_3_2.Rc432PolicyInput
const typeLabel = (t: string) => TRANSACTION_TYPES.find((x) => x.id === t)?.label ?? t
const STATUS_TONE: Record<string, 'success' | 'warning' | 'neutral' | 'info'> = {
  active: 'success',
  draft: 'warning',
  retired: 'neutral',
  superseded: 'neutral',
}

/**
 * S29 Approval policies. A policy decides, for one kind of transaction in a scope and an amount range, which approval levels apply
 * and how they are routed. Policies are data the business enters: no amount, level or role is suggested or pre-filled, and nothing
 * here approves or posts anything. The server validates a policy (overlaps, gaps, circular routes, self-approval), previews the
 * approval path for an illustrative amount without creating a transaction, versions every change, and activates or retires it.
 */
export default function ApprovalPolicies() {
  const { projectId, can } = useFpna()
  const manage = can('fpna_policy:manage')
  // The screen also opens to a budget-policy preparer or approver (RC4 final, x-permission-any) who may not read approval
  // policies: those panels are then not requested, and the budget policies and the rule runs below still are.
  const view = can('fpna_policy:view')
  // A department-limited person gets only the read-only budget policies of their departments: approval policies, the
  // approval-path preview and the rule runs span departments and are not requested.
  const { limited } = useDeptView()
  const [type, setType] = useState('')
  const [status, setStatus] = useState('')
  const [editing, setEditing] = useState<Policy | 'new' | null>(null)
  const [acting, setActing] = useState<{ policy: Policy; action: 'activate' | 'retire' } | null>(
    null,
  )
  const [history, setHistory] = useState<Policy | null>(null)
  const q = useRc2Query(
    `fpna-policies:${projectId}:${type}:${status}`,
    () =>
      fpna.policies.list(projectId, {
        ...(type ? { transaction_type: type } : {}),
        ...(status ? { status } : {}),
        limit: 100,
      }),
    view && !limited,
  )
  const name = useUserNames()
  // RC4 final.2: a holder of an automation key opens this screen for the runs alone when they hold no policy grant.
  const policyGrant = canAny(can, ANY_OF.policies)
  const automation = canAny(can, ANY_OF.automationRuns)
  if (!policyGrant)
    return automation ? <AutomationRuns /> : null
  if (limited)
    return (
      <div className="flex flex-col gap-4">
        <BudgetPolicies restricted />
        {automation && <AutomationRuns />}
      </div>
    )
  return (
    <div className="flex flex-col gap-4">
      {view ? (
        <Panel
          title="Approval policies"
          actions={
            manage ? (
              <Button size="sm" variant="primary" onClick={() => setEditing('new')}>
                <Plus size={14} aria-hidden="true" /> New policy
              </Button>
            ) : undefined
          }
        >
          <p className="mb-3 text-caption text-foreground-muted">
            A policy applies to one kind of transaction, within its project or department, for
            amounts above the minimum, up to and including the maximum (no maximum means no upper
            limit). To continue with another policy, start it at the previous maximum: an amount
            equal to that maximum stays with the first policy. Use the preview below to check any
            boundary amount. The business sets every amount and approver: none is suggested here. A
            policy takes effect only when it is activated, and the person who prepared a transaction
            is never one of its approvers.
          </p>
          <div className="mb-3 grid gap-3 sm:grid-cols-3">
            <FormField label="Transaction type">
              <NamedSelect
                options={[{ id: '', label: 'All types' }, ...TRANSACTION_TYPES]}
                value={type}
                onChange={setType}
              />
            </FormField>
            <FormField label="Status">
              <NamedSelect
                options={[
                  { id: '', label: 'All statuses' },
                  { id: 'draft', label: 'Draft' },
                  { id: 'active', label: 'Active' },
                  { id: 'retired', label: 'Retired' },
                  { id: 'superseded', label: 'Superseded' },
                ]}
                value={status}
                onChange={setStatus}
              />
            </FormField>
          </div>
          <Rc432Boundary
            query={q}
            what="Approval policies"
            operations={['rc432ListApprovalPolicies']}
            isEmpty={(d) => d.items.length === 0}
            emptyTitle="No approval policy is configured"
            emptyHint="Until a policy is active, approvals follow the project's workflow: one level, any approver for any amount."
          >
            {(d) => (
              <DataTable
                embedded
                rowKey={(p) => p.id}
                rows={d.items}
                columns={[
                  { id: 'n', header: 'Policy', render: (p: Policy) => p.name },
                  {
                    id: 't',
                    header: 'Transaction type',
                    render: (p: Policy) => typeLabel(p.transaction_type),
                  },
                  {
                    id: 's',
                    header: 'Scope',
                    render: (p: Policy) =>
                      [
                        p.department_id ? 'One department' : 'Every department',
                        p.project_id ? 'this project' : 'every project',
                      ].join(', '),
                  },
                  {
                    id: 'a',
                    header: 'Minimum',
                    render: (p: Policy) => <Money value={p.min_amount} />,
                  },
                  {
                    id: 'x',
                    header: 'Maximum',
                    render: (p: Policy) =>
                      p.max_amount ? <Money value={p.max_amount} /> : 'No maximum',
                  },
                  {
                    id: 'l',
                    header: 'Approval levels',
                    render: (p: Policy) =>
                      `${p.levels.length} (${p.mode}${p.mode === 'parallel' ? `, ${p.required_count} needed` : ''}): ${p.levels
                        .map((l) => l.name)
                        .join(' › ')}`,
                  },
                  {
                    id: 'st',
                    header: 'Status',
                    render: (p: Policy) => (
                      <Badge tone={STATUS_TONE[p.status] ?? 'neutral'}>{p.status}</Badge>
                    ),
                  },
                  {
                    id: 'e',
                    header: 'Effective',
                    render: (p: Policy) =>
                      `${p.effective_from}${p.expires_on ? ` to ${p.expires_on}` : ' onwards'}`,
                  },
                  { id: 'v', header: 'Version', render: (p: Policy) => p.version },
                  { id: 'c', header: 'Prepared by', render: (p: Policy) => name(p.created_by) },
                  {
                    id: 'x2',
                    header: '',
                    render: (p: Policy) => (
                      <div className="flex flex-wrap gap-1">
                        {manage && (p.status === 'draft' || p.status === 'active') && (
                          <Button size="sm" variant="outline" onClick={() => setEditing(p)}>
                            Edit
                          </Button>
                        )}
                        {manage &&
                          p.actions.map((a) => (
                            <Button
                              key={a}
                              size="sm"
                              variant="outline"
                              onClick={() => setActing({ policy: p, action: a })}
                            >
                              {a === 'activate' ? 'Activate' : 'Retire'}
                            </Button>
                          ))}
                        <Button size="sm" variant="outline" onClick={() => setHistory(p)}>
                          History
                        </Button>
                      </div>
                    ),
                  },
                ]}
              />
            )}
          </Rc432Boundary>
        </Panel>
      ) : (
        <p role="note" className="rounded-control bg-pale px-3 py-2 text-caption">
          Your role does not read approval policies, so they and the approval-path preview are not
          shown. The unused-budget policies below are open to you.
        </p>
      )}
      {view && <Simulation />}
      <BudgetPolicies />
      {/* Managing the insight rules does not need insight access: the run rows hold no insight figures (RC4 final). */}
      {automation && <AutomationRuns />}
      {editing && (
        <PolicyDialog
          policy={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onDone={() => {
            setEditing(null)
            q.reload()
          }}
        />
      )}
      {acting && (
        <PolicyAct
          policy={acting.policy}
          action={acting.action}
          onClose={() => setActing(null)}
          onDone={() => {
            setActing(null)
            q.reload()
          }}
        />
      )}
      {history && <PolicyHistory policy={history} onClose={() => setHistory(null)} />}
    </div>
  )
}

function PolicyAct({
  policy,
  action,
  onClose,
  onDone,
}: {
  policy: Policy
  action: 'activate' | 'retire'
  onClose: () => void
  onDone: () => void
}) {
  const { projectId } = useFpna()
  const [reason, setReason] = useState('')
  const body = { action, expected_version: policy.version, reason: reason.trim() }
  return (
    <ActionDialog
      title={action === 'activate' ? 'Activate this policy' : 'Retire this policy'}
      subtitle={
        action === 'activate'
          ? 'From its effective date the policy decides the approval path for matching transactions. It must be activated by a different person from the one who last edited it. A transaction keeps the version it was submitted under.'
          : 'The policy stops applying to new transactions. Its history is kept.'
      }
      intent={`policy-${action}-${policy.id}-${policy.version}`}
      body={body}
      danger={action === 'retire'}
      canConfirm={reason.trim().length >= 3}
      confirmLabel={action === 'activate' ? 'Activate' : 'Retire'}
      describeError={policyProjectError}
      run={(key) => fpna.policies.act(projectId, key, policy.id, body)}
      onClose={onClose}
      onDone={onDone}
    >
      <p className="text-body">
        {policy.name} · {typeLabel(policy.transaction_type)} · version {policy.version}
      </p>
      <FormField label="Reason" required>
        <Textarea maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
    </ActionDialog>
  )
}

function PolicyHistory({ policy, onClose }: { policy: Policy; onClose: () => void }) {
  const { projectId } = useFpna()
  const name = useUserNames()
  const q = useRc2Query(`fpna-policy-versions:${projectId}:${policy.id}`, () =>
    fpna.policies.versions(projectId, policy.id, { limit: 100 }),
  )
  return (
    <Drawer open title="Policy history" subtitle={policy.name} onClose={onClose}>
      <Rc432Boundary
        query={q}
        what="Policy history"
        operations={['rc432ListApprovalPolicyVersions']}
      >
        {(d) => (
          <DataTable
            embedded
            rowKey={(p) => `${p.id}:${p.version}`}
            rows={d.items}
            columns={[
              { id: 'v', header: 'Version', render: (p: Policy) => p.version },
              { id: 's', header: 'Status', render: (p: Policy) => p.status },
              {
                id: 'a',
                header: 'Amounts',
                render: (p: Policy) => (
                  <>
                    <Money value={p.min_amount} /> to{' '}
                    {p.max_amount ? <Money value={p.max_amount} /> : 'no maximum'}
                  </>
                ),
              },
              {
                id: 'e',
                header: 'Effective',
                render: (p: Policy) =>
                  `${p.effective_from}${p.expires_on ? ` to ${p.expires_on}` : ''}`,
              },
              { id: 'b', header: 'Prepared by', render: (p: Policy) => name(p.created_by) },
              {
                id: 'w',
                header: 'Activated by',
                render: (p: Policy) => (p.activated_by ? name(p.activated_by) : '—'),
              },
              {
                id: 'c',
                header: 'Created',
                render: (p: Policy) => new Date(p.created_at).toLocaleString('en-IN'),
              },
            ]}
          />
        )}
      </Rc432Boundary>
    </Drawer>
  )
}

type LevelRow = { name: string; user: string; kind: 'user' | 'role' }
const emptyLevel = (): LevelRow => ({ name: '', user: '', kind: 'user' })

/** Eligible approvers for the chosen transaction type, from the server: only people or roles who could decide it are offered. */
function ApproverField({
  label,
  type,
  value,
  onChange,
  only,
  required,
}: {
  label: string
  type: string
  value: string
  onChange: (id: string, kind: 'user' | 'role') => void
  only?: 'user' | 'role'
  required?: boolean
}) {
  const { projectId } = useFpna()
  return (
    <PickerField
      label={label}
      required={required}
      value={value}
      onChange={(id, o) => onChange(id, o?.hint === 'role' ? 'role' : 'user')}
      load={async (q: string) =>
        (
          await fpna.policyApprovers.list(projectId, {
            transaction_type: type,
            ...(only ? { kind: only } : {}),
            ...(q ? { search: q } : {}),
            limit: 20,
          })
        ).items.map((o) => ({ id: o.id, label: o.label, hint: o.kind }))
      }
      placeholder={`Search ${label.toLowerCase()}`}
    />
  )
}

function PolicyDialog({
  policy,
  onClose,
  onDone,
}: {
  policy: Policy | null
  onClose: () => void
  onDone: () => void
}) {
  const { projectId, today } = useFpna()
  const keys = useState(() => new IntentKeys())[0]
  const [f, setF] = useState({
    name: policy?.name ?? '',
    type: (policy?.transaction_type ?? 'budget_movement') as PolicyInput['transaction_type'],
    min: policy?.min_amount ?? '',
    max: policy?.max_amount ?? '',
    department: policy?.department_id ?? '',
    scope: policy ? (policy.project_id ? 'project' : 'all') : 'project',
    mode: (policy?.mode ?? 'sequential') as PolicyInput['mode'],
    count: String(policy?.required_count ?? 1),
    delegation: policy?.delegation_allowed ?? false,
    from: policy?.effective_from ?? today,
    until: policy?.expires_on ?? '',
    reason: '',
    escalateAfter: policy?.escalation ? String(policy.escalation.after_hours) : '',
    escalateTo: policy?.escalation?.to_user_id ?? '',
  })
  const [levels, setLevels] = useState<LevelRow[]>(
    policy?.levels.map((l) => ({
      name: l.name,
      user: l.approver_user_id ?? l.approver_role_id ?? '',
      kind: l.approver_user_id ? ('user' as const) : ('role' as const),
    })) ?? [emptyLevel()],
  )
  const [check, setCheck] = useState<rc4_3_2.Rc432Validation | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const min = moneyInput(f.min)
  const max = f.max.trim() === '' ? null : moneyInput(f.max)
  const problems = [
    f.name.trim().length < 3 && 'Name the policy.',
    min === null && 'Enter the minimum amount (rupees, up to two decimals).',
    f.max.trim() !== '' && max === null && 'The maximum amount is not a valid amount.',
    min &&
      max &&
      BigInt(max.replace('.', '')) < BigInt(min.replace('.', '')) &&
      'The maximum cannot be below the minimum.',
    levels.some((l) => l.name.trim() === '' || l.user === '') &&
      'Every level needs a name and an approver.',
    f.until && f.until < f.from && 'The expiry cannot be before the start.',
    Boolean(f.escalateAfter) !== Boolean(f.escalateTo) &&
      'Escalation needs both the hours and the person to escalate to, or neither.',
    f.reason.trim().length < 3 && 'Give the reason for this policy or change.',
  ].filter(Boolean) as string[]
  const body = (): PolicyInput => ({
    name: f.name.trim(),
    transaction_type: f.type,
    currency: 'INR',
    min_amount: min ?? '0.00',
    max_amount: max,
    department_id: f.department || null,
    project_id: f.scope === 'project' ? projectId : null,
    levels: levels.map((l, i) => ({
      name: l.name.trim(),
      order: i + 1,
      ...(l.kind === 'role' ? { approver_role_id: l.user } : { approver_user_id: l.user }),
    })),
    mode: f.mode,
    required_count: Math.max(1, Number(f.count) || 1),
    delegation_allowed: f.delegation,
    escalation:
      f.escalateAfter && f.escalateTo
        ? { after_hours: Number(f.escalateAfter), to_user_id: f.escalateTo }
        : null,
    effective_from: f.from,
    expires_on: f.until || null,
    reason: f.reason.trim(),
  })
  const validate = async () => {
    setBusy(true)
    setError(null)
    try {
      setCheck(await fpna.policies.validate(projectId, keys.keyFor('validate', body()), body()))
    } catch (e) {
      setError(policyProjectError(e) ?? errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  const set = (patch: Partial<typeof f>) => {
    setF({ ...f, ...patch })
    setCheck(null)
  }
  return (
    <ActionDialog
      title={policy ? 'Edit approval policy' : 'New approval policy'}
      subtitle={
        policy?.status === 'active'
          ? 'This saves a new draft version. The active policy stays in force until a different person activates the new version.'
          : 'Nothing takes effect until the policy is activated.'
      }
      intent={`policy-${policy?.id ?? 'new'}-${JSON.stringify(body())}`}
      body={body()}
      // A new policy is saved only after the server accepts it. A new version of an existing policy cannot be validated on its own (the
      // check would count the policy it replaces as a conflict), so the server's own refusal on save is what stops an invalid one.
      canConfirm={problems.length === 0 && (policy ? true : (check?.valid ?? false))}
      confirmLabel="Save as draft"
      describeError={policyProjectError}
      run={(key) =>
        policy
          ? fpna.policies.update(projectId, key, policy.id, body())
          : fpna.policies.create(projectId, key, body())
      }
      onClose={onClose}
      onDone={onDone}
    >
      <FormField label="Policy name" required>
        <Input value={f.name} maxLength={120} onChange={(e) => set({ name: e.target.value })} />
      </FormField>
      <FormField label="Transaction type" required>
        <NamedSelect
          options={TRANSACTION_TYPES}
          value={f.type}
          onChange={(v) => set({ type: v as typeof f.type })}
        />
      </FormField>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Minimum amount (₹)" required>
          <Input
            inputMode="decimal"
            value={f.min}
            onChange={(e) => set({ min: e.target.value.trim() })}
          />
        </FormField>
        <FormField label="Maximum amount (₹) (Leave empty for no upper limit)">
          <Input
            inputMode="decimal"
            value={f.max}
            onChange={(e) => set({ max: e.target.value.trim() })}
          />
        </FormField>
      </div>
      <p className="text-caption text-foreground-muted">
        The minimum is not included and the maximum is included. To continue with another policy,
        start it at the previous maximum.
      </p>
      <LookupField
        kind="department"
        label="Department (optional)"
        value={f.department}
        onChange={(id) => set({ department: id })}
      />
      <FormField label="Applies to">
        <NamedSelect
          options={[
            { id: 'project', label: 'This project only' },
            { id: 'all', label: 'Every project' },
          ]}
          value={f.scope}
          onChange={(v) => set({ scope: v })}
        />
      </FormField>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-label font-medium">Approval levels</legend>
        {levels.map((l, i) => (
          <div
            key={i}
            className="grid gap-2 rounded-control border border-line p-2 sm:grid-cols-[1fr_1fr_auto]"
          >
            <FormField label={`Level ${i + 1} name`} required>
              <Input
                value={l.name}
                onChange={(e) => {
                  setLevels(levels.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))
                  setCheck(null)
                }}
              />
            </FormField>
            <ApproverField
              label={`Level ${i + 1} approver`}
              type={f.type}
              required
              value={l.user}
              onChange={(id, kind) => {
                setLevels(levels.map((x, j) => (j === i ? { ...x, user: id, kind } : x)))
                setCheck(null)
              }}
            />
            {levels.length > 1 && (
              <Button
                size="sm"
                variant="outline"
                aria-label={`Remove level ${i + 1}`}
                onClick={() => {
                  setLevels(levels.filter((_, j) => j !== i))
                  setCheck(null)
                }}
              >
                Remove
              </Button>
            )}
          </div>
        ))}
        <div>
          <Button size="sm" variant="outline" onClick={() => setLevels([...levels, emptyLevel()])}>
            Add a level
          </Button>
        </div>
        <p className="text-caption text-foreground-muted">
          Only people or roles who could decide this kind of transaction are offered.
        </p>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Routing">
          <NamedSelect
            options={[
              { id: 'sequential', label: 'Sequential (one level after another)' },
              { id: 'parallel', label: 'Parallel (levels together)' },
            ]}
            value={f.mode}
            onChange={(v) => set({ mode: v as typeof f.mode })}
          />
        </FormField>
        <FormField label="Minimum decisions required">
          <Input
            inputMode="numeric"
            value={f.count}
            onChange={(e) => set({ count: e.target.value.replace(/\D/g, '') })}
          />
        </FormField>
      </div>
      <Checkbox
        label="Delegation allowed"
        checked={f.delegation}
        onChange={(e) => set({ delegation: e.target.checked })}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Escalate after (hours) (Optional)">
          <Input
            inputMode="numeric"
            value={f.escalateAfter}
            onChange={(e) => set({ escalateAfter: e.target.value.replace(/\D/g, '') })}
          />
        </FormField>
        <ApproverField
          label="Escalate to (optional)"
          type={f.type}
          only="user"
          value={f.escalateTo}
          onChange={(id) => set({ escalateTo: id })}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Effective from" required>
          <Input type="date" value={f.from} onChange={(e) => set({ from: e.target.value })} />
        </FormField>
        <FormField label="Expires on (Optional)">
          <Input type="date" value={f.until} onChange={(e) => set({ until: e.target.value })} />
        </FormField>
      </div>
      <FormField label="Reason" required>
        <Textarea
          maxLength={1000}
          value={f.reason}
          onChange={(e) => set({ reason: e.target.value })}
        />
      </FormField>
      {problems[0] && <p className="text-caption text-foreground-muted">{problems[0]}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          disabled={busy || problems.length > 0}
          onClick={validate}
        >
          {busy ? 'Checking…' : 'Validate with the server'}
        </Button>
        <span className="text-caption text-foreground-muted">
          {policy
            ? 'The server checks the new version when you save it.'
            : 'Saving is allowed only after the server accepts the policy.'}
        </span>
      </div>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {check && <ValidationResult v={check} />}
    </ActionDialog>
  )
}

function ValidationResult({ v }: { v: rc4_3_2.Rc432Validation }) {
  const groups: [string, string[]][] = [
    ['Overlapping or conflicting policies', v.conflicts],
    ['Amounts the policies do not cover', v.gaps],
    ['Circular routing', v.circular],
    ['Approvals no one could complete', v.deadlocks],
    ['Notes', v.notes],
  ]
  return (
    <div
      role="status"
      className={`rounded-control px-3 py-2 text-body ${v.valid ? 'bg-success-soft' : 'bg-danger-soft'}`}
    >
      <p className="font-medium">
        {v.valid
          ? 'The server accepts this policy.'
          : 'The server does not accept this policy yet.'}
      </p>
      {groups
        .filter(([, l]) => l.length > 0)
        .map(([t, l]) => (
          <div key={t} className="mt-1">
            <p className="font-medium">{t}</p>
            <ul className="list-disc pl-5">
              {l.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
        ))}
    </div>
  )
}

/** Preview the approval path for an illustrative amount. It creates nothing and approves nothing. */
function Simulation() {
  const { projectId, today } = useFpna()
  const keys = useState(() => new IntentKeys())[0]
  const [f, setF] = useState({
    amount: '',
    type: 'budget_movement' as PolicyInput['transaction_type'],
    asOf: today,
    department: '',
  })
  const [out, setOut] = useState<rc4_3_2.Rc432Simulation | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const amount = moneyInput(f.amount)
  const run = async () => {
    if (!amount) return
    const b: rc4_3_2.Rc432SimulationInput = {
      amount,
      as_of: f.asOf,
      currency: 'INR',
      project_id: projectId,
      transaction_type: f.type,
      department_id: f.department || null,
    }
    setBusy(true)
    setError(null)
    try {
      setOut(await fpna.policies.simulate(projectId, keys.keyFor('simulate', b), b))
    } catch (e) {
      setError(errorMessage(e))
      setOut(null)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Panel title="Preview the approval path">
      <p className="mb-3 text-caption text-foreground-muted">
        Enter an illustrative amount to see which policy and approval levels would apply. This is a
        preview: no transaction is created and nothing is approved.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <FormField label="Transaction type">
          <NamedSelect
            options={TRANSACTION_TYPES}
            value={f.type}
            onChange={(v) => setF({ ...f, type: v as typeof f.type })}
          />
        </FormField>
        <FormField label="Illustrative amount (₹)" required>
          <Input
            inputMode="decimal"
            value={f.amount}
            onChange={(e) => setF({ ...f, amount: e.target.value.trim() })}
          />
        </FormField>
        <FormField label="As of">
          <Input
            type="date"
            value={f.asOf}
            onChange={(e) => setF({ ...f, asOf: e.target.value })}
          />
        </FormField>
        <LookupField
          kind="department"
          label="Department (optional)"
          value={f.department}
          onChange={(id) => setF({ ...f, department: id })}
        />
      </div>
      <div className="mt-3">
        <Button variant="primary" disabled={!amount || busy} onClick={run}>
          {busy ? 'Working…' : 'Preview'}
        </Button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-danger">
          {error}
        </p>
      )}
      {out && (
        <div className="mt-3 flex flex-col gap-2" aria-label="Approval path preview">
          <p className="text-body">
            <Badge tone={out.coverage === 'covered' ? 'success' : 'danger'}>
              {out.coverage === 'covered'
                ? 'A policy covers this amount'
                : out.coverage === 'gap'
                  ? 'No policy covers this amount'
                  : 'Policies conflict'}
            </Badge>{' '}
            {out.explanation}
          </p>
          {out.blockers.length > 0 && (
            <ul className="list-disc pl-5 text-body text-danger">
              {out.blockers.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          )}
          {out.levels.length > 0 && (
            <DataTable
              embedded
              rowKey={(l) => String(l.order)}
              rows={out.levels}
              columns={[
                {
                  id: 'o',
                  header: 'Level',
                  render: (l: rc4_3_2.Rc432SimLevel) => `${l.order}. ${l.name}`,
                },
                {
                  id: 'a',
                  header: 'Approvers',
                  render: (l: rc4_3_2.Rc432SimLevel) =>
                    l.approvers
                      .map((a) =>
                        a.eligible ? a.name : `${a.name} (not eligible: ${a.reason ?? 'excluded'})`,
                      )
                      .join('; '),
                },
              ]}
            />
          )}
          <p className="text-caption text-foreground-muted">
            Routing: {out.mode === 'none' ? 'none' : out.mode}; decisions required:{' '}
            {out.required_count}.
          </p>
        </div>
      )}
    </Panel>
  )
}
