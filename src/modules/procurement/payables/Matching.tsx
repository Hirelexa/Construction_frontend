import { useState } from 'react'
import { Route, Routes, useParams } from 'react-router-dom'
import { Badge, Button, Card, DataTable } from '@shared/components'
import type { rc5 } from '@shared/api/planning'
import {
  ActionBar,
  allPages,
  Boundary,
  describeError,
  docs,
  ErrorNote,
  EvidenceList,
  compareDecimal,
  IssueList,
  payables,
  qty,
  RecordHeader,
  Register,
  screen,
  stamp,
  useAccess,
  useOptionLabel,
  useP5Query,
  useRecord,
  viewPermission,
  Workspace,
  type RecordOf,
} from '../core'
import { unitRate } from '../setup/kit'
import { ExceptionPanel, subDecimal, sumDecimal } from './parts'
import { TraceTable } from './trace'
import { INVOICE_STATUSES, InvoiceFacts } from './Invoices'

const RESULT = {
  pass: { word: 'Matched', tone: 'success' },
  review: { word: 'Needs review', tone: 'warning' },
  blocked: { word: 'Blocked', tone: 'danger' },
} as const

/** P18 Three-way matching and disputes: invoices under review (`index`) and one invoice's match (`:id`, the invoice id). */
export function MatchingPage() {
  return (
    <Routes>
      <Route index element={<MatchList />} />
      <Route path=":id" element={<MatchRoute />} />
    </Routes>
  )
}

function MatchList() {
  const vendor = useOptionLabel('vendor')
  return (
    <Workspace id="P18">
      <Register
        kind="invoice"
        statuses={INVOICE_STATUSES}
        filters={['status', 'search', 'dates', 'vendor']}
        columns={[{ id: 'vendor', header: 'Supplier', render: (s) => vendor(s.vendor_id) }]}
        open={(s, from) => `${screen('P18').path}/${s.id}?from=${encodeURIComponent(from)}`}
        empty={{ title: 'No invoices match', hint: 'Invoices captured in supplier invoices appear here for matching and disputes.' }}
      />
    </Workspace>
  )
}

function MatchRoute() {
  const { id = '' } = useParams()
  const rec = useRecord('invoice', id)
  const r = rec.data
  return (
    <Workspace id="P18" record={r?.reference ?? 'Invoice match'} chips={[r && `Version ${r.version}`, r && `Supplier invoice ${r.data.invoice_no}`]}>
      <Boundary state={rec} what="The invoice">
        {(inv) => <MatchDetail record={inv} onChanged={rec.reload} />}
      </Boundary>
    </Workspace>
  )
}

function MatchDetail({ record, onChanged }: { record: RecordOf<'invoice'>; onChanged: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <RecordHeader
        kind="invoice"
        record={record}
        actions={
          <div className="flex flex-col items-end gap-2">
            <ActionBar kind="invoice" record={record} onDone={onChanged} hide={['post']} />
            <PostWithFreshMatch record={record} onDone={onChanged} />
          </div>
        }
      >
        <InvoiceFacts record={record} />
      </RecordHeader>
      <MatchView invoiceId={record.id} />
      <ExceptionPanel sourceId={record.id} onChanged={onChanged} />
      <Card>
        <h2 className="mb-2 text-subheading font-semibold">Evidence</h2>
        <EvidenceList ids={record.data.documents} />
      </Card>
      <TraceTable sourceId={record.id} />
    </div>
  )
}

/**
 * Posting needs the current match digest: the match is read again right before the post dialog opens, and a blocked result
 * offers no post at all. A review result posts only through the reviewer's decision the server records.
 */
export function PostWithFreshMatch({ record, onDone }: { record: RecordOf<'invoice'>; onDone: () => void }) {
  const { projectId, canAction } = useAccess()
  const [fresh, setFresh] = useState<rc5.Rc5Match | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  if (!record.actions.includes('post')) return null
  const allowed = canAction('invoice', record, 'post')
  const recheck = async () => {
    setBusy(true)
    setError(null)
    try {
      setFresh(await payables.match(projectId, record.id))
    } catch (e) {
      setFresh(null)
      setError(e)
    } finally {
      setBusy(false)
    }
  }
  const usable =
    fresh && fresh.invoice.id === record.id && fresh.invoice.version === record.version && Date.parse(fresh.expires_at) > Date.now()
  return (
    <div className="flex flex-col items-end gap-1">
      {!usable ? (
        <Button size="sm" variant="primary" disabled={!allowed.ok || busy} title={allowed.reason ?? undefined} onClick={() => void recheck()}>
          {busy ? 'Rechecking match…' : 'Recheck match to post'}
        </Button>
      ) : fresh.result === 'blocked' ? (
        <span className="text-caption text-danger">The match is blocked; fix the blockers before posting.</span>
      ) : (
        <div className="flex flex-col items-end gap-1">
          <span className="text-caption text-foreground-muted">
            Match {RESULT[fresh.result].word.toLowerCase()} · rechecked, valid until {stamp(fresh.expires_at)}
          </span>
          <ActionBar
            kind="invoice"
            record={record}
            only={['post']}
            extra={{ post: { match_digest: fresh.digest } }}
            onDone={() => {
              setFresh(null)
              onDone()
            }}
          />
        </div>
      )}
      {error ? <span className="text-caption text-danger">{describeError(error)}</span> : null}
    </div>
  )
}

/**
 * The server's three-way match of one invoice (rc5GetInvoiceMatch): per line ordered, accepted, returned (from the posted
 * returns the person can see), already billed, this invoice and the rate variance against the allowed rate. Hard blockers and
 * review flags are listed apart. Reusable by P17 and P27.
 */
export function MatchView({ invoiceId }: { invoiceId: string }) {
  const { projectId, can } = useAccess()
  const rec = useRecord('invoice', invoiceId)
  const q = useP5Query(`pay-match:${projectId}:${invoiceId}:${rec.data?.version ?? ''}`, () => payables.match(projectId, invoiceId), can(viewPermission('invoice')))
  const returned = useReturned(rec.data)
  const item = useOptionLabel('item')
  const lines = new Map((rec.data?.data.lines ?? []).map((l) => [l.key, l]))
  return (
    <Card padded={false}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4">
        <h2 className="text-subheading font-semibold">Three-way match</h2>
        <Button size="sm" variant="outline" onClick={q.reload}>
          Recheck
        </Button>
      </div>
      <Boundary state={q} what="The match">
        {(m) => (
          <div className="flex flex-col gap-3 pb-2">
            <div className="flex flex-wrap items-center gap-2 px-4 text-caption">
              <Badge tone={RESULT[m.result].tone}>{RESULT[m.result].word}</Badge>
              <span className="text-foreground-muted">
                Against invoice version {m.invoice.version} · valid until {stamp(m.expires_at)}
              </span>
              {rec.data && rec.data.version !== m.invoice.version && (
                <Badge tone="warning">The invoice changed since this match; recheck</Badge>
              )}
            </div>
            <div className="px-4">
              <IssueList issues={m.issues} />
            </div>
            <DataTable
              embedded
              rowKey={(l) => l.invoice_line}
              rows={m.lines}
              columns={[
                { id: 'i', header: 'Item', render: (l) => (lines.get(l.invoice_line) ? item(lines.get(l.invoice_line)!.item_id) : l.invoice_line.slice(0, 8)) },
                { id: 'o', header: 'Ordered', render: (l) => qty(l.ordered) },
                { id: 'a', header: 'Accepted', render: (l) => qty(l.accepted) },
                {
                  id: 'r',
                  header: 'Returned',
                  render: (l) =>
                    returned.status === 'ready'
                      ? `${qty(returned.data.per.get(l.invoice_line) ?? '0.000')}${returned.data.complete ? '' : ' (partial)'}`
                      : '—',
                },
                { id: 'b', header: 'Already billed', render: (l) => qty(l.already_billed) },
                { id: 'q', header: 'This invoice', render: (l) => qty(l.requested) },
                { id: 'ar', header: 'Allowed rate', render: (l) => unitRate(l.allowed_rate) },
                { id: 'rr', header: 'Invoice rate', render: (l) => unitRate(l.requested_rate) },
                {
                  id: 'v',
                  header: 'Rate variance',
                  render: (l) => {
                    const v = subDecimal(l.requested_rate, l.allowed_rate, 4)
                    if (v === null) return '—'
                    const sign = compareDecimal(v, '0')
                    return sign === 0 ? 'None' : sign < 0 ? `${unitRate(v)} (below)` : `+${unitRate(v)} (above)`
                  },
                },
                {
                  id: 'f',
                  header: 'Flags',
                  render: (l) => <LineFlags flags={l.flags} />,
                },
              ]}
            />
            <p className="px-4 text-caption text-foreground-muted">
              Returned is read from posted supplier returns you can see that trace to this line&apos;s accepted lots or to this invoice
              line; the server&apos;s match already nets them. Quantity tolerance never makes up for missing acceptance.
            </p>
          </div>
        )}
      </Boundary>
    </Card>
  )
}

function LineFlags({ flags }: { flags: readonly rc5.Rc5Variance[] }) {
  if (flags.length === 0) return <span className="text-caption text-foreground-muted">None</span>
  const blocks = flags.filter((f) => f.severity === 'block')
  const reviews = flags.filter((f) => f.severity === 'review')
  return (
    <span className="flex flex-col gap-1 text-caption">
      {blocks.map((f) => (
        <span key={`b:${f.code}:${f.message}`} className="text-danger">
          <Badge tone="danger">Blocker</Badge> {f.message}
        </span>
      ))}
      {reviews.map((f) => (
        <span key={`r:${f.code}:${f.message}`}>
          <Badge tone="warning">Review</Badge> {f.message}
        </span>
      ))}
    </span>
  )
}

/**
 * Quantity returned per invoice line, from the posted supplier returns of the invoice's supplier that the person can see:
 * a return line counts when it names this invoice line or one of the receipt lines behind its accepted lots. Guidance only.
 */
function useReturned(invoice: RecordOf<'invoice'> | undefined) {
  const { projectId, can } = useAccess()
  const enabled = Boolean(invoice) && can(viewPermission('return'))
  return useP5Query(
    `pay-returned:${projectId}:${invoice?.id ?? ''}:${invoice?.version ?? ''}`,
    async () => {
      const inv = invoice as RecordOf<'invoice'>
      let complete = true
      // Accepted lots → the receipt lines behind them.
      const lotToReceipt = new Map<string, Set<string>>()
      const inspections = new Map<string, RecordOf<'inspection'> | null>()
      for (const l of inv.data.lines)
        for (const lot of l.accepted_lines)
          if (lot.kind === 'inspection' && !inspections.has(lot.id))
            inspections.set(lot.id, await docs.get('inspection', projectId, lot.id).catch(() => ((complete = false), null)))
      for (const l of inv.data.lines) {
        const set = new Set<string>()
        for (const lot of l.accepted_lines) {
          if (lot.kind === 'receipt' && lot.line_key) set.add(`${lot.id}:${lot.line_key}`)
          if (lot.kind === 'inspection') {
            const q = inspections.get(lot.id)?.data.lines.find((x) => x.key === lot.line_key)
            if (q?.receipt_line.line_key) set.add(`${q.receipt_line.id}:${q.receipt_line.line_key}`)
          }
        }
        lotToReceipt.set(l.key, set)
      }
      const list = await allPages(
        (cursor) => docs.list(projectId, { kind: 'return', status: 'posted', vendor_id: inv.data.vendor_id, cursor, limit: 100 }),
        300,
      )
      complete = complete && list.complete
      const returns = await Promise.all(list.items.map((s) => docs.get('return', projectId, s.id).catch(() => ((complete = false), null))))
      const per = new Map<string, string>()
      for (const l of inv.data.lines) {
        const qs: string[] = []
        for (const r of returns)
          for (const sb of r?.data.lines ?? []) {
            const onLine = sb.invoice_line?.id === inv.id && sb.invoice_line.line_key === l.key
            const onLot = lotToReceipt.get(l.key)?.has(`${sb.receipt_line.id}:${sb.receipt_line.line_key ?? ''}`)
            if (onLine || onLot) qs.push(sb.quantity)
          }
        per.set(l.key, sumDecimal(qs, 3) ?? '0.000')
      }
      return { per, complete }
    },
    enabled,
  )
}

/** The match result line for a list or header: the server's result and blocker count. */
export function MatchBadge({ invoiceId }: { invoiceId: string }) {
  const { projectId } = useAccess()
  const q = useP5Query(`pay-match:${projectId}:${invoiceId}:badge`, () => payables.match(projectId, invoiceId))
  if (q.status !== 'ready') return q.status === 'error' ? <ErrorNote error={q.error} /> : null
  const blocks = q.data.issues.filter((i) => i.severity === 'block').length + q.data.lines.reduce((n, l) => n + l.flags.filter((f) => f.severity === 'block').length, 0)
  return (
    <span className="flex items-center gap-2 text-caption">
      <Badge tone={RESULT[q.data.result].tone}>{RESULT[q.data.result].word}</Badge>
      {blocks > 0 && <span className="text-danger">{blocks} blocker{blocks === 1 ? '' : 's'}</span>}
    </span>
  )
}

export const matchPath = (invoiceId: string, from?: string) =>
  `${screen('P18').path}/${invoiceId}${from ? `?from=${encodeURIComponent(from)}` : ''}`
