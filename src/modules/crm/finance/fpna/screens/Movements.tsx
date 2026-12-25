import { useMemo, useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  DataTable,
  FormField,
  Input,
  Textarea,
  useToast,
} from '@shared/components'
import { IntentKeys, fpna, isStaleVersion, type rc4 } from '@shared/api/planning'
import {
  NamedSelect,
  QueryBoundary,
  displayMoney,
  monthLabel,
  useUnsavedWarning,
} from '@shared/planning'
import { useRc2Query } from '../fpnaQuery'
import { useFpna } from '../fpnaState'
import UnusedActions from '../UnusedActions'
import CarryBalances from '../CarryBalances'
import BudgetPool from '../BudgetPool'
import { useLabels } from '../lookupApi'
import { usePagedList } from '../usePagedList'
import {
  CARRY_KINDS,
  KIND_TEXT,
  TRANSFER_KINDS,
  buildMove,
  kindOf,
  movementError,
  net,
  type Cell,
  type Choice,
  type Dest,
  type Kind,
} from '../moveModel'
import { SPANS_OTHERS, querySpansOthers } from '../unusedModel'
import { DeptLimitNote, SpansOthersNote, useDeptView } from './planParts'
import { label } from '../format'
import { DecisionBar, LoadMore, Money, Panel, StatusBadge } from '../ui'

/**
 * S07 carry-forward and redistribution, S08 transfers and supplements. A movement is previewed (the
 * server returns before and after for every line it touches), then saved as a draft, then decided
 * through the ordinary approval. Nothing here is applied until final approval, and an approved
 * movement applies once.
 */
export default function Movements({ mode }: { mode: 'carry' | 'transfer' }) {
  const { projectId, fiscalStart, months, range, scope, can } = useFpna()
  const { limited } = useDeptView()
  const labels = useLabels()
  const kinds = mode === 'carry' ? CARRY_KINDS : TRANSFER_KINDS
  const plans = usePagedList(`fpna-mv-plans:${projectId}:${fiscalStart}`, (cursor) =>
    fpna.budgets.list(projectId, {
      fiscal_start: fiscalStart,
      status: 'active',
      limit: 50,
      cursor,
    }),
  )
  const [planId, setPlanId] = useState('')
  const found = plans.items.find((p) => p.id === planId)
  // The chosen budget is kept while the list is read again after a save, so the panels keep their own state (no remount).
  const [lastPlan, setLastPlan] = useState<rc4.Rc4Plan | undefined>(undefined)
  if (found && found !== lastPlan) setLastPlan(found)
  const plan = found ?? (lastPlan?.id === planId ? lastPlan : undefined)
  const use = useRc2Query(
    `fpna-mv-use:${projectId}:${scope}:${planId}`,
    () =>
      fpna.utilization(projectId, {
        start: range.start,
        end: range.end,
        scope,
        plan_id: planId,
        limit: 100,
      }),
    Boolean(planId),
  )
  // The last good rows are kept while a read repeats after a save, so the panels below keep their own "saved" message and form state
  // instead of being removed and remounted for the moment the figures are fetched again.
  const [lastRows, setLastRows] = useState<readonly rc4.Rc4Use[]>([])
  if (use.status === 'ready' && use.data.items !== lastRows) setLastRows(use.data.items)
  const cells: (Cell & { text: string })[] = (use.data?.items ?? []).map((r) => ({
    plan_id: r.plan_id,
    line_key: r.line_key,
    month: r.month,
    transferable: r.transferable,
    text: `${labels(r.dimensions.department_id)} · ${labels(r.dimensions.category_id)} · ${monthLabel(r.month)} (transferable ${displayMoney(r.transferable)})`,
  }))
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <FormField label="Active budget">
          <NamedSelect
            options={plans.items.map((p) => ({
              id: p.id,
              label: `${p.data.name} · v${p.version}`,
            }))}
            placeholder={
              plans.items.length
                ? 'Choose the budget to move money in'
                : 'No active budget for this fiscal year'
            }
            value={planId}
            onChange={setPlanId}
          />
        </FormField>
        <DeptLimitNote className="mt-2" />
        <p className="mt-2 text-caption text-foreground-muted">
          Movements stay inside one project. Authority only changes through an approved supplement;
          a carry or transfer only moves it.
        </p>
      </Card>
      {plan && querySpansOthers(use, limited) && <SpansOthersNote what="Budget lines" />}
      {plan && !querySpansOthers(use, limited) && (
        <QueryBoundary
          query={use}
          what="Budget lines"
          operations={['rc4ListUtilization']}
          isEmpty={(d) => d.items.length === 0}
          emptyTitle="This budget has no lines in the fiscal year"
        >
          {() => (
            <Builder
              key={plan.id + mode}
              mode={mode}
              kinds={kinds}
              plan={plan}
              cells={cells}
              months={months}
              can={can('fpna_transfer:create')}
            />
          )}
        </QueryBoundary>
      )}
      {mode === 'carry' && plan && lastRows.length > 0 && can('fpna_budget:edit') && (
        <UnusedActions plan={plan} rows={lastRows} />
      )}
      {mode === 'carry' && plan && lastRows.length > 0 && can('fpna_budget:view') && (
        <BudgetPool plan={plan} rows={lastRows} />
      )}
      {mode === 'carry' && plan && <CarryBalances planId={plan.id} />}
      <History planId={planId} mode={mode} />
    </div>
  )
}

function Builder({
  mode,
  kinds,
  plan,
  cells,
  months,
  can,
}: {
  mode: 'carry' | 'transfer'
  kinds: Choice[]
  plan: rc4.Rc4Plan
  cells: (Cell & { text: string })[]
  months: string[]
  can: boolean
}) {
  const { projectId } = useFpna()
  const { limited } = useDeptView()
  const toast = useToast()
  const keys = useRef(new IntentKeys())
  const [kind, setKind] = useState<Choice>(kinds[0])
  const [src, setSrc] = useState('')
  const [amount, setAmount] = useState('')
  const [dests, setDests] = useState<{ cell: string; amount: string }[]>([{ cell: '', amount: '' }])
  const [reason, setReason] = useState('')
  const [preview, setPreview] = useState<{ result: rc4.Rc4MovePreview; sent: string } | null>(null)
  const [busy, setBusy] = useState<'' | 'preview' | 'save'>('')
  const [error, setError] = useState<string | null>(null)
  useUnsavedWarning(Boolean(amount || reason) && !busy)
  const find = (key: string) => cells.find((c) => `${c.line_key}|${c.month}` === key) ?? null
  const built = useMemo(
    () =>
      buildMove(
        kind,
        find(src),
        amount,
        dests.map<Dest>((d) => ({ cell: find(d.cell), amount: d.amount })),
        months,
        plan.version,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [kind, src, amount, dests, months, plan.version, cells],
  )
  const reasonOk = reason.trim().length >= 3
  const problems = [
    ...built.problems,
    !reasonOk && 'Give the reason (at least 3 characters).',
  ].filter(Boolean) as string[]
  const input: rc4.Rc4MoveInput | null =
    problems.length === 0
      ? {
          kind: kindOf(kind),
          reason: reason.trim(),
          legs: built.legs,
          reserve_delta: built.reserve_delta,
          authority_delta: built.authority_delta,
        }
      : null
  const sent = JSON.stringify(input)
  const current = preview !== null && preview.sent === sent
  const cellOptions = cells.map((c) => ({ id: `${c.line_key}|${c.month}`, label: c.text }))
  const needsDest =
    kind === 'transfer' || kind === 'defer' || kind === 'supplement' || kind === 'release'
  const needsSource = kind !== 'supplement' && kind !== 'release'

  const run = async () => {
    if (!input) return
    setBusy('preview')
    setError(null)
    try {
      setPreview({
        result: await fpna.adjustments.preview(
          projectId,
          keys.current.keyFor('preview', input),
          input,
        ),
        sent,
      })
    } catch (e) {
      setPreview(null)
      setError(movementError(e, limited))
    } finally {
      setBusy('')
    }
  }
  const save = async () => {
    if (!preview || !current) return
    setBusy('save')
    setError(null)
    try {
      const body = { data: preview.result.data, digest: preview.result.digest }
      await fpna.adjustments.create(projectId, keys.current.keyFor('create', body), body)
      keys.current.clear()
      toast('Saved as a draft. It changes nothing until it is approved.')
      setAmount('')
      setReason('')
      setPreview(null)
    } catch (e) {
      setError(
        isStaleVersion(e) || (e as { code?: string }).code === 'stale_preview'
          ? 'The budget changed since the preview. Preview again.'
          : movementError(e, limited),
      )
    } finally {
      setBusy('')
    }
  }
  return (
    <Panel title={mode === 'carry' ? 'Carry-forward and redistribution' : 'Transfer or supplement'}>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Kind of movement">
          <NamedSelect
            options={kinds.map((k) => ({ id: k, label: KIND_TEXT[k] }))}
            value={kind}
            onChange={(k) => {
              setKind(k as Choice)
              setPreview(null)
            }}
          />
        </FormField>
        {needsSource && (
          <FormField label="Take from">
            <NamedSelect
              options={cellOptions}
              placeholder="Choose the line and month"
              value={src}
              onChange={setSrc}
            />
          </FormField>
        )}
        <FormField label="Amount (₹)" required>
          <Input
            inputMode="decimal"
            value={amount}
            disabled={!can}
            onChange={(e) => setAmount(e.target.value.trim())}
          />
        </FormField>
      </div>
      {needsDest && (
        <div className="mt-3 flex flex-col gap-2">
          {(kind === 'transfer' ? dests : dests.slice(0, 1)).map((d, i) => (
            <div key={i} className="grid items-end gap-2 sm:grid-cols-[1fr_160px_auto]">
              <FormField
                label={
                  kind === 'defer'
                    ? 'Defer to'
                    : kind === 'supplement'
                      ? 'Add to'
                      : `Give to (${i + 1})`
                }
              >
                <NamedSelect
                  options={cellOptions}
                  placeholder="Choose the line and month"
                  value={d.cell}
                  onChange={(v) =>
                    setDests((x) => x.map((y, n) => (n === i ? { ...y, cell: v } : y)))
                  }
                />
              </FormField>
              {kind === 'transfer' && (
                <FormField label="Amount (₹)">
                  <Input
                    inputMode="decimal"
                    value={d.amount}
                    onChange={(e) =>
                      setDests((x) =>
                        x.map((y, n) => (n === i ? { ...y, amount: e.target.value.trim() } : y)),
                      )
                    }
                  />
                </FormField>
              )}
              {kind === 'transfer' && dests.length > 1 && (
                <Button
                  size="sm"
                  aria-label={`Remove destination ${i + 1}`}
                  onClick={() => setDests((x) => x.filter((_, n) => n !== i))}
                >
                  <Trash2 size={14} aria-hidden="true" />
                </Button>
              )}
            </div>
          ))}
          {kind === 'transfer' && (
            <div>
              <Button size="sm" onClick={() => setDests((x) => [...x, { cell: '', amount: '' }])}>
                <Plus size={14} aria-hidden="true" /> Add a destination
              </Button>
            </div>
          )}
        </div>
      )}
      <div className="mt-3">
        <FormField label="Reason" required>
          <Textarea maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
        </FormField>
      </div>
      {built.legs.length > 0 && (
        <div className="mt-3" aria-label="Legs">
          <DataTable
            embedded
            rowKey={(l) => `${l.line_key}${l.month}${l.delta}`}
            rows={built.legs}
            columns={[
              {
                id: 'l',
                header: 'Line',
                render: (l) =>
                  cells
                    .find((c) => c.line_key === l.line_key)
                    ?.text.split(' (')[0]
                    .replace(/ · [A-Z][a-z]{2} \d{4}$/, '') ?? l.line_key,
              },
              { id: 'm', header: 'Month', render: (l) => monthLabel(l.month) },
              { id: 'd', header: 'Change', render: (l) => <Money value={l.delta} /> },
            ]}
          />
          <p className="mt-1 text-caption text-foreground-muted">
            Net of all legs with reserve and authority: {displayMoney(net(built))}
          </p>
        </div>
      )}
      {preview && (
        <div className="mt-3 flex flex-col gap-2">
          <Badge tone={current ? 'success' : 'warning'}>
            {current ? 'Preview matches what you entered' : 'Out of date: preview again'}
          </Badge>
          <DataTable
            embedded
            rowKey={(r) => `${r.line_key}${r.month}`}
            rows={preview.result.after}
            columns={[
              { id: 'm', header: 'Month', render: (r) => monthLabel(r.month) },
              {
                id: 'b',
                header: 'Revised before',
                render: (r) => (
                  <Money
                    value={
                      preview.result.before.find(
                        (b) => b.line_key === r.line_key && b.month === r.month,
                      )?.revised ?? null
                    }
                  />
                ),
              },
              {
                id: 'a',
                header: 'Revised after',
                render: (r) => <Money value={r.revised} strong />,
              },
              { id: 'v', header: 'Available after', render: (r) => <Money value={r.available} /> },
            ]}
          />
          {preview.result.warnings.map((w) => (
            <p key={w} className="text-caption text-warning">
              {w}
            </p>
          ))}
        </div>
      )}
      {error === SPANS_OTHERS ? (
        <SpansOthersNote />
      ) : (
        error && (
          <p role="alert" className="mt-2 text-danger">
            {error}
          </p>
        )
      )}
      {problems[0] && <p className="mt-2 text-caption text-foreground-muted">{problems[0]}</p>}
      <div className="mt-3 flex flex-wrap gap-3">
        <Button disabled={!can || !input || busy !== ''} onClick={run}>
          {busy === 'preview' ? 'Previewing…' : 'Preview on the server'}
        </Button>
        <Button variant="primary" disabled={!can || !current || busy !== ''} onClick={save}>
          {busy === 'save' ? 'Saving…' : 'Save as draft'}
        </Button>
      </div>
    </Panel>
  )
}

function History({ planId, mode }: { planId: string; mode: 'carry' | 'transfer' }) {
  const { projectId } = useFpna()
  const { limited } = useDeptView()
  const list = usePagedList(`fpna-moves:${projectId}:${planId}`, (cursor) =>
    fpna.adjustments.list(projectId, { ...(planId ? { plan_id: planId } : {}), limit: 20, cursor }),
  )
  const kinds = new Set<Kind>((mode === 'carry' ? CARRY_KINDS : TRANSFER_KINDS).map(kindOf))
  return (
    <Panel title="Movements">
      {querySpansOthers(list.query, limited) ? (
        <SpansOthersNote what="Movements" />
      ) : (
        <QueryBoundary
          query={list.query}
          what="Movements"
          operations={['rc4ListAdjustments']}
          isEmpty={(d) => d.items.length === 0}
          emptyTitle="No movements yet"
        >
          {() => (
            <>
              <DataTable
                embedded
                rowKey={(m) => m.id}
                rows={list.items.filter((m) => kinds.has(m.data.kind))}
                emptyMessage="No movements of this kind."
                columns={[
                  { id: 'k', header: 'Kind', render: (m) => <Badge>{label(m.data.kind)}</Badge> },
                  { id: 'r', header: 'Reason', render: (m) => m.data.reason },
                  { id: 's', header: 'Status', render: (m) => <StatusBadge status={m.status} /> },
                  {
                    id: 'e',
                    header: 'Applied',
                    render: (m) =>
                      m.effective_at
                        ? new Date(m.effective_at).toLocaleString('en-IN')
                        : 'Not applied',
                  },
                  {
                    id: 'a',
                    header: 'Decision',
                    render: (m) => (
                      <DecisionBar
                        record={{
                          id: m.id,
                          version: m.version,
                          status: m.status,
                          approval_id: m.approval_id,
                          actions: m.actions,
                        }}
                        noun="movement"
                        permission="fpna_transfer:act"
                        submitPermission="fpna_transfer:submit"
                        run={(key, body) => fpna.adjustments.act(projectId, key, m.id, body)}
                        onDone={list.reload}
                      />
                    ),
                  },
                ]}
              />
              <LoadMore list={list} />
            </>
          )}
        </QueryBoundary>
      )}
    </Panel>
  )
}
