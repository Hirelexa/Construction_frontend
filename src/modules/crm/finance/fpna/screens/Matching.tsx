import { useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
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
import { errorMessage } from '@shared/api/client'
import { IntentKeys, fpna, fromPaise, moneyInput, toPaise, type rc4 } from '@shared/api/planning'
import { QueryBoundary, displayMoney } from '@shared/planning'
import { useRc2Query } from '../fpnaQuery'
import { useFpna } from '../fpnaState'
import { LookupField } from '../LookupField'
import ExceptionPanel from '../ExceptionPanel'
import { usePagedList } from '../usePagedList'
import { DecisionBar, LoadMore, Money, Panel, StatusBadge } from '../ui'
import ActionDialog from '../../spcf/ActionDialog'
import { label } from '../format'
import { HeldBy, HistoryDrawer, OwnershipActions, ReassignDialog } from './MatchOwnership'

const addDays = (iso: string, n: number) =>
  new Date(new Date(`${iso}T00:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10)

/**
 * S15 Bank reconciliation. A bank row can be matched to one or several ERP records (a split), each
 * for part of its remaining amount; approval clears only the matched portions, exactly once. An
 * undo is a reviewed compensating reversal, never a deletion. The statement import of the existing
 * reconciliation screen is unchanged and still the way rows arrive.
 *
 * RC5: accounts payable opens this screen with `?account=<bank account>&cash=<cash id>&return=<AP path>` for a supplier
 * settlement's cash record; matching, approval and reversal stay here, and the link back returns to the same AP obligation.
 */
export default function Matching() {
  const { projectId, today } = useFpna()
  const [params] = useSearchParams()
  const back = params.get('return')
  const fromAp = back && back.startsWith('/crm/finance/ap/') ? back : null
  const cashFromAp = fromAp ? params.get('cash') : null
  const [chosen, setChosen] = useState(() => params.get('account') ?? '')
  // With a single bank account there is nothing to choose: it is used straight away.
  const accounts = useRc2Query(`fpna-bank-accounts:${projectId}`, () =>
    fpna.lookups(projectId, { kind: 'bank_account', limit: 5 }),
  )
  const only =
    accounts.status === 'ready' && accounts.data.items.length === 1 ? accounts.data.items[0].id : ''
  const account = chosen || only
  const [from, setFrom] = useState(addDays(today, -90))
  const [to, setTo] = useState(today)
  const [row, setRow] = useState<rc4.Rc4BankRow | null>(null)
  // The reversal dialog lives here, not in the table row, so reading the list again cannot close it before it says why.
  const [reversing, setReversing] = useState<rc4.Rc4Match | null>(null)
  // Likewise the correction dialog for a draft or returned match.
  const [editing, setEditing] = useState<rc4.Rc4Match | null>(null)
  // Ownership: who holds a draft, handing it to someone else (supervisors) and the history of the match.
  const [reassigning, setReassigning] = useState<rc4.Rc4Match | null>(null)
  const [history, setHistory] = useState<rc4.Rc4Match | null>(null)
  const valid = Boolean(account) && to >= from
  const rows = usePagedList(
    `fpna-bank:${projectId}:${account}:${from}:${to}`,
    (cursor) =>
      fpna.bank.rows(projectId, {
        start: from,
        end: to,
        account_id: account,
        unmatched_only: true,
        limit: 50,
        cursor,
      }),
    valid,
  )
  const matches = usePagedList(
    `fpna-matches:${projectId}:${account}:${from}:${to}`,
    (cursor) =>
      fpna.bank.matches(projectId, {
        start: from,
        end: to,
        account_id: account,
        limit: 50,
        cursor,
      }),
    valid,
  )
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="grid gap-3 sm:grid-cols-3">
          <LookupField
            kind="bank_account"
            label="Bank account"
            required
            value={account}
            onChange={(id) => {
              setChosen(id)
              setRow(null)
            }}
          />
          <FormField label="From">
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </FormField>
          <FormField label="To">
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </FormField>
        </div>
        <p className="mt-2 text-caption text-foreground-muted">
          Statements are imported on the{' '}
          <Link className="text-brand hover:underline" to="/crm/finance/reconciliation">
            existing reconciliation screen
          </Link>
          ; this screen matches those rows to ERP records.
        </p>
        {fromAp && (
          <p role="note" className="mt-2 rounded-control bg-info-soft px-3 py-2 text-caption">
            Opened from accounts payable{cashFromAp ? ` for cash record ${cashFromAp.slice(0, 8)}` : ''}. Matching and
            approval happen here; the supplier balance updates once the match is approved.{' '}
            <Link className="text-brand hover:underline" to={fromAp}>
              Back to accounts payable
            </Link>
          </p>
        )}
      </Card>
      {!valid ? (
        <p className="text-body text-foreground-muted">
          Choose a bank account to see its unmatched rows.
        </p>
      ) : (
        <>
          <Panel title="Unmatched bank rows">
            <QueryBoundary
              query={rows.query}
              what="Bank rows"
              operations={['rc4ListBankRows']}
              isEmpty={(d) => d.items.length === 0}
              emptyTitle="Every row in this range is matched"
            >
              {() => (
                <>
                  <DataTable
                    embedded
                    rowKey={(r) => r.id}
                    rows={rows.items}
                    columns={[
                      { id: 'd', header: 'Date', render: (r) => r.on },
                      {
                        id: 'k',
                        header: 'Direction',
                        render: (r) => (r.direction === 'in' ? 'Money in' : 'Money out'),
                      },
                      { id: 'a', header: 'Amount', render: (r) => <Money value={r.amount} /> },
                      {
                        id: 'u',
                        header: 'Still unmatched',
                        render: (r) => <Money value={r.unmatched} strong />,
                      },
                      { id: 'r', header: 'Reference', render: (r) => r.masked_reference },
                      {
                        id: 'x',
                        header: 'Action',
                        render: (r) => (
                          <Button size="sm" onClick={() => setRow(r)}>
                            Match
                          </Button>
                        ),
                      },
                    ]}
                  />
                  <LoadMore list={rows} />
                </>
              )}
            </QueryBoundary>
          </Panel>
          {row && (
            <MatchBuilder
              key={row.id}
              row={row}
              onClose={() => setRow(null)}
              onDone={() => {
                setRow(null)
                rows.reload()
                matches.reload()
              }}
            />
          )}
          <Panel title="Matches">
            <QueryBoundary
              query={matches.query}
              what="Matches"
              operations={['rc4ListMatches']}
              isEmpty={(d) => d.items.length === 0}
              emptyTitle="No matches in this range"
            >
              {() => (
                <>
                  <DataTable
                    embedded
                    rowKey={(m) => m.id}
                    rows={matches.items}
                    columns={[
                      {
                        id: 'a',
                        header: 'Allocated',
                        render: (m) => (
                          <Money
                            value={fromPaise(
                              m.data.allocations.reduce((a, p) => a + toPaise(p.amount), 0n),
                            )}
                          />
                        ),
                      },
                      { id: 'n', header: 'Parts', render: (m) => m.data.allocations.length },
                      {
                        id: 'r',
                        header: 'Reason',
                        render: (m) =>
                          m.data.reversal_of ? `Reversal: ${m.data.reason}` : m.data.reason,
                      },
                      {
                        id: 's',
                        header: 'Status',
                        render: (m) => <StatusBadge status={m.status} />,
                      },
                      {
                        id: 'd',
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
                            noun="match"
                            permission="fpna_bank:act"
                            submitPermission="fpna_bank:submit"
                            run={(key, body) => fpna.bank.act(projectId, key, m.id, body)}
                            onDone={matches.reload}
                          />
                        ),
                      },
                      {
                        id: 'v',
                        header: 'Undo',
                        render: (m) =>
                          (m.status === 'approved' || m.status === 'active') &&
                          !m.data.reversal_of ? (
                            <ReverseButton onOpen={() => setReversing(m)} />
                          ) : (
                            '—'
                          ),
                      },
                      {
                        id: 'o',
                        header: 'Held by',
                        render: (m) => <HeldBy match={m} />,
                      },
                      {
                        id: 'w',
                        header: 'Ownership',
                        render: (m) => (
                          <OwnershipActions
                            match={m}
                            onEdit={() => setEditing(m)}
                            onReassign={() => setReassigning(m)}
                            onHistory={() => setHistory(m)}
                          />
                        ),
                      },
                    ]}
                  />
                  <LoadMore list={matches} />
                </>
              )}
            </QueryBoundary>
          </Panel>
          <Panel title="Bank exceptions">
            <ExceptionPanel kind="bank" start={from} end={to} />
          </Panel>
        </>
      )}
      {editing && (
        <EditMatchDialog
          match={editing}
          onClose={() => setEditing(null)}
          onDone={() => {
            setEditing(null)
            matches.reload()
          }}
        />
      )}
      {reassigning && (
        <ReassignDialog
          match={reassigning}
          onClose={() => setReassigning(null)}
          onDone={() => {
            setReassigning(null)
            matches.reload()
          }}
        />
      )}
      {history && <HistoryDrawer match={history} onClose={() => setHistory(null)} />}
      {reversing && (
        <ReverseDialog
          match={reversing}
          account={account}
          range={{ start: from, end: to }}
          onClose={() => setReversing(null)}
          onDone={() => {
            setReversing(null)
            matches.reload()
          }}
        />
      )}
    </div>
  )
}

function MatchBuilder({
  row,
  onClose,
  onDone,
}: {
  row: rc4.Rc4BankRow
  onClose: () => void
  onDone: () => void
}) {
  const { projectId } = useFpna()
  const toast = useToast()
  const keys = useRef(new IntentKeys())
  const [alloc, setAlloc] = useState<Record<string, string>>({})
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const cash = usePagedList(`fpna-match-cash:${projectId}:${row.id}`, (cursor) =>
    fpna.cash.list(projectId, {
      start: addDays(row.on, -45),
      end: addDays(row.on, 45),
      scope: 'project',
      direction: row.direction,
      limit: 50,
      cursor,
    }),
  )
  const open = cash.items.filter(
    (c) => c.stage !== 'cleared' && c.stage !== 'reversed' && toPaise(c.remaining) > 0n,
  )
  const parts = open
    .map((c) => ({ c, amt: moneyInput(alloc[c.id] ?? '') }))
    .filter((p) => p.amt && toPaise(p.amt) > 0n)
  const total = parts.reduce((a, p) => a + toPaise(p.amt as string), 0n)
  const problems = [
    parts.length === 0 && 'Enter an amount against at least one record.',
    total > toPaise(row.unmatched) &&
      `The parts add up to more than the ${displayMoney(row.unmatched)} still unmatched on this bank row.`,
    parts.some((p) => toPaise(p.amt as string) > toPaise(p.c.remaining)) &&
      'A part is more than that record still has remaining.',
    reason.trim().length < 3 && 'Give the reason.',
  ].filter(Boolean) as string[]
  const save = async () => {
    if (problems.length) return
    setBusy(true)
    setError(null)
    try {
      // The version a part must quote is the cash entry's own, which changes whenever it is
      // rebuilt or matched: read it now rather than trusting the list that was loaded earlier.
      const states = await Promise.all(parts.map((p) => fpna.setup.cashState(projectId, p.c.id)))
      const short = parts.findIndex(
        (p, n) => toPaise(p.amt as string) > toPaise(states[n].remaining),
      )
      if (short >= 0) {
        setError(
          `${parts[short].c.source.reference} now has only ${displayMoney(states[short].remaining)} left to match. Reload the records and try again.`,
        )
        setBusy(false)
        return
      }
      const body: rc4.Rc4MatchInput = {
        bank_row_id: row.id,
        bank_version: row.version,
        allocations: parts.map((p, n) => ({
          cash_id: p.c.id,
          version: states[n].version,
          amount: p.amt as string,
        })),
        reason: reason.trim(),
      }
      await fpna.bank.propose(projectId, keys.current.keyFor('match', body), body)
      toast('Match proposed. Nothing is cleared until it is approved.')
      onDone()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Panel
      title={`Match ${displayMoney(row.unmatched)} from ${row.on}`}
      actions={
        <Button size="sm" onClick={onClose}>
          Close
        </Button>
      }
    >
      <QueryBoundary
        query={cash.query}
        what="ERP records"
        operations={['rc4ListCash']}
        isEmpty={() => open.length === 0}
        emptyTitle="No open ERP records near this date"
        emptyHint="Record the invoice, bill or receipt at its source first."
      >
        {() => (
          <>
            <DataTable
              embedded
              rowKey={(c) => c.id}
              rows={open}
              columns={[
                {
                  id: 's',
                  header: 'Record',
                  render: (c) => `${label(c.source.module)} · ${c.source.reference}`,
                },
                { id: 'g', header: 'Stage', render: (c) => <Badge>{label(c.stage)}</Badge> },
                { id: 'd', header: 'Due', render: (c) => c.due_on ?? '—' },
                { id: 'r', header: 'Remaining', render: (c) => <Money value={c.remaining} /> },
                {
                  id: 'a',
                  header: 'Match (₹)',
                  render: (c) => (
                    <Input
                      aria-label={`Amount for ${c.source.reference}`}
                      inputMode="decimal"
                      value={alloc[c.id] ?? ''}
                      onChange={(e) => setAlloc({ ...alloc, [c.id]: e.target.value.trim() })}
                    />
                  ),
                },
              ]}
            />
            <LoadMore list={cash} />
          </>
        )}
      </QueryBoundary>
      <p className="mt-2 text-body">
        Matched {displayMoney(fromPaise(total))} of {displayMoney(row.unmatched)};{' '}
        {displayMoney(fromPaise(toPaise(row.unmatched) - total))} stays unmatched.
      </p>
      <FormField label="Reason" required>
        <Textarea maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
      {error && (
        <p role="alert" className="mt-2 text-danger">
          {error}
        </p>
      )}
      {problems[0] && <p className="mt-2 text-caption text-foreground-muted">{problems[0]}</p>}
      <div className="mt-3">
        <Button variant="primary" disabled={busy || problems.length > 0} onClick={save}>
          {busy ? 'Proposing…' : 'Propose match'}
        </Button>
      </div>
    </Panel>
  )
}

function ReverseButton({ onOpen }: { onOpen: () => void }) {
  return (
    <Button size="sm" variant="danger" onClick={onOpen}>
      Reverse
    </Button>
  )
}

function ReverseDialog({
  match,
  account,
  range,
  onClose,
  onDone,
}: {
  match: rc4.Rc4Match
  account: string
  range: { start: string; end: string }
  onClose: () => void
  onDone: () => void
}) {
  const { projectId } = useFpna()
  const [reason, setReason] = useState('')
  const body: rc4.Rc4MatchInput = { ...match.data, reversal_of: match.id, reason: reason.trim() }
  // The proposal must quote the versions as they are now: the bank row and each cash entry changed when the match was
  // approved. They are read just before sending, never taken from the match as it was proposed.
  const run = async (key: string) => {
    const [states, rows] = await Promise.all([
      Promise.all(match.data.allocations.map((a) => fpna.setup.cashState(projectId, a.cash_id))),
      fpna.bank.rows(projectId, { ...range, account_id: account, limit: 100 }),
    ])
    const row = rows.items.find((r) => r.id === match.data.bank_row_id)
    if (!row)
      throw new Error('The bank row is outside the dates shown. Widen the dates and try again.')
    return fpna.bank.propose(projectId, key, {
      ...body,
      bank_version: row.version,
      allocations: match.data.allocations.map((a, i) => ({ ...a, version: states[i].version })),
    })
  }
  return (
    <ActionDialog
      title="Reverse this match"
      subtitle="A compensating entry restores the unmatched balance; the original stays in the audit trail."
      intent={`rev:${match.id}`}
      body={body}
      run={run}
      canConfirm={reason.trim().length >= 3}
      danger
      onClose={onClose}
      onDone={onDone}
    >
      <FormField label="Reason" required>
        <Textarea maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
    </ActionDialog>
  )
}

/**
 * Correct a draft or returned match (RC4.3): change the amounts of its parts, with a reason. The server accepts it
 * only from someone who may prepare matches, only while the match is a draft or returned, and only at the version
 * shown (a stale version is refused); sending it again for approval is a separate step.
 */
function EditMatchDialog({
  match,
  onClose,
  onDone,
}: {
  match: rc4.Rc4Match
  onClose: () => void
  onDone: () => void
}) {
  const { projectId } = useFpna()
  const [parts, setParts] = useState(match.data.allocations.map((a) => ({ ...a })))
  const [reason, setReason] = useState('')
  const valid = parts.every((p) => moneyInput(p.amount) !== null) && reason.trim().length >= 3
  const body = {
    expected_version: match.version,
    reason: reason.trim(),
    allocations: parts.map((p) => ({ ...p, amount: moneyInput(p.amount) ?? p.amount })),
  }
  // Each part quotes its cash entry's current version, read just before sending.
  const run = async (key: string) => {
    const states = await Promise.all(parts.map((p) => fpna.setup.cashState(projectId, p.cash_id)))
    return fpna.bank.update(projectId, key, match.id, {
      ...body,
      allocations: body.allocations.map((a, i) => ({ ...a, version: states[i].version })),
    })
  }
  return (
    <ActionDialog
      title="Correct this match"
      subtitle={`It is ${match.status === 'returned' ? 'returned to you' : 'still a draft'}; sending it again for approval is a separate step.`}
      intent={`edit-match-${match.id}`}
      body={body}
      canConfirm={valid}
      confirmLabel="Save the correction"
      run={run}
      onClose={onClose}
      onDone={onDone}
    >
      {parts.map((p, i) => (
        <FormField key={p.cash_id} label={`Amount of part ${i + 1} (₹)`} required>
          <Input
            inputMode="decimal"
            value={p.amount}
            onChange={(e) =>
              setParts(parts.map((x, j) => (j === i ? { ...x, amount: e.target.value.trim() } : x)))
            }
          />
        </FormField>
      ))}
      <FormField label="Reason for the correction" required>
        <Textarea maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
    </ActionDialog>
  )
}
