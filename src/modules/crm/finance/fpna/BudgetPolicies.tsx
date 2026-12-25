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
import { fpna, moneyInput, type rc4_3_2, type rc4_final } from '@shared/api/planning'
import ActionDialog from '../spcf/ActionDialog'
import { useRc2Query } from './fpnaQuery'
import { useFpna } from './fpnaState'
import { LookupField } from './LookupField'
import { useUserNames } from './lookupApi'
import { ANY_OF, canAny } from './screens'
import Rc432Boundary from './Rc432Boundary'
import { policyProjectError } from './rc432Model'
import { Money, Panel } from './ui'

type BP = rc4_final.Rc432BudgetPolicy
type Kind = BP['actions_allowed'][number]
const KINDS: { id: Kind; label: string }[] = [
  { id: 'carry_forward', label: 'Carry forward' },
  { id: 'redistribute', label: 'Redistribute' },
  { id: 'transfer', label: 'Transfer to another department' },
  { id: 'retain', label: 'Retain' },
  { id: 'surrender', label: 'Surrender' },
  { id: 'lapse', label: 'Lapse' },
]
const kindLabel = (k: string) => KINDS.find((x) => x.id === k)?.label ?? k

/**
 * Budget policies: which actions on unused budget are allowed, up to what amount or percentage, for how long a carry lasts and how far
 * ahead it may go. The business sets every value; none is pre-filled. A policy only takes effect when activated, and the server
 * checks every adjustment against the active policy (the preview says which one applied).
 */
export default function BudgetPolicies({ restricted = false }: { restricted?: boolean }) {
  const { projectId, can, limit } = useFpna()
  // Maker-checker (RC4 final): fpna_policy:manage prepares a policy (create, edit, withdraw a draft); fpna_budget:act, the
  // budget approver, activates, rejects or retires one. Whoever last changed a draft cannot activate it. The buttons are the
  // server's `actions` for this person, so nothing is offered that the server would refuse.
  // `restricted`: a department-limited person reads their own departments' policies only, with no action and no editing.
  // Organization-wide policies and policies without a department are not shown to them.
  const manage = can('fpna_policy:manage') && !restricted
  const approver = can('fpna_budget:act') && !restricted
  const mine = new Set([
    ...limit.departments.map((d) => d.id),
    ...(limit.assignments ?? []).map((a) => a.department_id),
  ])
  const visible = (p: BP) =>
    !restricted || (p.project_id !== null && p.department_id !== null && mine.has(p.department_id))
  // The list opens to any of fpna_budget:view, fpna_policy:view or fpna_policy:manage (x-permission-any).
  const canList = canAny(can, ANY_OF.budgetPolicies)
  const [editing, setEditing] = useState<BP | 'new' | null>(null)
  const [acting, setActing] = useState<{ p: BP; action: 'activate' | 'retire' } | null>(null)
  const [detail, setDetail] = useState<string | null>(null)
  const q = useRc2Query(
    `fpna-budget-policies:${projectId}`,
    () => fpna.budgetPolicies.list(projectId, { limit: 100 }),
    canList,
  )
  return (
    <Panel
      title="Unused-budget policies"
      actions={
        manage ? (
          <Button size="sm" variant="primary" onClick={() => setEditing('new')}>
            <Plus size={14} aria-hidden="true" /> New unused-budget policy
          </Button>
        ) : undefined
      }
    >
      <p className="mb-3 text-caption text-foreground-muted">
        These decide what may be done with unused budget. Consumed, committed and reserved amounts
        never move, and no adjustment happens without a human decision. A policy administrator
        prepares a draft; a budget approver activates it. Whoever last changed a draft cannot
        activate it.
      </p>
      {restricted && (
        <p role="note" className="mb-3 rounded-control bg-info-soft px-3 py-2 text-caption">
          Read only: you see the policies of your own departments on this project. Organization-wide
          policies, approval policies and their actions are managed by people who see every
          department.
        </p>
      )}
      {!canList ? (
        <p role="note" className="rounded-control bg-warning-soft px-3 py-2 text-caption">
          Your role may not list unused-budget policies.
        </p>
      ) : (
        <Rc432Boundary
          query={q}
          what="Unused-budget policies"
          operations={['rc432ListBudgetPolicies']}
          isEmpty={(d) => !(d.items as BP[]).some(visible)}
          emptyTitle={
            restricted
              ? 'No unused-budget policy for your departments'
              : 'No unused-budget policy is configured'
          }
          emptyHint="Without an active policy the server applies only the basic rules: an amount cannot exceed what is transferable."
        >
          {(d) => (
            <DataTable
              embedded
              rowKey={(p) => p.id}
              rows={(d.items as BP[]).filter(visible)}
              columns={[
                { id: 'n', header: 'Policy', render: (p: BP) => p.name },
                {
                  id: 'a',
                  header: 'Allowed actions',
                  render: (p: BP) => p.actions_allowed.map(kindLabel).join(', '),
                },
                {
                  id: 'c',
                  header: 'Carry cap',
                  render: (p: BP) =>
                    p.carry_cap_amount ? (
                      <Money value={p.carry_cap_amount} />
                    ) : p.carry_cap_percent ? (
                      `${p.carry_cap_percent}%`
                    ) : (
                      'No cap'
                    ),
                },
                {
                  id: 'x',
                  header: 'Expires after',
                  render: (p: BP) => (p.expiry_months ? `${p.expiry_months} months` : 'No expiry'),
                },
                {
                  id: 'm',
                  header: 'Months ahead',
                  render: (p: BP) => p.max_months_ahead ?? 'No limit',
                },
                {
                  id: 'y',
                  header: 'Same year only',
                  render: (p: BP) => (p.same_year_only ? 'Yes' : 'No'),
                },
                {
                  id: 's',
                  header: 'Status',
                  render: (p: BP) => (
                    <Badge tone={STATUS_TONE[p.status] ?? 'neutral'}>
                      {STATUS_LABEL[p.status]}
                    </Badge>
                  ),
                },
                { id: 'v', header: 'Version', render: (p: BP) => p.version },
                {
                  id: 'z',
                  header: '',
                  width: 220,
                  render: (p: BP) => (
                    <div className="flex flex-wrap items-center gap-1">
                      <Button size="sm" variant="outline" onClick={() => setDetail(p.id)}>
                        Details
                      </Button>
                      {manage && p.status === 'draft' && (
                        <Button size="sm" variant="outline" onClick={() => setEditing(p)}>
                          Edit draft
                        </Button>
                      )}
                      {!restricted && p.actions.map((a) => (
                        <Button
                          key={a}
                          size="sm"
                          variant="outline"
                          onClick={() => setActing({ p, action: a })}
                        >
                          {actionLabel(p, a, approver)}
                        </Button>
                      ))}
                      {!restricted && p.status === 'draft' && !p.actions.includes('activate') && (
                        <span className="text-caption text-foreground-muted">
                          {approver
                            ? 'Waiting for a budget approver: whoever last changed a draft cannot activate it.'
                            : 'Waiting for a budget approver'}
                        </span>
                      )}
                    </div>
                  ),
                },
              ]}
            />
          )}
        </Rc432Boundary>
      )}
      {editing && (
        <NewPolicy
          listed={canList}
          policy={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onDone={() => {
            const id = editing === 'new' ? null : editing.id
            setEditing(null)
            q.reload()
            if (id) setDetail(id)
          }}
        />
      )}
      {acting && (
        <Act
          p={acting.p}
          action={acting.action}
          approver={approver}
          onClose={() => setActing(null)}
          onDone={() => {
            const id = acting.p.id
            setActing(null)
            q.reload()
            // The changed policy is read again on its own, so its new status and actions are the server's.
            setDetail(id)
          }}
        />
      )}
      {detail && <PolicyDetail id={detail} onClose={() => setDetail(null)} />}
    </Panel>
  )
}

const STATUS_TONE: Record<BP['status'], 'success' | 'warning' | 'neutral'> = {
  draft: 'warning',
  active: 'success',
  retired: 'neutral',
}
const STATUS_LABEL: Record<BP['status'], string> = {
  draft: 'Draft',
  active: 'Active',
  retired: 'Retired',
}
/** `retire` on a draft withdraws it (the preparer) or rejects it (a budget approver); on an active policy it retires it. */
const actionLabel = (p: BP, a: 'activate' | 'retire', approver: boolean) =>
  a === 'activate'
    ? 'Activate'
    : p.status === 'draft'
      ? approver
        ? 'Reject draft'
        : 'Withdraw draft'
      : 'Retire'

/** One policy read on its own (rc432GetBudgetPolicy): after an action, and when opened from the list. */
function PolicyDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { projectId } = useFpna()
  const name = useUserNames()
  const q = useRc2Query(`fpna-budget-policy:${projectId}:${id}`, () =>
    fpna.budgetPolicies.get(projectId, id),
  )
  return (
    <Drawer open title="Unused-budget policy" onClose={onClose}>
      <Rc432Boundary query={q} what="This policy" operations={['rc432GetBudgetPolicy']}>
        {(p) => (
          <div className="flex flex-col gap-3">
            <p className="text-body">
              <span className="font-medium">{p.name}</span>{' '}
              <Badge tone={STATUS_TONE[p.status] ?? 'neutral'}>{STATUS_LABEL[p.status]}</Badge>
            </p>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-body">
              {(
                [
                  ['Version', String(p.version)],
                  ['Allowed actions', p.actions_allowed.map(kindLabel).join(', ') || '—'],
                  [
                    'Carry cap',
                    p.carry_cap_amount
                      ? null
                      : p.carry_cap_percent
                        ? `${p.carry_cap_percent}%`
                        : 'No cap',
                  ],
                  ['Expires after', p.expiry_months ? `${p.expiry_months} months` : 'No expiry'],
                  [
                    'Months ahead',
                    p.max_months_ahead === null ? 'No limit' : String(p.max_months_ahead),
                  ],
                  ['Same year only', p.same_year_only ? 'Yes' : 'No'],
                  ['Department', p.department_id ? 'One department' : 'Every department'],
                  ['Project', p.project_id ? 'This project' : 'Every project'],
                  [
                    'Effective',
                    `${p.effective_from}${p.expires_on ? ` to ${p.expires_on}` : ' onwards'}`,
                  ],
                  ['Prepared by', name(p.created_by)],
                ] as const
              ).map(([k, v]) => (
                <div key={k}>
                  <dt className="text-caption text-foreground-muted">{k}</dt>
                  <dd>{v ?? <Money value={p.carry_cap_amount} />}</dd>
                </div>
              ))}
            </dl>
            {p.status === 'draft' && !p.actions.includes('activate') && (
              <p role="status" className="rounded-control bg-pale px-3 py-2 text-caption">
                Waiting for a budget approver. Whoever last changed a draft cannot activate it.
              </p>
            )}
          </div>
        )}
      </Rc432Boundary>
    </Drawer>
  )
}

function Act({
  p,
  action,
  approver,
  onClose,
  onDone,
}: {
  p: BP
  action: 'activate' | 'retire'
  approver: boolean
  onClose: () => void
  onDone: () => void
}) {
  const { projectId } = useFpna()
  const [reason, setReason] = useState('')
  const body = { action, expected_version: p.version, reason: reason.trim() }
  const what = actionLabel(p, action, approver)
  return (
    <ActionDialog
      title={`${what}: ${p.name}`}
      subtitle={
        action === 'activate'
          ? 'From its effective date the server checks every unused-budget adjustment against this policy.'
          : undefined
      }
      intent={`bpolicy-${action}-${p.id}-${p.version}`}
      body={body}
      danger={action === 'retire'}
      confirmLabel={what}
      canConfirm={reason.trim().length >= 3}
      // A refusal (for example "A budget policy is approved and activated by a budget approver (fpna_budget:act).") is the
      // server's own message, shown as it is.
      describeError={policyProjectError}
      run={(key) => fpna.budgetPolicies.act(projectId, key, p.id, body)}
      onClose={onClose}
      onDone={onDone}
    >
      <FormField label="Reason" required>
        <Textarea maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
    </ActionDialog>
  )
}

function NewPolicy({
  listed,
  policy,
  onClose,
  onDone,
}: {
  /** Whether this person can see the list the new draft joins. */
  listed: boolean
  /** A draft to change, or null for a new one. */
  policy: BP | null
  onClose: () => void
  onDone: () => void
}) {
  const { projectId, today } = useFpna()
  const [f, setF] = useState({
    name: policy?.name ?? '',
    cap: policy?.carry_cap_amount ?? '',
    percent: policy?.carry_cap_percent ?? '',
    expiry: policy?.expiry_months == null ? '' : String(policy.expiry_months),
    ahead: policy?.max_months_ahead == null ? '' : String(policy.max_months_ahead),
    sameYear: policy?.same_year_only ?? false,
    department: policy?.department_id ?? '',
    from: policy?.effective_from ?? today,
    until: policy?.expires_on ?? '',
    reason: '',
  })
  const [kinds, setKinds] = useState<Kind[]>(policy?.actions_allowed ?? [])
  const cap = f.cap.trim() === '' ? null : moneyInput(f.cap)
  const bad =
    f.name.trim().length < 3 ||
    kinds.length === 0 ||
    (f.cap.trim() !== '' && cap === null) ||
    (f.percent !== '' && !(Number(f.percent) > 0 && Number(f.percent) <= 100)) ||
    f.reason.trim().length < 3
  const body: rc4_3_2.Rc432BudgetPolicyInput = {
    name: f.name.trim(),
    actions_allowed: kinds,
    carry_cap_amount: cap,
    carry_cap_percent: f.percent === '' ? null : f.percent,
    expiry_months: f.expiry === '' ? null : Number(f.expiry),
    max_months_ahead: f.ahead === '' ? null : Number(f.ahead),
    same_year_only: f.sameYear,
    eligible_category_ids: policy?.eligible_category_ids ?? [],
    department_id: f.department || null,
    project_id: policy ? policy.project_id : projectId,
    effective_from: f.from,
    expires_on: f.until || null,
    reason: f.reason.trim(),
  }
  return (
    <ActionDialog
      title={policy ? 'Edit this draft policy' : 'New unused-budget policy'}
      subtitle={
        listed
          ? 'It takes effect only when a budget approver activates it, and not by you once you have changed it. Enter only values the business has approved.'
          : 'It takes effect only when a budget approver activates it. Your role cannot list unused-budget policies, so the saved draft will not appear on this page. Enter only values the business has approved.'
      }
      intent={
        policy
          ? `bpolicy-edit-${policy.id}-${policy.version}-${JSON.stringify(body)}`
          : `bpolicy-new-${JSON.stringify(body)}`
      }
      body={body}
      canConfirm={!bad}
      confirmLabel="Save as draft"
      describeError={policyProjectError}
      run={(key) =>
        policy
          ? fpna.budgetPolicies.update(projectId, key, policy.id, body)
          : fpna.budgetPolicies.create(projectId, key, body)
      }
      onClose={onClose}
      onDone={onDone}
    >
      <FormField label="Policy name" required>
        <Input
          value={f.name}
          maxLength={120}
          onChange={(e) => setF({ ...f, name: e.target.value })}
        />
      </FormField>
      <fieldset className="flex flex-col gap-1">
        <legend className="text-label font-medium">Allowed actions</legend>
        {KINDS.map((k) => (
          <Checkbox
            key={k.id}
            label={k.label}
            checked={kinds.includes(k.id)}
            onChange={(e) =>
              setKinds(e.target.checked ? [...kinds, k.id] : kinds.filter((x) => x !== k.id))
            }
          />
        ))}
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Carry cap (₹) (Optional)">
          <Input
            inputMode="decimal"
            value={f.cap}
            onChange={(e) => setF({ ...f, cap: e.target.value.trim() })}
          />
        </FormField>
        <FormField label="Carry cap (% of the line) (Optional)">
          <Input
            inputMode="decimal"
            value={f.percent}
            onChange={(e) => setF({ ...f, percent: e.target.value.trim() })}
          />
        </FormField>
        <FormField label="A carry expires after (months) (Optional)">
          <Input
            inputMode="numeric"
            value={f.expiry}
            onChange={(e) => setF({ ...f, expiry: e.target.value.replace(/\D/g, '') })}
          />
        </FormField>
        <FormField label="Furthest month ahead (Optional)">
          <Input
            inputMode="numeric"
            value={f.ahead}
            onChange={(e) => setF({ ...f, ahead: e.target.value.replace(/\D/g, '') })}
          />
        </FormField>
      </div>
      <Checkbox
        label="Within the same fiscal year only"
        checked={f.sameYear}
        onChange={(e) => setF({ ...f, sameYear: e.target.checked })}
      />
      <LookupField
        kind="department"
        label="Department (optional)"
        value={f.department}
        onChange={(id) => setF({ ...f, department: id })}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Effective from" required>
          <Input
            type="date"
            value={f.from}
            onChange={(e) => setF({ ...f, from: e.target.value })}
          />
        </FormField>
        <FormField label="Expires on (Optional)">
          <Input
            type="date"
            value={f.until}
            onChange={(e) => setF({ ...f, until: e.target.value })}
          />
        </FormField>
      </div>
      <FormField label="Reason" required>
        <Textarea
          maxLength={1000}
          value={f.reason}
          onChange={(e) => setF({ ...f, reason: e.target.value })}
        />
      </FormField>
    </ActionDialog>
  )
}
