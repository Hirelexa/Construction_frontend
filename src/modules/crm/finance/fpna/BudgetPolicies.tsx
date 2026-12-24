import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Badge, Button, Checkbox, DataTable, FormField, Input, Textarea } from '@shared/components'
import { fpna, moneyInput, type rc4_3_2 } from '@shared/api/planning'
import ActionDialog from '../spcf/ActionDialog'
import { useRc2Query } from './fpnaQuery'
import { useFpna } from './fpnaState'
import { LookupField } from './LookupField'
import Rc432Boundary from './Rc432Boundary'
import { Money, Panel } from './ui'

type BP = rc4_3_2.Rc432BudgetPolicy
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
export default function BudgetPolicies() {
  const { projectId, can } = useFpna()
  const manage = can('fpna_policy:manage')
  // The server lists these policies to budget viewers only (rc432ListBudgetPolicies: fpna_budget:view), while creating one
  // needs fpna_policy:manage alone. A policy manager without budget view may still save a draft, but never sees the list.
  const canList = can('fpna_budget:view')
  const [editing, setEditing] = useState(false)
  const [acting, setActing] = useState<{ p: BP; action: 'activate' | 'retire' } | null>(null)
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
          <Button size="sm" variant="primary" onClick={() => setEditing(true)}>
            <Plus size={14} aria-hidden="true" /> New unused-budget policy
          </Button>
        ) : undefined
      }
    >
      <p className="mb-3 text-caption text-foreground-muted">
        These decide what may be done with unused budget. Consumed, committed and reserved amounts
        never move, and no adjustment happens without a human decision.
      </p>
      {!canList ? (
        <p role="note" className="rounded-control bg-warning-soft px-3 py-2 text-caption">
          Your role may {manage ? 'create unused-budget policies, but may not ' : 'not '}list them:
          the list is shown only to people who can view budgets.
          {manage
            ? ' A draft you save will not appear here, and you cannot activate or retire one from this page. Activation is done by a different person who can both manage policies and view budgets.'
            : ''}
        </p>
      ) : (
        <Rc432Boundary
          query={q}
          what="Unused-budget policies"
          operations={['rc432ListBudgetPolicies']}
          isEmpty={(d) => d.items.length === 0}
          emptyTitle="No unused-budget policy is configured"
          emptyHint="Without an active policy the server applies only the basic rules: an amount cannot exceed what is transferable."
        >
          {(d) => (
            <DataTable
              embedded
              rowKey={(p) => p.id}
              rows={d.items}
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
                    <Badge tone={p.status === 'active' ? 'success' : 'neutral'}>{p.status}</Badge>
                  ),
                },
                { id: 'v', header: 'Version', render: (p: BP) => p.version },
                {
                  id: 'z',
                  header: '',
                  render: (p: BP) =>
                    manage ? (
                      <div className="flex gap-1">
                        {p.actions.map((a) => (
                          <Button
                            key={a}
                            size="sm"
                            variant="outline"
                            onClick={() => setActing({ p, action: a })}
                          >
                            {a === 'activate' ? 'Activate' : 'Retire'}
                          </Button>
                        ))}
                      </div>
                    ) : null,
                },
              ]}
            />
          )}
        </Rc432Boundary>
      )}
      {editing && (
        <NewPolicy
          listed={canList}
          onClose={() => setEditing(false)}
          onDone={() => {
            setEditing(false)
            q.reload()
          }}
        />
      )}
      {acting && (
        <Act
          p={acting.p}
          action={acting.action}
          onClose={() => setActing(null)}
          onDone={() => {
            setActing(null)
            q.reload()
          }}
        />
      )}
    </Panel>
  )
}

function Act({
  p,
  action,
  onClose,
  onDone,
}: {
  p: BP
  action: 'activate' | 'retire'
  onClose: () => void
  onDone: () => void
}) {
  const { projectId } = useFpna()
  const [reason, setReason] = useState('')
  const body = { action, expected_version: p.version, reason: reason.trim() }
  return (
    <ActionDialog
      title={action === 'activate' ? 'Activate this policy' : 'Retire this policy'}
      intent={`bpolicy-${action}-${p.id}-${p.version}`}
      body={body}
      danger={action === 'retire'}
      canConfirm={reason.trim().length >= 3}
      run={(key) => fpna.budgetPolicies.act(projectId, key, p.id, body)}
      onClose={onClose}
      onDone={onDone}
    >
      <p className="text-body">{p.name}</p>
      <FormField label="Reason" required>
        <Textarea maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
    </ActionDialog>
  )
}

function NewPolicy({
  listed,
  onClose,
  onDone,
}: {
  /** Whether this person can see the list the new draft joins. */
  listed: boolean
  onClose: () => void
  onDone: () => void
}) {
  const { projectId, today } = useFpna()
  const [f, setF] = useState({
    name: '',
    cap: '',
    percent: '',
    expiry: '',
    ahead: '',
    sameYear: false,
    department: '',
    from: today,
    until: '',
    reason: '',
  })
  const [kinds, setKinds] = useState<Kind[]>([])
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
    eligible_category_ids: [],
    department_id: f.department || null,
    project_id: projectId,
    effective_from: f.from,
    expires_on: f.until || null,
    reason: f.reason.trim(),
  }
  return (
    <ActionDialog
      title="New unused-budget policy"
      subtitle={
        listed
          ? 'It takes effect only when activated. Enter only values the business has approved.'
          : 'It takes effect only when activated, by a different person who can view budgets. Your role cannot list unused-budget policies, so the saved draft will not appear on this page. Enter only values the business has approved.'
      }
      intent={`bpolicy-new-${JSON.stringify(body)}`}
      body={body}
      canConfirm={!bad}
      confirmLabel="Save as draft"
      run={(key) => fpna.budgetPolicies.create(projectId, key, body)}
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
