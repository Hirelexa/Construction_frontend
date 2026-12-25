import { useState } from 'react'
import { Badge, Button, DataTable, FormField, Input, Textarea, Checkbox } from '@shared/components'
import { fpna, type rc4_3_2, type rc4_final } from '@shared/api/planning'
import { NamedSelect } from '@shared/planning'
import ActionDialog from '../spcf/ActionDialog'
import { useRc2Query } from './fpnaQuery'
import { useFpna } from './fpnaState'
import Rc432Boundary from './Rc432Boundary'
import { Money, Panel } from './ui'
import { ANY_OF, canAny } from './screens'

type Rec = rc4_3_2.Rc432Recommendation
type RunRow = rc4_final.Rc432AutomationRun
const SUGGESTED: Record<Rec['suggested_action'], string> = {
  carry_forward: 'Carry forward',
  redistribute: 'Redistribute',
  transfer: 'Transfer',
  retain: 'Retain',
  surrender: 'Surrender',
  lapse: 'Lapse',
  review: 'Review',
}
const KIND: Record<Rec['kind'], string> = {
  unused_budget: 'Unused budget',
  overspend: 'Overspend',
  projected_overrun: 'Projected overrun',
  month_end: 'Month end',
  carry_expiry: 'Carried budget expiring',
}

/**
 * Budget recommendations produced by the backend's rules (not a model). A recommendation is advice with its evidence: converting
 * it prepares a request that still needs a person's approval, and dismissing it needs a reason. Nothing here moves money.
 */
export function Recommendations() {
  const { projectId } = useFpna()
  const [status, setStatus] = useState('open')
  const [acting, setActing] = useState<{ r: Rec; action: 'convert' | 'dismiss' } | null>(null)
  const q = useRc2Query(`fpna-recommendations:${projectId}:${status}`, () =>
    fpna.recommendations.list(projectId, { ...(status ? { status } : {}), limit: 50 }),
  )
  return (
    <Panel title="Budget recommendations">
      <p className="mb-3 text-caption text-foreground-muted">
        Calculated by rules. A recommendation never moves money: converting one prepares a request
        that a different person must approve.
      </p>
      <div className="mb-3 max-w-xs">
        <FormField label="Status">
          <NamedSelect
            options={[
              { id: 'open', label: 'Open' },
              { id: 'converted', label: 'Converted' },
              { id: 'dismissed', label: 'Dismissed' },
              { id: 'expired', label: 'Past expiry' },
              { id: '', label: 'All' },
            ]}
            value={status}
            onChange={setStatus}
          />
        </FormField>
      </div>
      <Rc432Boundary
        query={q}
        what="Budget recommendations"
        operations={['rc432ListBudgetRecommendations']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="No recommendation"
      >
        {(d) => (
          <DataTable
            embedded
            rowKey={(r) => r.id}
            rows={d.items}
            columns={[
              { id: 'k', header: 'Issue', render: (r: Rec) => KIND[r.kind] },
              { id: 'm', header: 'Period', render: (r: Rec) => r.month },
              { id: 'a', header: 'Amount', render: (r: Rec) => <Money value={r.amount} /> },
              { id: 's', header: 'Suggested', render: (r: Rec) => SUGGESTED[r.suggested_action] },
              { id: 'e', header: 'Explanation', render: (r: Rec) => r.explanation },
              {
                id: 'v',
                header: 'Evidence',
                render: (r: Rec) =>
                  r.evidence.map((x) => `${x.metric} ${x.value} (${x.period})`).join('; '),
              },
              { id: 'o', header: 'Owner', render: (r: Rec) => r.assigned_role },
              {
                id: 'x',
                header: 'Expires',
                render: (r: Rec) => new Date(r.expires_at).toLocaleDateString('en-IN'),
              },
              {
                id: 't',
                header: 'Status',
                render: (r: Rec) => (
                  <Badge tone={r.status === 'open' ? 'warning' : 'neutral'}>{r.status}</Badge>
                ),
              },
              {
                id: 'z',
                header: '',
                render: (r: Rec) => (
                  <div className="flex gap-1">
                    {r.actions.map((a) => (
                      <Button
                        key={a}
                        size="sm"
                        variant="outline"
                        onClick={() => setActing({ r, action: a })}
                      >
                        {a === 'convert' ? 'Prepare request' : 'Dismiss'}
                      </Button>
                    ))}
                  </div>
                ),
              },
            ]}
          />
        )}
      </Rc432Boundary>
      {acting && (
        <Act
          r={acting.r}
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
  r,
  action,
  onClose,
  onDone,
}: {
  r: Rec
  action: 'convert' | 'dismiss'
  onClose: () => void
  onDone: () => void
}) {
  const { projectId } = useFpna()
  const [reason, setReason] = useState('')
  const [target, setTarget] = useState<rc4_3_2.Rc432RecommendationAction['target_action']>(
    action === 'dismiss'
      ? 'none'
      : r.suggested_action === 'review' ||
          r.suggested_action === 'redistribute' ||
          r.suggested_action === 'transfer'
        ? 'carry_forward'
        : r.suggested_action,
  )
  const body: rc4_3_2.Rc432RecommendationAction = {
    action,
    expected_version: r.version,
    reason: reason.trim(),
    target_action: action === 'dismiss' ? 'none' : target,
  }
  return (
    <ActionDialog
      title={
        action === 'convert'
          ? 'Prepare a request from this recommendation'
          : 'Dismiss this recommendation'
      }
      subtitle={
        action === 'convert'
          ? 'This only prepares a draft request. Nothing is approved or moved.'
          : undefined
      }
      intent={`recommendation-${action}-${r.id}-${r.version}-${target}`}
      body={body}
      canConfirm={reason.trim().length >= 3}
      run={(key) => fpna.recommendations.act(projectId, key, r.id, body)}
      onClose={onClose}
      onDone={onDone}
    >
      {action === 'convert' && (
        <FormField label="Prepare as">
          <NamedSelect
            options={[
              { id: 'carry_forward', label: 'Carry-forward request' },
              { id: 'retain', label: 'Retain' },
              { id: 'surrender', label: 'Surrender' },
              { id: 'lapse', label: 'Lapse' },
            ]}
            value={target}
            onChange={(v) => setTarget(v as typeof target)}
          />
        </FormField>
      )}
      <FormField label="Reason" required>
        <Textarea maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
    </ActionDialog>
  )
}

const RULES: rc4_3_2.Rc432AutomationInput['rules'] = [
  'month_end',
  'unused_budget',
  'overspend',
  'projected_overrun',
  'delayed_collection',
  'cash_shortage',
  'financing_due',
  'channel_efficiency',
  'borrowing_dependency',
  'pending_approvals',
  'unreconciled_bank',
  'carry_expiry',
]
const RULE_LABEL: Record<string, string> = {
  month_end: 'Month end',
  carry_expiry: 'Carried budget expiring',
  unused_budget: 'Unused budget',
  overspend: 'Overspend',
  projected_overrun: 'Projected overrun',
  delayed_collection: 'Delayed collections',
  cash_shortage: 'Cash shortage',
  financing_due: 'Upcoming debt obligations',
  channel_efficiency: 'Marketing channel efficiency',
  borrowing_dependency: 'Financing dependency',
  pending_approvals: 'Pending approvals',
  unreconciled_bank: 'Unmatched bank transactions',
}

/**
 * The runs of the backend's insight rules, and a run on demand. RC4 final.2: the list opens to fpna_automation:view, :run or
 * :manage, and a run needs :run or :manage; neither depends on insight or policy grants. A row says which rule ran for which
 * period, how it ended and how many insights it created or skipped as duplicates, never an insight's figures, which still need
 * fpna_insight:view. There is no configuration operation, so manage offers nothing beyond view and run.
 */
export function AutomationRuns() {
  const { projectId, can, today } = useFpna()
  const [running, setRunning] = useState(false)
  const open = canAny(can, ANY_OF.automationRuns)
  const q = useRc2Query(
    `fpna-automation:${projectId}`,
    () => fpna.automation.runs(projectId, { limit: 30 }),
    open,
  )
  if (!open) return null
  return (
    <Panel
      title="Insight rule runs"
      actions={
        canAny(can, ANY_OF.automationRun) ? (
          <Button size="sm" onClick={() => setRunning(true)}>
            Run rules now
          </Button>
        ) : undefined
      }
    >
      <p className="mb-3 text-caption text-foreground-muted">
        Each run lists the rule, its period and its outcome only. The insights it created are read
        on Financial insights, by people who may view insights.
      </p>
      <Rc432Boundary
        query={q}
        what="Insight rule runs"
        operations={['rc432ListAutomationRuns']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="No rule has run yet"
      >
        {(d) => (
          <DataTable
            embedded
            rowKey={(r) => r.id}
            rows={d.items}
            columns={[
              { id: 'r', header: 'Rule', render: (r: RunRow) => RULE_LABEL[r.rule] ?? r.rule },
              { id: 'p', header: 'Period', render: (r: RunRow) => r.period },
              {
                id: 's',
                header: 'Status',
                render: (r: RunRow) => RUN_STATUS[r.status] ?? r.status,
              },
              { id: 'c', header: 'Insights created', render: (r: RunRow) => r.created },
              {
                id: 'd',
                header: 'Duplicates skipped',
                render: (r: RunRow) => r.duplicates_skipped,
              },
              {
                id: 'w',
                header: 'Started',
                render: (r: RunRow) => new Date(r.started_at).toLocaleString('en-IN'),
              },
              { id: 'e', header: 'Error', render: (r: RunRow) => r.error ?? '—' },
            ]}
          />
        )}
      </Rc432Boundary>
      {running && (
        <Run
          month={today.slice(0, 7)}
          onClose={() => setRunning(false)}
          onDone={() => {
            setRunning(false)
            q.reload()
          }}
        />
      )}
    </Panel>
  )
}
const RUN_STATUS: Record<string, string> = {
  succeeded: 'Succeeded',
  failed: 'Failed',
  skipped: 'Skipped',
}

function Run({
  month: m0,
  onClose,
  onDone,
}: {
  month: string
  onClose: () => void
  onDone: () => void
}) {
  const { projectId } = useFpna()
  const [month, setMonth] = useState(m0)
  const [rules, setRules] = useState<string[]>([])
  const body = { month, rules: rules as rc4_3_2.Rc432AutomationInput['rules'] }
  return (
    <ActionDialog
      title="Run insight rules"
      subtitle="The rules read authorized figures and create insights for people to review. They change no budget."
      intent={`automation-${month}-${rules.join(',')}`}
      body={body}
      canConfirm={rules.length > 0 && /^\d{4}-\d{2}$/.test(month)}
      confirmLabel="Run"
      run={(key) => fpna.automation.run(projectId, key, body)}
      onClose={onClose}
      onDone={onDone}
    >
      <FormField label="Month (YYYY-MM)" required>
        <Input value={month} onChange={(e) => setMonth(e.target.value)} />
      </FormField>
      <fieldset className="flex flex-col gap-1">
        <legend className="text-label font-medium">Rules</legend>
        {RULES.map((r) => (
          <Checkbox
            key={r}
            label={RULE_LABEL[r]}
            checked={rules.includes(r)}
            onChange={(e) =>
              setRules(e.target.checked ? [...rules, r] : rules.filter((x) => x !== r))
            }
          />
        ))}
      </fieldset>
    </ActionDialog>
  )
}
