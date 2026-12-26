import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { rc5 } from '@shared/api/planning'
import { useCan } from '@shared/auth/useCan'
import { Badge, Button, Card, DataTable, FormField, Input } from '@shared/components'
import { NamedSelect } from '@shared/planning'
import { FINANCING_WORDS } from '@modules/crm/finance/fpna/forecastHistoryModel'
import {
  allPages,
  Boundary,
  describeError,
  docPath,
  ExportButton,
  FeedStrip,
  KIND_LABEL,
  LoadMore,
  localDate,
  Money,
  OptionSelect,
  payables,
  stamp,
  sumMoney,
  today,
  useAccess,
  useHere,
  useListFilters,
  useOptionLabel,
  useP5Pages,
  Workspace,
} from '../core'

type Trace = rc5.Rc5Trace
type Link5 = rc5.Rc5BankLink

const MATCH_WORD: Record<Link5['state'], string> = {
  pending: 'Pending approval',
  active: 'Approved (counts as cleared)',
  reversed: 'Reversed',
  reversal: 'Reversal entry',
  rejected: 'Rejected',
}

/**
 * P29 Commitments and forecast bridge (rc5ListObligations). Each obligation key is one residual dated portion; its stages
 * (commitment, received-unbilled subset, consumed, payable, pending bank, cleared) are shown as a progression and never added
 * together. The remaining cash is the server's future_cash. Filters come from the URL: `?as_of=`, `?vendor=`, `?source=` and
 * `?line=` (budget line key). A total of future cash is offered only over every page, and only shown when the set is complete.
 */
export function CommitmentsPage() {
  const { projectId, ctx } = useAccess()
  const f = useListFilters()
  const asOf = f.get('as_of') || today(ctx?.timezone)
  const vendor = f.get('vendor')
  const source = f.get('source')
  const line = f.get('line')
  const [plan, setPlan] = useState('')
  const query = { as_of: asOf, vendor_id: vendor || undefined, source_id: source || undefined, budget_line_key: line || undefined }
  const key = `obl:${projectId}:${JSON.stringify(query)}`
  const pages = useP5Pages(key, (cursor) => payables.obligations(projectId, { ...query, cursor, limit: 50 }))

  // One row per obligation key: a key the server repeats across pages is shown once and flagged.
  const seen = new Map<string, Trace>()
  let repeats = 0
  for (const t of pages.items) {
    if (seen.has(t.obligation_key)) repeats++
    else seen.set(t.obligation_key, t)
  }
  const rows = [...seen.values()]

  const [exportStart, setExportStart] = useState(`${asOf.slice(0, 4)}-01-01`)
  const [format, setFormat] = useState<'csv' | 'xlsx'>('csv')

  return (
    <Workspace id="P29" chips={[`As of ${localDate(asOf)}`, source && 'One source document', line && 'One budget line']}>
      <Card>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FormField label="As of" required>
            <Input type="date" value={asOf} onChange={(e) => f.set('as_of', e.target.value)} />
          </FormField>
          <FormField label="Supplier">
            <OptionSelect kind="vendor" value={vendor} onChange={(v) => f.set('vendor', v)} placeholder="Every supplier" />
          </FormField>
          <FormField label="Budget plan">
            <OptionSelect kind="budget_plan" value={plan} onChange={setPlan} placeholder="Choose a plan to pick a line" />
          </FormField>
          <FormField label="Budget line">
            <OptionSelect
              kind="budget_line"
              parentId={plan || undefined}
              value={line}
              onChange={(v) => f.set('line', v)}
              placeholder="Every budget line"
              disabled={!plan && !line}
            />
          </FormField>
        </div>
        {(source || line) && (
          <div className="mt-2 flex flex-wrap gap-2">
            {source && (
              <Button size="sm" variant="outline" onClick={() => f.set('source', '')}>
                Clear the source document filter
              </Button>
            )}
            {line && (
              <Button size="sm" variant="outline" onClick={() => f.set('line', '')}>
                Clear the budget line filter
              </Button>
            )}
          </div>
        )}
      </Card>

      {ctx && <FeedStrip feeds={ctx.feeds} />}

      <Card>
        <h2 className="mb-1 text-subheading font-semibold">How to read this</h2>
        <ul className="ml-4 list-disc text-caption text-foreground-body">
          <li>
            Each row is one obligation key. Its stages overlap (received-unbilled is part of the open commitment; payable includes
            payments recorded but not yet cleared), so they are never added together.
          </li>
          <li>Remaining forecast cash is the server’s figure for that portion, net of advances and credits.</li>
          <li>
            Procurement is operating or project expenditure: it never creates borrowing or revenue. Whether a forecast version
            includes new financing, requested or actually applied, is shown on that version; here it is “
            {FINANCING_WORDS.unknown}”.
          </li>
        </ul>
      </Card>

      <FutureCashTotal key={key} projectId={projectId} query={query} />

      <Boundary
        state={pages.query}
        what="Obligations"
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="No open obligations"
        emptyHint="Nothing is committed, payable or pending for these filters on this date."
      >
        {() => (
          <div className="flex flex-col gap-3">
            {repeats > 0 && (
              <p role="note" className="rounded-control bg-warning-soft px-3 py-2 text-caption">
                The server listed {repeats} obligation key{repeats === 1 ? '' : 's'} more than once; each is shown once.
              </p>
            )}
            <ul className="flex flex-col gap-3">
              {rows.map((t) => (
                <TraceCard key={t.obligation_key} trace={t} />
              ))}
            </ul>
            <Card padded={false}>
              <LoadMore pages={pages} />
            </Card>
          </div>
        )}
      </Boundary>

      <Card>
        <h2 className="mb-2 text-subheading font-semibold">Export</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <FormField label="From" required error={exportStart > asOf ? 'Must not be after the as-of date.' : undefined}>
            <Input type="date" value={exportStart} onChange={(e) => setExportStart(e.target.value)} />
          </FormField>
          <FormField label="Format">
            <NamedSelect
              options={[
                { id: 'csv', label: 'CSV' },
                { id: 'xlsx', label: 'Excel (XLSX)' },
              ]}
              value={format}
              onChange={(v) => setFormat(v as 'csv' | 'xlsx')}
            />
          </FormField>
          <div className="flex items-end">
            <ExportButton
              report={{ kind: 'commitments', start: exportStart, end: asOf, format, ...(vendor ? { vendor_id: vendor } : {}) }}
              scopeKey={`${projectId}:commitments:${exportStart}:${asOf}:${vendor}:${format}`}
              disabled={exportStart > asOf}
            />
          </div>
        </div>
      </Card>
    </Workspace>
  )
}

/** The sum of future_cash over every page, deduplicated by obligation key; withheld when the set could not be read in full. */
function FutureCashTotal({
  projectId,
  query,
}: {
  projectId: string
  query: { as_of: string; vendor_id?: string; source_id?: string; budget_line_key?: string }
}) {
  const [state, setState] = useState<
    { s: 'idle' } | { s: 'busy' } | { s: 'done'; total: string | null; complete: boolean; count: number } | { s: 'error'; e: unknown }
  >({ s: 'idle' })
  const run = async () => {
    setState({ s: 'busy' })
    try {
      const all = await allPages((cursor) => payables.obligations(projectId, { ...query, cursor, limit: 100 }))
      const unique = new Map(all.items.map((t) => [t.obligation_key, t.future_cash]))
      setState({ s: 'done', total: all.complete ? sumMoney([...unique.values()]) : null, complete: all.complete, count: unique.size })
    } catch (e) {
      setState({ s: 'error', e })
    }
  }
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-subheading font-semibold">Remaining forecast cash, all obligations</h2>
          <p className="text-caption text-foreground-muted">Read from every page for these filters; only future cash is totalled.</p>
        </div>
        <Button size="sm" variant="outline" disabled={state.s === 'busy'} onClick={() => void run()}>
          {state.s === 'busy' ? 'Reading every page…' : state.s === 'done' ? 'Read again' : 'Calculate'}
        </Button>
      </div>
      {state.s === 'done' &&
        (state.complete && state.total !== null ? (
          <p className="mt-2 text-body">
            <Money value={state.total} strong /> across {state.count} obligation key{state.count === 1 ? '' : 's'}
          </p>
        ) : (
          <p role="alert" className="mt-2 rounded-control bg-warning-soft px-3 py-2 text-caption">
            Incomplete: not every page could be read, so no total is shown.
          </p>
        ))}
      {state.s === 'error' && (
        <p role="alert" className="mt-2 text-caption text-danger">
          {describeError(state.e)}
        </p>
      )}
    </Card>
  )
}

function TraceCard({ trace: t }: { trace: Trace }) {
  const here = useHere()
  const dept = useOptionLabel('department')
  const canBudget = useCan('fpna_budget:view')
  const canForecast = useCan('fpna_forecast:view')
  const canBank = useCan('fpna_bank:view')
  const [bank, setBank] = useState(false)
  const reconcile = (cash: string) => `/crm/finance/fpna/matching?cash=${cash}&return=${encodeURIComponent(here)}`
  return (
    <li>
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 flex-col gap-1">
            <Link className="font-medium text-brand hover:underline" to={docPath(t.source.kind, t.source.id, here)}>
              {KIND_LABEL[t.source.kind]} (v{t.source.version})
            </Link>
            <p className="break-all text-caption text-foreground-muted">Obligation {t.obligation_key}</p>
            <p className="text-caption text-foreground-body">
              Expected {localDate(t.expected_on)} · Department {t.department_id ? dept(t.department_id) : '—'}
            </p>
          </div>
          <div className="text-right">
            <p className="text-caption text-foreground-muted">Remaining forecast cash</p>
            <p className="text-heading">
              <Money value={t.future_cash} strong />
            </p>
          </div>
        </div>

        <ol className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4" aria-label="Stages (overlapping, not additive)">
          <Stage label="Planned" value={t.planned} hint="Original schedule of this portion" />
          <Stage label="Open PO commitment" value={t.committed} hint="Ordered, not yet billed">
            <p className="mt-1 text-caption">
              of which received, unbilled: <Money value={t.unbilled} />
              <span className="block text-foreground-muted">Part of the commitment, not extra</span>
            </p>
          </Stage>
          <Stage label="Consumed" value={t.consumed} hint="Billed, whether paid or not" />
          <Stage label="Payable" value={t.payable} hint="Outstanding to the supplier, including pending bank">
            <p className="mt-1 text-caption">
              of which recorded, pending bank: <Money value={t.recorded} />
            </p>
          </Stage>
          <Stage label="Cleared" value={t.cleared} hint="Confirmed by approved bank matches" />
        </ol>

        <div className="mt-3 flex flex-col gap-1 text-caption">
          <p>
            Forecast:{' '}
            {t.forecast_id ? (
              canForecast ? (
                <Link className="text-brand hover:underline" to={`/crm/finance/fpna/forecast-history?version=${t.forecast_id}`}>
                  Open the forecast version
                </Link>
              ) : (
                'linked to a forecast version you cannot open'
              )
            ) : (
              'no forecast version known'
            )}
            {t.forecast_stale === true && (
              <Badge tone="warning" className="ml-2">
                Forecast not yet updated with this change
              </Badge>
            )}
            {t.forecast_stale === null && t.forecast_id && <span className="ml-2 text-foreground-muted">(freshness not known)</span>}
          </p>
          {t.budget_line_key && (
            <p>
              Budget line:{' '}
              {canBudget ? (
                <Link className="text-brand hover:underline" to="/crm/finance/fpna/budgets">
                  Open budgets
                </Link>
              ) : (
                'linked to a budget line you cannot open'
              )}
            </p>
          )}
          {t.links.length > 0 && (
            <p className="flex flex-wrap gap-x-2">
              Linked:
              {t.links.map((r) => (
                <Link key={`${r.kind}:${r.id}:${r.line_key ?? ''}`} className="text-brand hover:underline" to={docPath(r.kind, r.id, here)}>
                  {KIND_LABEL[r.kind]} v{r.version}
                </Link>
              ))}
            </p>
          )}
          <p>
            Bank:{' '}
            {!t.bank_history_available ? (
              <span>bank history is unavailable for this obligation (this is not evidence that nothing was paid)</span>
            ) : t.matches.length === 0 ? (
              <span>no bank matches recorded</span>
            ) : (
              <Button size="sm" variant="outline" aria-expanded={bank} onClick={() => setBank((b) => !b)}>
                {bank ? 'Hide' : 'Show'} {t.matches.length} bank match{t.matches.length === 1 ? '' : 'es'}
              </Button>
            )}
            {t.cash_id && canBank && (
              <Link className="ml-2 text-brand hover:underline" to={reconcile(t.cash_id)}>
                Open in bank reconciliation
              </Link>
            )}
          </p>
        </div>

        {bank && t.bank_history_available && t.matches.length > 0 && (
          <div className="mt-3 overflow-x-auto">
            <DataTable
              embedded
              rowKey={(m) => m.id}
              rows={t.matches}
              columns={[
                { id: 'st', header: 'State', render: (m) => MATCH_WORD[m.state] },
                { id: 'amt', header: 'Amount', render: (m) => <Money value={m.amount} /> },
                { id: 'ref', header: 'Bank reference', render: (m) => m.bank_reference ?? '—' },
                { id: 'dt', header: 'Bank date', render: (m) => localDate(m.bank_date) },
                { id: 'ap', header: 'Approval', render: (m) => (m.approval_id ? m.approval_id.slice(0, 8) : '—') },
                { id: 'rv', header: 'Reverses', render: (m) => (m.reverses_id ? m.reverses_id.slice(0, 8) : '—') },
                { id: 'at', header: 'Recorded', render: (m) => stamp(m.created_at) },
                {
                  id: 'go',
                  header: 'Reconciliation',
                  render: (m) =>
                    canBank ? (
                      <Link className="text-brand hover:underline" to={reconcile(m.cash_id)}>
                        Open
                      </Link>
                    ) : (
                      '—'
                    ),
                },
              ]}
            />
            <p className="mt-1 text-caption text-foreground-muted">
              Amounts are absolute; the state and the reversed match give the direction. Only approved matches count as cleared.
            </p>
          </div>
        )}
      </Card>
    </li>
  )
}

function Stage({ label, value, hint, children }: { label: string; value: string; hint: string; children?: ReactNode }) {
  return (
    <li className="rounded-control border border-line px-3 py-2">
      <p className="text-caption text-foreground-muted">{label}</p>
      <p className="text-body">
        <Money value={value} />
      </p>
      <p className="text-caption text-foreground-muted">{hint}</p>
      {children}
    </li>
  )
}
