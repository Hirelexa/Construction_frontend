import { Badge, Card, DataTable } from '@shared/components'
import type { rc5 } from '@shared/api/planning'
import {
  Boundary,
  LoadMore,
  localDate,
  Money,
  payables,
  stamp,
  today,
  useAccess,
  useHere,
  useOptionLabel,
  useP5Pages,
} from '../core'
import { RefLink } from './parts'

/** Words for one bank match state; direction comes from the state and reverses_id, the amount is always absolute. */
export const MATCH_STATE: Record<rc5.Rc5BankLink['state'], { word: string; tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger' }> = {
  pending: { word: 'Pending approval', tone: 'warning' },
  active: { word: 'Active (approved)', tone: 'success' },
  reversed: { word: 'Reversed', tone: 'neutral' },
  reversal: { word: 'Reversal entry', tone: 'info' },
  rejected: { word: 'Rejected', tone: 'danger' },
}

/**
 * Bank matches of a settlement or obligation as the server sent them (durable RC4 links). Reversal entries point at the match
 * they reverse; approval is shown by its reference only, never a name or reason the server did not send.
 */
export function MatchHistory({ matches, available }: { matches: readonly rc5.Rc5BankLink[]; available: boolean }) {
  const user = useOptionLabel('user')
  if (!available)
    return (
      <p role="note" className="rounded-control bg-warning-soft px-3 py-2 text-caption">
        Bank history unavailable. The bank match history could not be read for this record, so nothing here says whether it was
        paid or not.
      </p>
    )
  if (matches.length === 0) return <p className="text-caption text-foreground-muted">No bank match has been recorded against this yet.</p>
  const byId = new Map(matches.map((m, i) => [m.id, i + 1]))
  return (
    <DataTable
      embedded
      rowKey={(m) => m.id}
      rows={matches}
      columns={[
        { id: 'n', header: '#', render: (m) => byId.get(m.id) },
        { id: 's', header: 'State', render: (m) => <Badge tone={MATCH_STATE[m.state].tone}>{MATCH_STATE[m.state].word}</Badge> },
        { id: 'a', header: 'Amount', render: (m) => <Money value={m.amount} /> },
        { id: 'c', header: 'Cash record', render: (m) => <span className="font-mono text-caption">{m.cash_id.slice(0, 8)}</span> },
        { id: 'br', header: 'Bank reference', render: (m) => m.bank_reference ?? '—' },
        { id: 'bd', header: 'Bank date', render: (m) => localDate(m.bank_date) },
        {
          id: 'rv',
          header: 'Reverses',
          render: (m) => (m.reverses_id ? (byId.has(m.reverses_id) ? `Match #${byId.get(m.reverses_id)}` : 'An earlier match') : '—'),
        },
        { id: 'ap', header: 'Approval reference', render: (m) => (m.approval_id ? <span className="font-mono text-caption">{m.approval_id.slice(0, 8)}</span> : '—') },
        { id: 'by', header: 'Prepared by', render: (m) => (m.created_by ? user(m.created_by) : '—') },
        { id: 'at', header: 'Recorded', render: (m) => stamp(m.created_at) },
      ]}
    />
  )
}

/**
 * Obligations of one source (rc5ListObligations): one residual dated portion per obligation key, each stage a separate view
 * of the same money. The columns are never added together; future cash is the server's.
 */
export function TraceTable({
  sourceId,
  vendorId,
  asOf,
  title = 'Obligations and cash',
}: {
  sourceId?: string
  vendorId?: string
  asOf?: string
  title?: string
}) {
  const { projectId, can, ctx } = useAccess()
  const here = useHere()
  const cutoff = asOf ?? today(ctx?.timezone)
  const allowed = can('procurement_ap:view')
  const pages = useP5Pages(
    `pay-trace:${projectId}:${sourceId ?? ''}:${vendorId ?? ''}:${cutoff}`,
    (cursor) => payables.obligations(projectId, { as_of: cutoff, source_id: sourceId, vendor_id: vendorId, cursor, limit: 50 }),
    allowed,
  )
  if (!allowed) return null
  return (
    <Card padded={false}>
      <div className="px-4 pt-4">
        <h2 className="text-subheading font-semibold">{title}</h2>
        <p className="text-caption text-foreground-muted">
          As of {localDate(cutoff)}. Each column is a stage of the same obligation; never add them together. Unbilled is part of
          committed.
        </p>
      </div>
      <Boundary state={pages.query} what="Obligations" isEmpty={(d) => d.items.length === 0} emptyTitle="No open obligations for this">
        {() => (
          <>
            <DataTable
              embedded
              rowKey={(t) => `${t.obligation_key}:${t.source.id}`}
              rows={pages.items}
              columns={[
                { id: 's', header: 'Source', render: (t) => <RefLink r={t.source} from={here} /> },
                { id: 'k', header: 'Obligation', render: (t) => <span className="font-mono text-caption">{t.obligation_key}</span> },
                { id: 'c', header: 'Committed', render: (t) => <Money value={t.committed} /> },
                { id: 'u', header: 'Unbilled (part of committed)', render: (t) => <Money value={t.unbilled} /> },
                { id: 'n', header: 'Consumed', render: (t) => <Money value={t.consumed} /> },
                { id: 'p', header: 'Payable', render: (t) => <Money value={t.payable} /> },
                { id: 'r', header: 'Recorded, pending bank', render: (t) => <Money value={t.recorded} /> },
                { id: 'cl', header: 'Cleared', render: (t) => <Money value={t.cleared} /> },
                { id: 'f', header: 'Future cash', render: (t) => <Money value={t.future_cash} strong /> },
                { id: 'e', header: 'Expected', render: (t) => localDate(t.expected_on) },
                {
                  id: 'b',
                  header: 'Bank',
                  render: (t) =>
                    !t.bank_history_available ? (
                      <Badge tone="warning">Bank history unavailable</Badge>
                    ) : (
                      `${t.matches.filter((m) => m.state === 'active').length} active of ${t.matches.length}`
                    ),
                },
                {
                  id: 'fc',
                  header: 'Forecast',
                  render: (t) =>
                    t.forecast_stale === null ? '—' : t.forecast_stale ? <Badge tone="warning">Stale</Badge> : <Badge tone="success">Current</Badge>,
                },
              ]}
            />
            <LoadMore pages={pages} />
          </>
        )}
      </Boundary>
    </Card>
  )
}
