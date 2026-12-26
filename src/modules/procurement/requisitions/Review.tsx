import { useEffect, useRef, useState } from 'react'
import { Link, Route, Routes, useParams, useSearchParams } from 'react-router-dom'
import { Badge, Button, DataTable } from '@shared/components'
import { IntentKeys, operationOf, type rc5 } from '@shared/api/planning'
import {
  ActionBar,
  Boundary,
  docs,
  docPath,
  editPermission,
  ErrorNote,
  lineEstimate,
  localDate,
  Money,
  payables,
  PreviewPanel,
  qty,
  RecordHeader,
  Register,
  screen,
  stamp,
  today,
  useAccess,
  useOptionLabel,
  useP5Query,
  useRecord,
  Workspace,
} from '../core'
import { Facts, Section } from '../setup/kit'
import { Inbound, LineStock } from './parts'
import { REQ_STATUSES } from './Requisitions'

type ReqRecord = rc5.Rc5RequisitionRecord
const P06 = screen('P06').path
const OBLIGATIONS_VIEW = operationOf('rc5ListObligations').permission ?? ''
/** The RC4 FP&A budget screen, where a supplementary budget is requested. RC5 never grants extra budget itself. */
const RC4_BUDGETS = '/crm/finance/fpna/budgets'

/** P06 Budget and BOQ review of requisitions. */
export function BudgetReviewPage() {
  return (
    <Routes>
      <Route index element={<ReviewQueue />} />
      <Route path=":id" element={<ReviewRoute />} />
    </Routes>
  )
}

function ReviewQueue() {
  const [params, setParams] = useSearchParams()
  // The queue opens on requests awaiting review; the status filter can widen it.
  useEffect(() => {
    if (!params.has('status'))
      setParams(
        (p) => {
          const n = new URLSearchParams(p)
          n.set('status', 'submitted')
          return n
        },
        { replace: true },
      )
  }, [params, setParams])
  return (
    <Workspace id="P06">
      <Register
        kind="requisition"
        statuses={REQ_STATUSES}
        filters={['status', 'search', 'dates', 'item', 'store']}
        open={(s, from) => `${P06}/${s.id}?from=${encodeURIComponent(from)}`}
        empty={{ title: 'Nothing waiting for review', hint: 'Submitted requisitions appear here.' }}
      />
    </Workspace>
  )
}

function ReviewRoute() {
  const { id } = useParams()
  const q = useRecord('requisition', id)
  return (
    <Workspace id="P06" record={q.data?.reference ?? 'Review'} chips={q.data ? [`Version ${q.data.version}`] : undefined}>
      {id ? <BudgetReviewDetail id={id} /> : null}
    </Workspace>
  )
}

/**
 * The budget and BOQ review of one requisition: per line the need, stock, inbound orders, estimate, current budget and headroom
 * after it, from a fresh server preview. A shortfall is never granted here: the request is returned with the refreshed preview,
 * and a supplementary budget is requested in RC4 by those who hold budget access.
 */
export function BudgetReviewDetail({ id, onChanged }: { id: string; onChanged?: () => void }) {
  const q = useRecord('requisition', id)
  const done = () => {
    q.reload()
    onChanged?.()
  }
  return (
    <div className="flex flex-col gap-4">
      <Boundary state={q} what="The requisition">
        {(r) => <Review key={r.version} r={r} onDone={done} />}
      </Boundary>
    </div>
  )
}

function Review({ r, onDone }: { r: ReqRecord; onDone: () => void }) {
  const { projectId, can, ctx } = useAccess()
  const keys = useRef(new IntentKeys())
  const [preview, setPreview] = useState<rc5.Rc5Preview | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const item = useOptionLabel('item')
  const mayPreview = can(editPermission('requisition'))
  const refresh = async () => {
    setBusy(true)
    setError(null)
    const body: rc5.Rc5RequisitionCheck = { data: r.data, existing: { kind: 'requisition', id: r.id, version: r.version } }
    const intent = `review:${r.id}:${r.version}`
    try {
      const p = await docs.preview('requisition', projectId, keys.current.keyFor(intent, body), body)
      keys.current.settle(intent)
      setPreview(p)
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }
  const asOf = today(ctx?.timezone)
  const impact = (key: string) => preview?.impact.find((i) => i.line_key === key)
  const excess = (key: string) => {
    const i = impact(key)
    if (!i) return false
    return Boolean(i.resulting_available?.startsWith('-')) || i.warnings.some((w) => w.severity === 'block') || Boolean(preview?.issues.some((x) => x.line_key === key && x.severity === 'block'))
  }
  const anyExcess = r.data.lines.some((l) => excess(l.key)) || Boolean(preview?.authority_changes.some((a) => a.available_after.startsWith('-')))
  // Returning a request asks for a refreshed preview first, so the preparer receives the current figures, not stale ones.
  const hideReturn = mayPreview && !preview ? ['return'] : []
  return (
    <>
      <RecordHeader kind="requisition" record={r} actions={<ActionBar kind="requisition" record={r} onDone={onDone} only={['approve', 'return', 'reject']} hide={hideReturn} />}>
        <Facts
          items={[
            ['Requested on', localDate(r.data.requested_on)],
            ['Priority', r.data.priority === 'urgent' ? 'Urgent' : 'Normal'],
            ['Justification', r.data.justification],
            ['Request', <Link key="o" className="text-brand hover:underline" to={docPath('requisition', r.id)}>Open {r.reference}</Link>],
          ]}
        />
        {hideReturn.length > 0 && r.actions.includes('return') && (
          <p className="text-caption text-foreground-muted">Refresh the preview before returning, so the preparer sees current budget figures.</p>
        )}
      </RecordHeader>
      <Section
        title="Need, stock and budget by line"
        actions={
          mayPreview ? (
            <Button size="sm" variant="primary" disabled={busy} onClick={() => void refresh()}>
              {busy ? 'Refreshing…' : preview ? 'Refresh preview again' : 'Refresh preview'}
            </Button>
          ) : undefined
        }
      >
        <div className="flex flex-col gap-3">
          {!mayPreview && (
            <p className="text-caption text-foreground-muted">
              Your role cannot run a budget preview; budget figures appear once a preparer refreshes it. Stock and orders are current.
            </p>
          )}
          {preview && <p className="text-caption text-foreground-muted">Preview valid until {stamp(preview.expires_at)}. Figures are the server's.</p>}
          <ErrorNote error={error} />
          <DataTable
            embedded
            rowKey={(l) => l.key}
            rows={r.data.lines}
            columns={[
              { id: 'i', header: 'Item', render: (l) => item(l.item_id) },
              { id: 'n', header: 'Need', render: (l) => `${qty(l.quantity)} by ${localDate(l.needed_on)}` },
              { id: 's', header: 'Stock now', render: (l) => <LineStock itemId={l.item_id} storeId={l.store_id} /> },
              { id: 'o', header: 'Inbound orders', render: (l) => <Inbound itemId={l.item_id} /> },
              { id: 'e', header: 'Estimate', render: (l) => <Money value={lineEstimate(l.quantity, l.estimated_rate)} /> },
              { id: 'b', header: 'Current budget', render: (l) => (impact(l.key) ? <Money value={impact(l.key)?.budget_available} /> : '—') },
              { id: 'p', header: 'This line', render: (l) => (impact(l.key) ? <Money value={impact(l.key)?.proposed} /> : '—') },
              { id: 'h', header: 'Headroom after', render: (l) => (impact(l.key) ? <Money value={impact(l.key)?.resulting_available} strong /> : '—') },
              {
                id: 'f',
                header: 'Flag',
                render: (l) =>
                  !impact(l.key) ? '—' : excess(l.key) ? <Badge tone="danger">Exceeds budget</Badge> : impact(l.key)?.warnings.length ? <Badge tone="warning">Review</Badge> : 'Within budget',
              },
            ]}
          />
          {preview && <PreviewPanel preview={preview} />}
          {anyExcess && (
            <div role="alert" className="rounded-control bg-warning-soft px-3 py-2 text-caption">
              <p className="font-semibold">Budget shortfall</p>
              <p>
                No budget is added from here. Return the request with this refreshed preview, or reduce it.
                {can('fpna_budget:view') ? ' A supplementary budget is requested in RC4 FP&A: ' : ' A supplementary budget is requested in RC4 FP&A by someone with budget access.'}
                {can('fpna_budget:view') && (
                  <Link className="text-brand hover:underline" to={RC4_BUDGETS}>
                    open budgets
                  </Link>
                )}
              </p>
            </div>
          )}
        </div>
      </Section>
      <Obligations sourceId={r.id} asOf={asOf} />
    </>
  )
}

/** What this request already holds against budget (its earmark and anything converted from it), per obligation. */
function Obligations({ sourceId, asOf }: { sourceId: string; asOf: string }) {
  const { projectId, can } = useAccess()
  const dept = useOptionLabel('department')
  const q = useP5Query(
    `obl:${projectId}:${sourceId}:${asOf}`,
    () => payables.obligations(projectId, { as_of: asOf, source_id: sourceId, limit: 100 }),
    can(OBLIGATIONS_VIEW),
  )
  if (!can(OBLIGATIONS_VIEW)) return null
  return (
    <Section title="Existing obligations from this request">
      <Boundary state={q} what="Obligations" isEmpty={(d) => d.items.length === 0} emptyTitle="Nothing reserved or committed yet">
        {(d) => (
          <>
            <DataTable
              embedded
              rowKey={(t) => t.obligation_key}
              rows={d.items}
              columns={[
                { id: 'k', header: 'Obligation', render: (t) => t.obligation_key.slice(0, 8) },
                { id: 'd', header: 'Department', render: (t) => (t.department_id ? dept(t.department_id) : '—') },
                { id: 'p', header: 'Planned', render: (t) => <Money value={t.planned} /> },
                { id: 'c', header: 'Committed', render: (t) => <Money value={t.committed} /> },
                { id: 'u', header: 'Consumed', render: (t) => <Money value={t.consumed} /> },
                { id: 'e', header: 'Expected', render: (t) => localDate(t.expected_on) },
              ]}
            />
            {d.next_cursor && <p className="mt-2 text-caption text-foreground-muted">More obligations exist than are shown here.</p>}
          </>
        )}
      </Boundary>
    </Section>
  )
}
