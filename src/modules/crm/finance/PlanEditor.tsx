import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Button, FormField, Input, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { savePlan, type Plan } from './api'
import {
  emptyRow,
  fromPlan,
  newPlan,
  planBody,
  planProblems,
  totalPercent,
  TRIGGERS,
  type PlanDraft,
  type Row,
  type Trigger,
} from './planForm'

const SELECT = 'h-[38px] w-full rounded-control border border-line-input bg-surface px-3 text-input'

type Props = {
  projectId: string
  /** The project's towers: a plan can be the one a tower follows. */
  towers: { id: string; name: string }[]
  /** The plan being changed; without it the editor makes a new plan. */
  plan?: Plan
  onSaved: () => void
  onCancel: () => void
}

/**
 * Make or change a payment plan: its instalments, each a share of the price before GST and when it
 * falls due. For the booking flow: booking amount on booking, the AOS instalment due 15 days after
 * booking, then the construction stages (Schedule D of the Agreement of Sale).
 */
export default function PlanEditor({ projectId, towers, plan, onSaved, onCancel }: Props) {
  const toast = useToast()
  const [draft, setDraft] = useState<PlanDraft>(() => (plan ? fromPlan(plan) : newPlan()))
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const problems = planProblems(draft)
  const total = totalPercent(draft.rows)

  const setRow = (i: number, change: Partial<Row>) =>
    setDraft({ ...draft, rows: draft.rows.map((r, j) => (j === i ? { ...r, ...change } : r)) })
  const move = (i: number, by: -1 | 1) => {
    const rows = [...draft.rows]
    const [row] = rows.splice(i, 1)
    rows.splice(i + by, 0, row)
    setDraft({ ...draft, rows })
  }

  const save = async () => {
    setTried(true)
    if (problems.length > 0) return
    setBusy(true)
    setError(null)
    try {
      await savePlan(projectId, plan?.id ?? null, planBody(draft), draft.isActive)
      toast(plan ? `${draft.name.trim()} saved` : `${draft.name.trim()} created`)
      onSaved()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section
      aria-label={plan ? `Edit ${plan.name}` : 'New payment plan'}
      className="flex flex-col gap-3 rounded-card border border-line p-3"
    >
      <FormField label="Plan name">
        <Input
          value={draft.name}
          maxLength={100}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
        />
      </FormField>
      <FormField label="Tower that follows this plan">
        <select
          aria-label="Tower that follows this plan"
          className={SELECT}
          value={draft.towerId}
          onChange={(e) => setDraft({ ...draft, towerId: e.target.value })}
        >
          <option value="">Whole project (no one tower)</option>
          {towers.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </FormField>
      <div className="flex flex-wrap gap-4 text-body text-foreground-ink">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            className="h-4 w-4 accent-brand"
            checked={draft.isDefault}
            onChange={(e) => setDraft({ ...draft, isDefault: e.target.checked })}
          />
          Default plan for new bookings
        </label>
        {plan && (
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className="h-4 w-4 accent-brand"
              checked={draft.isActive}
              onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })}
            />
            In use
          </label>
        )}
      </div>

      <ol className="flex flex-col gap-2" aria-label="Instalments">
        {draft.rows.map((r, i) => (
          <li key={i} className="flex flex-col gap-2 rounded-control border border-line p-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-caption text-foreground-muted">Instalment {i + 1}</span>
              <span className="flex gap-1">
                <Button
                  variant="ghost"
                  className="h-[28px] px-2"
                  disabled={i === 0}
                  aria-label={`Move instalment ${i + 1} up`}
                  onClick={() => move(i, -1)}
                >
                  ↑
                </Button>
                <Button
                  variant="ghost"
                  className="h-[28px] px-2"
                  disabled={i === draft.rows.length - 1}
                  aria-label={`Move instalment ${i + 1} down`}
                  onClick={() => move(i, 1)}
                >
                  ↓
                </Button>
                <Button
                  variant="ghost"
                  className="h-[28px] px-2"
                  disabled={draft.rows.length === 1}
                  aria-label={`Remove instalment ${i + 1}`}
                  onClick={() => setDraft({ ...draft, rows: draft.rows.filter((_, j) => j !== i) })}
                >
                  <Trash2 size={13} />
                </Button>
              </span>
            </div>
            <Input
              aria-label={`Instalment ${i + 1} name`}
              placeholder="For example: On completion of footings"
              maxLength={80}
              value={r.name}
              onChange={(e) => setRow(i, { name: e.target.value })}
            />
            <div className="grid grid-cols-[90px_1fr_110px] gap-2">
              <Input
                aria-label={`Instalment ${i + 1} percent`}
                inputMode="decimal"
                placeholder="%"
                value={r.percent}
                onChange={(e) => setRow(i, { percent: e.target.value.trim() })}
              />
              <select
                aria-label={`Instalment ${i + 1} falls due`}
                className={SELECT}
                value={r.trigger}
                onChange={(e) => setRow(i, { trigger: e.target.value as Trigger })}
              >
                {TRIGGERS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
              <Input
                aria-label={`Instalment ${i + 1} days to pay`}
                inputMode="numeric"
                title="Days to pay after it falls due"
                value={r.dueInDays}
                onChange={(e) => setRow(i, { dueInDays: e.target.value.replace(/\D/g, '') })}
              />
            </div>
            {r.trigger === 'on_stage' && (
              <label className="flex items-center gap-2 text-caption text-foreground-muted">
                Estimated end date
                <Input
                  type="date"
                  aria-label={`Instalment ${i + 1} estimated end date`}
                  className="max-w-[180px]"
                  value={r.expectedOn}
                  onChange={(e) => setRow(i, { expectedOn: e.target.value })}
                />
              </label>
            )}
          </li>
        ))}
      </ol>
      <div className="flex items-center justify-between gap-2">
        <Button
          className="h-[30px] px-3"
          disabled={draft.rows.length >= 30}
          onClick={() => setDraft({ ...draft, rows: [...draft.rows, emptyRow()] })}
        >
          <Plus size={13} className="mr-1" /> Add instalment
        </Button>
        <span
          className={total === 100 ? 'text-caption text-success' : 'text-caption text-danger'}
          aria-live="polite"
        >
          Total {total}% of the price before GST
        </span>
      </div>
      <p className="text-caption text-foreground-muted">
        The last box is the days to pay once an instalment falls due (for the AOS instalment, 15).
        GST is added on each demand at the booking&apos;s rate.
      </p>
      {tried && problems.length > 0 && (
        <ul
          role="alert"
          className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
        >
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="text-caption text-danger">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="primary" disabled={busy} onClick={() => void save()}>
          {busy ? 'Saving…' : 'Save plan'}
        </Button>
      </div>
    </section>
  )
}
