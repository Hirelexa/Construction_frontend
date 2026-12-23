import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Button, Card, DataTable, FormField, Textarea, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { IntentKeys, fpna, type rc4 } from '@shared/api/planning'
import { NamedSelect, QueryBoundary, monthLabel } from '@shared/planning'
import { useRc2Query } from '../fpnaQuery'
import { prose } from '../humanize'
import { useFpna } from '../fpnaState'
import ExceptionPanel from '../ExceptionPanel'
import { usePagedList } from '../usePagedList'
import ActionDialog from '../../spcf/ActionDialog'
import { DecisionBar, LoadMore, Money, Panel, StatusBadge } from '../ui'
import { blockerRoute } from '../blockerRoute'

/**
 * S21 Month close. Order: feeds → bank and obligations → variances → carry proposals → decisions →
 * controls → approval → immutable snapshot and lock. Preparing a close is safe to repeat. A blocking
 * exception or a missing required feed prevents closing, and the page links each blocker to the
 * screen that fixes it. A closed month is locked, and reopening is a separate, independently
 * decided request during which the lock stays.
 */
export default function Close() {
  const { projectId, range, months, can, today } = useFpna()
  const toast = useToast()
  const keys = useRef(new IntentKeys())
  // Month-end work is usually for the latest month that has begun.
  const [month, setMonth] = useState(
    months.filter((m) => m <= today.slice(0, 7)).pop() ?? months[0],
  )
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState('')
  const list = usePagedList(`fpna-closures:${projectId}:${range.start}`, (cursor) =>
    fpna.closures.list(projectId, { start: range.start, end: range.end, limit: 20, cursor }),
  )
  const prepare = async () => {
    const body: rc4.Rc4CloseInput = { month, reason: reason.trim() }
    setBusy(true)
    setError(null)
    try {
      const c = await fpna.closures.prepare(projectId, keys.current.keyFor('prepare', body), body)
      keys.current.clear()
      toast('Close prepared. Review the checks and blockers.')
      setOpen(c.id)
      list.reload()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex flex-col gap-4">
      <Panel title="Prepare a month for closing">
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Month">
            <NamedSelect
              options={months.map((m) => ({ id: m, label: monthLabel(m) }))}
              value={month}
              onChange={setMonth}
            />
          </FormField>
        </div>
        <FormField label="Reason or note" required>
          <Textarea maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
        </FormField>
        {error && (
          <p role="alert" className="mt-2 text-danger">
            {error}
          </p>
        )}
        <div className="mt-3">
          <Button
            variant="primary"
            disabled={!can('fpna_close:prepare') || reason.trim().length < 3 || busy}
            title={can('fpna_close:prepare') ? undefined : 'Your role cannot prepare a close'}
            onClick={prepare}
          >
            {busy ? 'Preparing…' : 'Prepare close'}
          </Button>
        </div>
      </Panel>
      <QueryBoundary
        query={list.query}
        what="Closures"
        operations={['rc4ListClosures']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="No month has been prepared yet"
      >
        {() => (
          <Card padded={false}>
            <DataTable
              rowKey={(c) => c.id}
              rows={list.items}
              columns={[
                {
                  id: 'm',
                  header: 'Month',
                  render: (c) => (
                    <button
                      className="text-left text-brand hover:underline"
                      onClick={() => setOpen(c.id)}
                    >
                      {monthLabel(c.month)}
                    </button>
                  ),
                },
                {
                  id: 's',
                  header: 'Status',
                  render: (c) => (
                    <span className="inline-flex items-center gap-1">
                      <StatusBadge status={c.status} />
                      {c.reopen_pending && (
                        <Badge tone="warning">Reopening requested (still locked)</Badge>
                      )}
                    </span>
                  ),
                },
                { id: 'b', header: 'Blockers', render: (c) => c.blockers.length },
                { id: 'n', header: 'Snapshot', render: (c) => (c.snapshot_id ? 'Stored' : '—') },
              ]}
            />
            <LoadMore list={list} />
          </Card>
        )}
      </QueryBoundary>
      {open && <Detail id={open} onChanged={list.reload} />}
    </div>
  )
}

function Detail({ id, onChanged }: { id: string; onChanged: () => void }) {
  const { projectId, can } = useFpna()
  const q = useRc2Query(`fpna-closure:${projectId}:${id}`, () => fpna.closures.get(projectId, id))
  const [reopening, setReopening] = useState(false)
  const [reason, setReason] = useState('')
  return (
    <QueryBoundary query={q} what="Close" operations={['rc4GetClosure']}>
      {(c) => {
        const start = c.month
        const end = `${c.month.slice(0, 7)}-31`
        const body: rc4.Rc4Reopen = { expected_version: c.version, reason: reason.trim() }
        return (
          <Panel title={`${monthLabel(c.month)} close`} actions={<StatusBadge status={c.status} />}>
            {c.blockers.length > 0 ? (
              <div role="alert" className="rounded-control bg-danger-soft px-3 py-2">
                <p className="text-body font-medium text-danger">
                  Cannot close yet. {c.blockers.length} blocker(s):
                </p>
                <ul className="mt-1 list-disc pl-5 text-body">
                  {c.blockers.map((b) => (
                    <li key={b}>
                      {prose(b)} —{' '}
                      <Link className="text-brand hover:underline" to={blockerRoute(b)}>
                        fix it here
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-body text-success">No blockers.</p>
            )}
            <div className="mt-3">
              <DataTable
                embedded
                rowKey={(k) => `${k.kind}${k.month}`}
                rows={c.checks}
                emptyMessage="No checks were returned."
                columns={[
                  { id: 'k', header: 'Check', render: (k) => k.kind },
                  { id: 'e', header: 'Expected', render: (k) => <Money value={k.expected} /> },
                  { id: 'o', header: 'Observed', render: (k) => <Money value={k.observed} /> },
                  {
                    id: 'v',
                    header: 'Variance',
                    render: (k) => <Money value={k.variance} strong />,
                  },
                  { id: 'x', header: 'Open exceptions', render: (k) => k.exception_count },
                  { id: 'n', header: 'Why', render: (k) => prose(k.explanation) },
                ]}
              />
            </div>
            <div className="mt-3">
              <h3 className="text-label font-medium">Exceptions this month</h3>
              <ExceptionPanel kind="bank" start={start} end={end} />
              <ExceptionPanel kind="budget" start={start} end={end} />
              <ExceptionPanel kind="forecast" start={start} end={end} />
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <DecisionBar
                record={{
                  id: c.id,
                  version: c.version,
                  status: c.status,
                  approval_id: c.approval_id,
                  actions: c.actions,
                }}
                noun="month close"
                permission="fpna_close:act"
                run={(key, b) => fpna.closures.act(projectId, key, c.id, b)}
                onDone={() => {
                  q.reload()
                  onChanged()
                }}
              />
              {c.status === 'closed' && !c.reopen_pending && (
                <Button
                  size="sm"
                  variant="danger"
                  disabled={!can('fpna_close:reopen')}
                  onClick={() => setReopening(true)}
                >
                  Request reopening
                </Button>
              )}
            </div>
            <p className="mt-2 text-caption text-foreground-muted">
              {c.snapshot_id
                ? 'An immutable snapshot of this month is stored and visible in the audit trail.'
                : 'A snapshot is stored when the close is approved.'}
            </p>
            {reopening && (
              <ActionDialog
                title="Request reopening"
                subtitle="The month stays locked until a different person approves."
                intent={`reopen:${c.id}`}
                body={body}
                run={(key) => fpna.closures.reopen(projectId, key, c.id, body)}
                canConfirm={reason.trim().length >= 3}
                danger
                onClose={() => setReopening(false)}
                onDone={() => {
                  setReopening(false)
                  q.reload()
                  onChanged()
                }}
              >
                <FormField label="Reason" required>
                  <Textarea
                    maxLength={1000}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </FormField>
              </ActionDialog>
            )}
          </Panel>
        )
      }}
    </QueryBoundary>
  )
}
