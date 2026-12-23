import { useCallback, useEffect, useState } from 'react'
import { BellRing, FileSpreadsheet, Play, Plus, Send } from 'lucide-react'
import { ApiError, errorMessage } from '@shared/api/client'
import { authedFetch } from '@shared/auth/authedFetch'
import { useSession } from '@shared/auth/session'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  FormField,
  Input,
  Modal,
  PageHeader,
  StatTile,
  Textarea,
  useToast,
  type Column,
} from '@shared/components'
import { fmtDay, inr } from '@shared/utils/format'
import {
  addSuggestedRules,
  canSuggestRules,
  setRuleActive,
  type ReminderRule,
} from './reminderRules'
import { useFinance } from './useFinance'

type DemandLetter = {
  id: string
  booking_id: string
  letter_number: string
  milestone_name: string
  amount_due: string
  due_date: string
  status: string
  bank_disbursal_pack_url: string | null
  /** Who created the letter; that person cannot review it. */
  created_by?: string | null
}

type InflowProjection = {
  total_open_receivables: string
  total_pending_demands: string
  total_upcoming_milestones: string
  buckets: {
    month: string
    milestone_inflow: string
    demand_inflow: string
    invoice_receivable: string
    total_projected: string
  }[]
}

export default function FinanceAutomationPage() {
  const { projectId } = useFinance()
  const canRecord = useCan('finance:payments')
  const me = useSession()
  const toast = useToast()

  const [letters, setLetters] = useState<DemandLetter[]>([])
  const [rules, setRules] = useState<ReminderRule[]>([])
  const [inflow, setInflow] = useState<InflowProjection | null>(null)
  const [loading, setLoading] = useState(true)
  const [busyLetters, setBusyLetters] = useState<string[]>([])
  const [runningReminders, setRunningReminders] = useState(false)
  const [addingSuggested, setAddingSuggested] = useState(false)
  const [busyRules, setBusyRules] = useState<string[]>([])
  const [savingRule, setSavingRule] = useState(false)
  const [creatingRule, setCreatingRule] = useState(false)
  const [ruleName, setRuleName] = useState('')
  const [ruleStage, setRuleStage] = useState('t_minus_3')
  const [ruleOffset, setRuleOffset] = useState('-3')
  const [ruleChannel, setRuleChannel] = useState('whatsapp')
  const [ruleTemplate, setRuleTemplate] = useState(
    'Dear Customer, your installment of {{amount}} is due on {{due_date}}.',
  )

  const refresh = useCallback(async () => {
    const [dl, rList, proj] = await Promise.all([
      authedFetch<DemandLetter[]>(`/projects/${projectId}/demand-letters`),
      authedFetch<ReminderRule[]>(`/projects/${projectId}/payment-reminders/rules`),
      authedFetch<InflowProjection>(`/projects/${projectId}/inflow-projections`),
    ])
    setLetters(dl)
    setRules(rList)
    setInflow(proj)
  }, [projectId])

  useEffect(() => {
    let active = true
    Promise.all([
      authedFetch<DemandLetter[]>(`/projects/${projectId}/demand-letters`),
      authedFetch<ReminderRule[]>(`/projects/${projectId}/payment-reminders/rules`),
      authedFetch<InflowProjection>(`/projects/${projectId}/inflow-projections`),
    ])
      .then(([dl, rList, proj]) => {
        if (!active) return
        setLetters(dl)
        setRules(rList)
        setInflow(proj)
      })
      .catch((e) => {
        if (active) toast(errorMessage(e))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [projectId, toast])

  const reload = () => refresh().catch((e) => toast(errorMessage(e)))

  /** Says why a request was refused. A 409 means the list on screen is out of date: read it again. */
  const showFailure = async (e: unknown) => {
    toast(errorMessage(e))
    if (e instanceof ApiError && e.status === 409) await reload()
  }

  const actOnLetter = async (id: string, action: 'review' | 'send', done: string) => {
    setBusyLetters((ids) => [...ids, id])
    try {
      await authedFetch(`/projects/${projectId}/demand-letters/${id}/${action}`, { method: 'POST' })
      toast(done)
      await reload()
    } catch (e) {
      await showFailure(e)
    } finally {
      setBusyLetters((ids) => ids.filter((x) => x !== id))
    }
  }

  const reviewLetter = (id: string) => actOnLetter(id, 'review', 'Demand letter marked reviewed.')

  const sendLetter = (id: string) =>
    actOnLetter(id, 'send', 'Demand letter dispatched & bank disbursal pack generated.')

  const addRule = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingRule(true)
    try {
      await authedFetch(`/projects/${projectId}/payment-reminders/rules`, {
        method: 'POST',
        body: {
          name: ruleName.trim(),
          stage: ruleStage,
          offset_days: Number(ruleOffset) || 0,
          channel: ruleChannel,
          template_body: ruleTemplate,
        },
      })
      toast('Payment reminder rule created.')
      setRuleName('')
      setCreatingRule(false)
      await reload()
    } catch (err) {
      await showFailure(err)
    } finally {
      setSavingRule(false)
    }
  }

  const suggestRules = async () => {
    setAddingSuggested(true)
    try {
      const added = await addSuggestedRules(projectId)
      toast(
        added.length > 0
          ? `${added.length} email reminder ${added.length === 1 ? 'rule' : 'rules'} added, paused. Turn on the ones you want to use.`
          : 'Nothing to add: every suggested stage already has a rule.',
      )
      await reload()
    } catch (e) {
      await showFailure(e)
    } finally {
      setAddingSuggested(false)
    }
  }

  const switchRule = async (rule: ReminderRule) => {
    setBusyRules((ids) => [...ids, rule.id])
    try {
      const changed = await setRuleActive(projectId, rule.id, !rule.is_active)
      setRules((all) => all.map((r) => (r.id === changed.id ? changed : r)))
      toast(`${changed.name} ${changed.is_active ? 'turned on' : 'paused'}.`)
    } catch (e) {
      await showFailure(e)
    } finally {
      setBusyRules((ids) => ids.filter((x) => x !== rule.id))
    }
  }

  const runReminders = async () => {
    setRunningReminders(true)
    try {
      const res = await authedFetch<{ evaluated_invoices: number; reminders_sent: number }>(
        `/projects/${projectId}/payment-reminders/run`,
        { method: 'POST' },
      )
      toast(`Evaluated ${res.evaluated_invoices} invoices, sent ${res.reminders_sent} reminders.`)
    } catch (e) {
      await showFailure(e)
    } finally {
      setRunningReminders(false)
    }
  }

  const letterCols: Column<DemandLetter>[] = [
    { id: 'num', header: 'Letter #', width: 110, render: (r) => r.letter_number },
    { id: 'ms', header: 'Milestone', width: 220, render: (r) => r.milestone_name },
    { id: 'amt', header: 'Amount Due', width: 130, render: (r) => inr(Number(r.amount_due)) },
    { id: 'due', header: 'Due Date', width: 120, render: (r) => fmtDay(r.due_date) },
    {
      id: 'status',
      header: 'Status',
      width: 110,
      render: (r) => (
        <Badge
          tone={r.status === 'sent' ? 'success' : r.status === 'reviewed' ? 'info' : 'warning'}
        >
          {r.status}
        </Badge>
      ),
    },
    {
      id: 'actions',
      header: 'Action',
      width: 180,
      render: (r) =>
        canRecord ? (
          <div className="flex gap-1.5">
            {r.status === 'draft' &&
              (me && r.created_by === me.id ? (
                <span className="text-caption text-foreground-muted">Someone else must review</span>
              ) : (
                <Button
                  size="sm"
                  disabled={busyLetters.includes(r.id)}
                  onClick={() => void reviewLetter(r.id)}
                >
                  Review
                </Button>
              ))}
            {r.status === 'reviewed' && (
              <Button
                size="sm"
                variant="primary"
                disabled={busyLetters.includes(r.id)}
                onClick={() => void sendLetter(r.id)}
              >
                <Send size={12} className="mr-1" /> Send
              </Button>
            )}
          </div>
        ) : (
          '—'
        ),
    },
  ]

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow="Finance & Collections Automation"
        title="Demand Letters, Payment Reminders & Inflow Projections"
        subtitle="Review milestone-triggered demand letters, automate multi-stage collection reminders, and forecast 6-month inflows."
      />

      {inflow && (
        <div className="grid gap-3 sm:grid-cols-3">
          <StatTile
            label="Open Invoice Receivables"
            value={inr(Number(inflow.total_open_receivables))}
          />
          <StatTile
            label="Pending Demand Letters"
            value={inr(Number(inflow.total_pending_demands))}
          />
          <StatTile
            label="Upcoming Milestone Pipeline"
            value={inr(Number(inflow.total_upcoming_milestones))}
          />
        </div>
      )}

      <Card padded={false}>
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div className="flex items-center gap-2 text-subheading text-foreground-ink">
            <FileSpreadsheet size={18} />
            <span>Milestone Demand Letters &amp; Bank Disbursal Packs</span>
          </div>
        </div>
        {loading ? (
          <div className="p-4 text-body text-foreground-muted">Loading demand letters…</div>
        ) : letters.length === 0 ? (
          <EmptyState
            title="No demand letters generated yet"
            description="Approved construction milestones will appear here for Finance review and dispatch."
          />
        ) : (
          <DataTable rows={letters} columns={letterCols} rowKey={(r) => r.id} />
        )}
      </Card>

      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-subheading text-foreground-ink">
            <BellRing size={18} />
            <span>Multi-Stage Payment Reminder Rules</span>
          </div>
          {canRecord && (
            <div className="flex flex-wrap gap-2">
              {!loading && canSuggestRules(rules) && (
                <Button disabled={addingSuggested} onClick={() => void suggestRules()}>
                  {addingSuggested ? 'Adding…' : 'Add suggested rules'}
                </Button>
              )}
              <Button disabled={runningReminders} onClick={() => void runReminders()}>
                <Play size={14} className="mr-1.5" /> Run reminder check
              </Button>
              <Button variant="primary" onClick={() => setCreatingRule(true)}>
                <Plus size={14} className="mr-1.5" /> Add rule
              </Button>
            </div>
          )}
        </div>
        {rules.length === 0 ? (
          <p className="text-body text-foreground-muted">
            No reminder rules configured yet. The suggested rules cover the due date and 7, 15 and
            30 days overdue. They are set to email and start paused, so the reminder check skips
            them until you turn them on.
          </p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {rules.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between rounded-control border border-line px-3 py-2"
              >
                <div>
                  <div className="font-semibold text-foreground-ink">{r.name}</div>
                  <div className="text-caption text-foreground-muted">
                    Stage: {r.stage} · Offset: {r.offset_days}d · Channel: {r.channel}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge tone={r.is_active ? 'success' : 'neutral'}>
                    {r.is_active ? 'Active' : 'Paused'}
                  </Badge>
                  {canRecord && (
                    <Button
                      size="sm"
                      aria-label={`${r.is_active ? 'Pause' : 'Turn on'} ${r.name}`}
                      disabled={busyRules.includes(r.id)}
                      onClick={() => void switchRule(r)}
                    >
                      {r.is_active ? 'Pause' : 'Turn on'}
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {inflow && (
        <Card>
          <div className="mb-3 text-subheading text-foreground-ink">
            6-Month Dynamic Inflow Forecast
          </div>
          <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {inflow.buckets.map((b) => (
              <div key={b.month} className="rounded-control border border-line p-3">
                <div className="text-caption font-semibold text-foreground-muted">{b.month}</div>
                <div className="mt-1 text-subheading font-bold text-foreground-ink">
                  {inr(Number(b.total_projected))}
                </div>
                <div className="mt-1 text-[11px] text-foreground-muted">
                  Inv: {inr(Number(b.invoice_receivable))}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Modal open={creatingRule} onClose={() => setCreatingRule(false)} title="New Reminder Rule">
        <form className="flex flex-col gap-3" onSubmit={(e) => void addRule(e)}>
          <FormField label="Rule Name">
            <Input
              placeholder="e.g. T-3 Days WhatsApp Reminder"
              value={ruleName}
              onChange={(e) => setRuleName(e.target.value)}
              required
            />
          </FormField>
          <div className="grid grid-cols-3 gap-2">
            <FormField label="Stage">
              <select
                className="h-[38px] w-full rounded-control border border-line-input bg-surface px-3 text-input outline-none focus:border-brand"
                value={ruleStage}
                onChange={(e) => setRuleStage(e.target.value)}
              >
                <option value="t_minus_3">T-3 Days</option>
                <option value="due_today">Due Today</option>
                <option value="overdue_7">Overdue +7d</option>
                <option value="overdue_15">Overdue +15d</option>
                <option value="overdue_30">Overdue +30d</option>
              </select>
            </FormField>
            <FormField label="Offset Days">
              <Input
                type="number"
                value={ruleOffset}
                onChange={(e) => setRuleOffset(e.target.value)}
              />
            </FormField>
            <FormField label="Channel">
              <select
                className="h-[38px] w-full rounded-control border border-line-input bg-surface px-3 text-input outline-none focus:border-brand"
                value={ruleChannel}
                onChange={(e) => setRuleChannel(e.target.value)}
              >
                <option value="whatsapp">WhatsApp</option>
                <option value="email">Email</option>
                <option value="sms">SMS</option>
              </select>
            </FormField>
          </div>
          <FormField label="Template">
            <Textarea
              rows={3}
              value={ruleTemplate}
              onChange={(e) => setRuleTemplate(e.target.value)}
              required
            />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" onClick={() => setCreatingRule(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={savingRule}>
              Save rule
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
