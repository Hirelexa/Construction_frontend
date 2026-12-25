import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Plus, Trash2 } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  FormField,
  Input,
  Select,
  StatTile,
  Textarea,
  useToast,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { IntentKeys, fpna, isStaleVersion, sumMoney, type rc4 } from '@shared/api/planning'
import { QueryBoundary, displayMoney, monthLabel, useUnsavedWarning } from '@shared/planning'
import { useRc2Query } from '../fpnaQuery'
import { useFpna } from '../fpnaState'
import { useNow } from '../useNow'
import { LookupField } from '../LookupField'
import { BasisPicker } from '../BasisPicker'
import {
  BASIS_METHODS,
  HAND_METHODS,
  blankLine,
  derive,
  fromPlan,
  isWeighted,
  weightsFromAmounts,
  lineProblems,
  toInput,
  type EditLine,
  type Method,
} from '../gridModel'
import { label } from '../format'
import { route } from '../screens'
import { Money, Panel } from '../ui'
import { movementError } from '../moveModel'
import { DeptLimitNote, useDeptView } from './planParts'

const POLICIES: rc4.Rc4PlanInput['policy'][] = ['approval', 'lapse', 'reserve', 'carry_next']
const POLICY_TEXT: Record<string, string> = {
  approval: 'Unused amount waits for an approved decision',
  lapse: 'Unused amount lapses at month end',
  reserve: 'Unused amount returns to the reserve',
  carry_next: 'Unused amount carries to the next month (needs approval)',
}

/**
 * S05 Twelve-month grid. Choose how each line is distributed, see exactly the twelve amounts the
 * server will store, preview (the server normalizes and returns a digest), then save that preview.
 * A failed preview or save never clears what was typed. An existing budget is never edited: it is
 * revised into a new draft with a reason.
 */
export default function Grid() {
  const { projectId, fiscalStart, months, can } = useFpna()
  const { limited } = useDeptView()
  const [search] = useSearchParams()
  const planId = search.get('plan') ?? ''
  const existing = useRc2Query(
    `fpna-budget:${projectId}:${planId}`,
    () => fpna.budgets.get(projectId, planId),
    Boolean(planId),
  )
  if (!planId)
    return (
      <Editor
        key="new"
        initial={null}
        fiscalStart={fiscalStart}
        months={months}
        can={can('fpna_budget:edit')}
        projectId={projectId}
      />
    )
  return (
    <QueryBoundary query={existing} what="Budget" operations={['rc4GetBudget']}>
      {(p) => (
        <Editor
          key={p.id}
          initial={p}
          fiscalStart={p.data.fiscal_start}
          months={months}
          // A department-limited person sees only their lines of a budget that spans departments and gets no actions on it;
          // the server would refuse a revision (404), so the grid is read-only for them.
          can={can('fpna_budget:edit') && !(limited && p.actions.length === 0)}
          readOnlyScope={limited && p.actions.length === 0}
          projectId={projectId}
        />
      )}
    </QueryBoundary>
  )
}

type Head = { name: string; owner_id: string; policy: rc4.Rc4PlanInput['policy'] }

function Editor({
  initial,
  fiscalStart,
  months,
  can,
  readOnlyScope = false,
  projectId,
}: {
  initial: rc4.Rc4Plan | null
  fiscalStart: string
  months: string[]
  can: boolean
  readOnlyScope?: boolean
  projectId: string
}) {
  const { limited } = useDeptView()
  const toast = useToast()
  const navigate = useNavigate()
  const keys = useRef(new IntentKeys())
  const [head, setHead] = useState<Head>({
    name: initial ? `${initial.data.name}` : '',
    owner_id: initial?.data.owner_id ?? '',
    policy: initial?.data.policy ?? 'approval',
  })
  const [lines, setLines] = useState<EditLine[]>(initial ? fromPlan(initial.data) : [blankLine()])
  const [reason, setReason] = useState('')
  const [preview, setPreview] = useState<{ result: rc4.Rc4Preview; sent: string } | null>(null)
  const [busy, setBusy] = useState<'' | 'preview' | 'save'>('')
  const now = useNow(15_000)
  const [error, setError] = useState<string | null>(null)
  const dirty =
    JSON.stringify([head, lines]) !==
    JSON.stringify([
      {
        name: initial?.data.name ?? '',
        owner_id: initial?.data.owner_id ?? '',
        policy: initial?.data.policy ?? 'approval',
      },
      initial ? fromPlan(initial.data) : [blankLine()],
    ])
  useUnsavedWarning(dirty && !busy)
  const problems = useMemo(() => lineProblems(lines), [lines])
  const headProblems = [
    head.name.trim().length < 2 && 'Name the budget.',
    !head.owner_id && 'Choose the owner.',
    initial && reason.trim().length < 3 && 'A revision needs a reason (at least 3 characters).',
  ].filter(Boolean) as string[]
  const valid = problems.size === 0 && headProblems.length === 0 && lines.length > 0
  const input = useMemo(
    () => (valid ? toInput({ ...head, fiscal_start: fiscalStart }, lines, months) : null),
    [valid, head, lines, fiscalStart, months],
  )
  const sent = JSON.stringify(input)
  const current = preview !== null && preview.sent === sent
  const expired = preview ? new Date(preview.result.expires_at).getTime() < now : false
  const set = (i: number, patch: Partial<EditLine>) =>
    setLines((ls) => ls.map((l, n) => (n === i ? { ...l, ...patch } : l)))

  const runPreview = async () => {
    if (!input) return
    setBusy('preview')
    setError(null)
    try {
      const result = await fpna.budgets.preview(
        projectId,
        keys.current.keyFor('preview', input),
        input,
      )
      setPreview({ result, sent })
    } catch (e) {
      setPreview(null)
      setError(errorMessage(e))
    } finally {
      setBusy('')
    }
  }
  const save = async () => {
    if (!preview || !current || expired) return
    setBusy('save')
    setError(null)
    try {
      const body = { data: preview.result.normalized, digest: preview.result.digest }
      const plan = initial
        ? await fpna.budgets.revise(
            projectId,
            keys.current.keyFor('revise', { ...body, r: reason }),
            initial.id,
            { expected_version: initial.version, reason: reason.trim(), ...body },
          )
        : await fpna.budgets.create(projectId, keys.current.keyFor('create', body), body)
      keys.current.clear()
      toast(initial ? 'Revision saved as a new draft' : 'Budget saved as a draft')
      navigate(`${route('budgets')}?plan=${plan.id}`)
    } catch (e) {
      setError(
        isStaleVersion(e)
          ? 'This budget changed since you opened it. Reload it before revising.'
          : initial
            ? movementError(e, limited)
            : errorMessage(e),
      )
    } finally {
      setBusy('')
    }
  }

  const totals = lines.map((l) => derive(l))
  const total = totals.every((t) => t.annual)
    ? sumMoney(totals.map((t) => t.annual as string))
    : null
  const colTotal = (i: number) =>
    totals.every((t) => t.months) ? sumMoney(totals.map((t) => (t.months as string[])[i])) : null

  return (
    <div className="flex flex-col gap-4">
      <DeptLimitNote />
      {readOnlyScope && (
        <p role="note" className="rounded-control bg-neutral-soft px-3 py-2 text-caption">
          Read only: this budget also holds other departments' lines, so it cannot be revised from your view. The months and
          totals below cover your departments' lines only.
        </p>
      )}
      {initial && !readOnlyScope && (
        <p role="status" className="rounded-control bg-info-soft px-3 py-2 text-caption">
          You are revising “{initial.data.name}” (version {initial.version}, {initial.status}).
          Saving creates a new draft; the existing version is never changed.
        </p>
      )}
      <Panel title="Budget">
        <div className="grid gap-3 sm:grid-cols-3">
          <FormField label="Name" required>
            <Input
              value={head.name}
              disabled={!can}
              onChange={(e) => setHead({ ...head, name: e.target.value })}
            />
          </FormField>
          <LookupField
            kind="user"
            label="Owner"
            required
            value={head.owner_id}
            disabled={!can}
            onChange={(id) => setHead({ ...head, owner_id: id })}
          />
          <FormField label="Month-end policy">
            <Select
              options={POLICIES.map((p) => POLICY_TEXT[p])}
              value={POLICY_TEXT[head.policy]}
              disabled={!can}
              onChange={(e) =>
                setHead({
                  ...head,
                  policy: POLICIES.find((p) => POLICY_TEXT[p] === e.target.value) ?? 'approval',
                })
              }
            />
          </FormField>
        </div>
        <p className="mt-2 text-caption text-foreground-muted">
          Fiscal year from {monthLabel(fiscalStart)}: twelve months, {monthLabel(months[11])} last.
        </p>
      </Panel>

      {lines.map((l, i) => {
        const d = derive(l)
        const p = problems.get(i) ?? []
        return (
          <Card key={l.key + i}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-label font-medium">Line {i + 1}</h3>
              {can && lines.length > 1 && (
                <Button
                  size="sm"
                  aria-label={`Remove line ${i + 1}`}
                  onClick={() => setLines((ls) => ls.filter((_, n) => n !== i))}
                >
                  <Trash2 size={14} aria-hidden="true" />
                </Button>
              )}
            </div>
            <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <LookupField
                kind="department"
                label="Department"
                required
                disabled={!can}
                value={l.department_id}
                onChange={(id) => set(i, { department_id: id })}
              />
              <LookupField
                kind="cost_center"
                label="Cost centre"
                required
                disabled={!can}
                value={l.cost_center_id}
                onChange={(id) => set(i, { cost_center_id: id })}
              />
              <LookupField
                kind="category"
                label="Category"
                required
                disabled={!can}
                value={l.category_id}
                onChange={(id) => set(i, { category_id: id })}
              />
              <LookupField
                kind="campaign"
                label="Campaign (optional)"
                disabled={!can}
                value={l.campaign_id}
                onChange={(id) => set(i, { campaign_id: id })}
              />
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <FormField label="Distribution">
                <Select
                  options={[...HAND_METHODS, ...BASIS_METHODS].map(label)}
                  value={label(l.method)}
                  disabled={!can || Boolean(l.fixed)}
                  onChange={(e) =>
                    set(i, { method: e.target.value.replaceAll(' ', '_') as Method })
                  }
                />
              </FormField>
              {l.method !== 'manual' && !l.fixed && (
                <FormField label="Annual amount (₹)" required>
                  <Input
                    inputMode="decimal"
                    value={l.annual}
                    disabled={!can}
                    onChange={(e) => set(i, { annual: e.target.value.trim() })}
                  />
                </FormField>
              )}
              {l.method === 'manual' && can && (
                <div className="flex items-end">
                  <Button
                    size="sm"
                    onClick={() => set(i, { amounts: Array(12).fill(l.amounts[0]) })}
                  >
                    Copy {monthLabel(months[0])} to all months
                  </Button>
                </div>
              )}
              <div className="flex items-end text-body">
                Annual: <Money value={d.annual} strong />
              </div>
            </div>
            {BASIS_METHODS.includes(l.method) && !l.fixed && (
              <div className="mt-3 flex flex-col gap-2">
                <BasisPicker
                  method={l.method}
                  value={l.basis}
                  disabled={!can}
                  fiscalStart={fiscalStart}
                  onChange={(basis, weights) => set(i, weights ? { basis, weights } : { basis })}
                />
                {l.method === 'history' && l.basis?.entity_type === 'budget' && can && (
                  <HistoryWeights line={l} onWeights={(weights) => set(i, { weights })} />
                )}
                {l.method !== 'milestone' && !l.weights.every(Boolean) && (
                  <p className="text-caption text-foreground-muted">
                    Enter the twelve month weights below (fractions that total 1, for example 0.25)
                    from the record you chose.
                  </p>
                )}
              </div>
            )}
            <div
              className="mt-3 grid grid-cols-3 gap-2 md:grid-cols-6 xl:grid-cols-12"
              role="group"
              aria-label={`Months of line ${i + 1}`}
            >
              {months.map((m, c) => (
                <label key={m} className="flex flex-col gap-1 text-caption text-foreground-muted">
                  {monthLabel(m)}
                  {l.method === 'manual' || (isWeighted(l.method) && !l.fixed) ? (
                    <Input
                      data-cell={`${i}-${c}`}
                      inputMode="decimal"
                      aria-label={`${l.method === 'manual' ? 'Amount' : 'Weight'} for ${monthLabel(m)}, line ${i + 1}`}
                      value={l.method === 'manual' ? l.amounts[c] : l.weights[c]}
                      disabled={!can}
                      onChange={(e) =>
                        set(
                          i,
                          l.method === 'manual'
                            ? {
                                amounts: l.amounts.map((x, n) =>
                                  n === c ? e.target.value.trim() : x,
                                ),
                              }
                            : {
                                weights: l.weights.map((x, n) =>
                                  n === c ? e.target.value.trim() : x,
                                ),
                              },
                        )
                      }
                      onKeyDown={(e) => {
                        const to =
                          e.key === 'ArrowRight'
                            ? [i, c + 1]
                            : e.key === 'ArrowLeft'
                              ? [i, c - 1]
                              : e.key === 'ArrowDown'
                                ? [i + 1, c]
                                : e.key === 'ArrowUp'
                                  ? [i - 1, c]
                                  : null
                        if (!to) return
                        const next = document.querySelector<HTMLInputElement>(
                          `[data-cell="${to[0]}-${to[1]}"]`,
                        )
                        if (next) {
                          e.preventDefault()
                          next.focus()
                        }
                      }}
                    />
                  ) : (
                    <span className="text-body text-foreground-ink tabular-nums">
                      {d.months ? displayMoney(d.months[c]) : '—'}
                    </span>
                  )}
                  {isWeighted(l.method) && !l.fixed && (
                    <span className="text-foreground-ink tabular-nums">
                      {d.months ? displayMoney(d.months[c]) : '—'}
                    </span>
                  )}
                </label>
              ))}
            </div>
            {p.length > 0 && (
              <ul className="mt-2 list-disc pl-5 text-caption text-danger" role="alert">
                {p.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            )}
          </Card>
        )
      })}
      {can && (
        <div>
          <Button size="sm" onClick={() => setLines((ls) => [...ls, blankLine()])}>
            <Plus size={14} aria-hidden="true" /> Add a line
          </Button>
        </div>
      )}

      <Panel title="Grid as it will be stored">
        <div
          className="thin-scroll overflow-x-auto rounded-control border border-line"
          role="region"
          aria-label="Twelve-month budget grid"
          tabIndex={0}
        >
          <table className="w-full min-w-[960px] text-body tabular-nums">
            <caption className="sr-only">Budget by line and month</caption>
            <thead className="text-caption text-foreground-muted">
              <tr>
                <th scope="col" className="sticky left-0 z-10 bg-surface px-3 py-2 text-left">
                  Line
                </th>
                {months.map((m) => (
                  <th key={m} scope="col" className="px-2 py-2 text-right">
                    {monthLabel(m)}
                  </th>
                ))}
                <th scope="col" className="px-3 py-2 text-right">
                  Year
                </th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l, i) => (
                <tr key={l.key + i} className="border-t border-line">
                  <th
                    scope="row"
                    className="sticky left-0 z-10 bg-surface px-3 py-2 text-left font-medium"
                  >
                    Line {i + 1}
                    {l.method !== 'equal' ? ` · ${label(l.method)}` : ''}
                  </th>
                  {months.map((m, c) => (
                    <td key={m} className="px-2 py-2 text-right">
                      <Money value={totals[i].months?.[c] ?? null} />
                    </td>
                  ))}
                  <td className="px-3 py-2 text-right">
                    <Money value={totals[i].annual} strong />
                  </td>
                </tr>
              ))}
              <tr className="border-t-2 border-line font-semibold">
                <th scope="row" className="sticky left-0 z-10 bg-surface px-3 py-2 text-left">
                  Total
                </th>
                {months.map((m, c) => (
                  <td key={m} className="px-2 py-2 text-right">
                    <Money value={colTotal(c)} />
                  </td>
                ))}
                <td className="px-3 py-2 text-right">
                  <Money value={total} strong />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </Panel>

      {initial && (
        <Panel title="Reason for the revision">
          <FormField label="Reason (3–1000 characters)" required>
            <Textarea maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
          </FormField>
        </Panel>
      )}

      {preview && (
        <Panel
          title="Server preview"
          actions={
            <Badge tone={current && !expired ? 'success' : 'warning'}>
              {current
                ? expired
                  ? 'Expired'
                  : 'Matches what you typed'
                : 'Out of date: preview again'}
            </Badge>
          }
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <StatTile label="Annual total" value={displayMoney(preview.result.total)} />
            <StatTile label="Lines" value={String(preview.result.normalized.lines.length)} />
            <StatTile
              label="Digest"
              value={preview.result.digest.slice(0, 12)}
              note={`Valid until ${new Date(preview.result.expires_at).toLocaleString('en-IN')}`}
            />
          </div>
          {preview.result.warnings.length > 0 && (
            <ul className="mt-2 list-disc pl-5 text-caption text-warning">
              {preview.result.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      {error && (
        <p role="alert" className="text-body text-danger">
          {error}
        </p>
      )}
      {headProblems.length > 0 && (
        <p className="text-caption text-foreground-muted">{headProblems[0]}</p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button disabled={!can || !valid || busy !== ''} onClick={runPreview}>
          {busy === 'preview' ? 'Previewing…' : 'Preview on the server'}
        </Button>
        <Button
          variant="primary"
          disabled={!can || !preview || !current || expired || busy !== ''}
          onClick={save}
        >
          {busy === 'save' ? 'Saving…' : initial ? 'Save revision as draft' : 'Save as draft'}
        </Button>
        <Link className="text-brand hover:underline" to={route('budgets')}>
          Back to budgets
        </Link>
      </div>
    </div>
  )
}

/**
 * Fills the twelve weights from what a chosen earlier budget actually consumed for the same
 * department, cost centre and category: real recorded use, not an estimate.
 */
function HistoryWeights({
  line,
  onWeights,
}: {
  line: EditLine
  onWeights: (weights: string[]) => void
}) {
  const { projectId } = useFpna()
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const run = async () => {
    if (!line.basis) return
    setBusy(true)
    setNote(null)
    try {
      const plan = await fpna.budgets.get(projectId, line.basis.entity_id)
      const start = plan.data.fiscal_start
      const y = Number(start.slice(0, 4))
      const m0 = Number(start.slice(5, 7))
      const end = new Date(Date.UTC(y, m0 - 1 + 12, 0)).toISOString().slice(0, 10)
      const use: rc4.Rc4Use[] = []
      let cursor: string | undefined
      do {
        const page = await fpna.utilization(projectId, {
          start,
          end,
          scope: 'project',
          plan_id: plan.id,
          department_id: line.department_id,
          cost_center_id: line.cost_center_id,
          category_id: line.category_id,
          limit: 100,
          cursor,
        })
        use.push(...page.items)
        cursor = page.next_cursor ?? undefined
      } while (cursor)
      const byMonth = Array.from({ length: 12 }, (_, n) => {
        const ym = `${y + Math.floor((m0 - 1 + n) / 12)}-${String(((m0 - 1 + n) % 12) + 1).padStart(2, '0')}`
        return sumMoney(use.filter((r) => r.month.startsWith(ym)).map((r) => r.consumed))
      })
      const w = weightsFromAmounts(byMonth)
      if (!w)
        setNote(
          'That budget recorded no spending for this department, cost centre and category, so there is no pattern to copy.',
        )
      else {
        onWeights(w)
        setNote(
          'Weights filled from the recorded spending of the chosen budget. Check them before previewing.',
        )
      }
    } catch (e) {
      setNote(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        size="sm"
        disabled={busy || !line.department_id || !line.cost_center_id || !line.category_id}
        onClick={run}
      >
        {busy ? 'Reading…' : 'Use that budget’s recorded spending pattern'}
      </Button>
      {note && (
        <span role="status" className="text-caption text-foreground-muted">
          {note}
        </span>
      )}
    </div>
  )
}
