import { useState } from 'react'
import { Landmark, Link2, RefreshCw, Unlink, Upload } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  Drawer,
  EmptyState,
  FileDrop,
  FormField,
  Input,
  Modal,
  PageHeader,
  ProgressBar,
  Segmented,
  useToast,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { cn } from '@shared/utils/cn'
import { fmtDay, inr, inrSigned } from '@shared/utils/format'
import {
  createBankAccount,
  loadBankAccounts,
  loadReconciliation,
  MAX_STATEMENT_BYTES,
  periodAction,
  reconAction,
  uploadStatement,
  type BookItem,
  type ReconTab,
  type StatementLine,
  type StatementReport,
} from './api'
import { useFinance } from './useFinance'

const amountClass = (n: number) => (n < 0 ? 'text-danger' : 'text-success')
const SELECT = 'h-[38px] rounded-control border border-line-input bg-surface px-3 text-input'
const thisMonth = () => new Date().toISOString().slice(0, 7)
const monthTitle = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })

function BankCard({ line }: { line: StatementLine }) {
  return (
    <div className="rounded-control border border-line bg-surface px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-subheading">{line.description}</div>
          <div className="text-caption text-foreground-muted">
            {fmtDay(line.date)} · {line.amount < 0 ? 'debit' : 'credit'}
            {line.reference ? ` · ${line.reference}` : ''}
          </div>
        </div>
        <div className={cn('shrink-0 text-subheading', amountClass(line.amount))}>
          {inrSigned(line.amount)}
        </div>
      </div>
    </div>
  )
}

const Empty = ({ text }: { text: string }) => (
  <div className="rounded-control border border-line bg-canvas px-4 py-3 text-body text-foreground-muted">
    {text}
  </div>
)

function Problem({ message }: { message: string }) {
  return (
    <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger">
      {message}
    </p>
  )
}

export default function ReconciliationPage() {
  const { projectId } = useFinance()
  const canManage = useCan('finance:manage')
  const [rev, setRev] = useState(0)
  const [addOpen, setAddOpen] = useState(false)
  const accounts = useAsync(`recon-accounts:${projectId}:${rev}`, () => loadBankAccounts(projectId))
  const header = (
    <PageHeader
      eyebrow="Finance"
      title="Reconciliation"
      subtitle="Line up the bank statement with our books, explain every difference, then close the month."
      actions={
        canManage && (
          <Button onClick={() => setAddOpen(true)}>
            <Landmark size={13} className="mr-2" /> Add bank account
          </Button>
        )
      }
    />
  )
  const list = (accounts.data ?? []).filter((a) => a.isActive)

  return (
    <div className="flex flex-col gap-4">
      {header}
      {accounts.error ? (
        <EmptyState title="Could not load accounts" description={errorMessage(accounts.error)} />
      ) : accounts.loading && !accounts.data ? (
        <Card>
          <p role="status" className="text-body text-foreground-muted">
            Loading bank accounts…
          </p>
        </Card>
      ) : list.length === 0 ? (
        <EmptyState
          title="No bank account yet"
          description={
            canManage
              ? 'Add the project bank account, then upload its statement to reconcile.'
              : 'Ask someone who manages finance to add the project bank account.'
          }
        />
      ) : (
        <Workspace key={projectId} projectId={projectId} accounts={list} />
      )}
      {addOpen && (
        <AccountDrawer
          projectId={projectId}
          onClose={() => setAddOpen(false)}
          onDone={() => setRev((n) => n + 1)}
        />
      )}
    </div>
  )
}

function Workspace({
  projectId,
  accounts,
}: {
  projectId: string
  accounts: { id: string; name: string; bank: string; last4: string }[]
}) {
  const toast = useToast()
  const canReconcile = useCan('finance:reconcile')
  const canClose = useCan('finance:close_period')
  const [accountId, setAccountId] = useState(accounts[0].id)
  const [month, setMonth] = useState(thisMonth())
  const [tab, setTab] = useState<ReconTab>('to_review')
  const [rev, setRev] = useState(0)
  const [upload, setUpload] = useState(false)
  const [reopen, setReopen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  const found = useAsync(`recon:${projectId}:${accountId}:${month}:${tab}:${rev}`, () =>
    loadReconciliation(projectId, accountId, `${month}-01`, tab),
  )
  const r = found.data
  const refresh = () => setRev((n) => n + 1)

  const run = async (work: () => Promise<string>) => {
    setBusy(true)
    setError(undefined)
    try {
      toast(await work())
      refresh()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  const act = (input: Parameters<typeof reconAction>[1], done: string) =>
    run(async () => {
      await reconAction(projectId, input)
      return done
    })
  const autoMatch = () =>
    run(async () => {
      const result = await reconAction(projectId, {
        action: 'auto_match',
        bankAccountId: accountId,
        month: `${month}-01`,
      })
      const found = result.confirmed + result.suggested
      return found
        ? `${result.confirmed} matched, ${result.suggested} suggested`
        : 'Nothing left to auto-match'
    })
  const close = () =>
    run(async () => {
      await periodAction(projectId, { action: 'close', accountId, month: `${month}-01` })
      return `${monthTitle(month)} closed`
    })

  const closed = r?.summary.status === 'closed'
  const s = r?.summary
  const matchedPct = s && s.totalLines > 0 ? Math.round((s.matchedLines / s.totalLines) * 100) : 0
  const bookOnly: BookItem[] = r && tab !== 'matched' ? [...r.uncleared, ...r.unpresented] : []

  return (
    <>
      <Card className="flex flex-wrap items-center gap-4">
        <span className="flex h-[40px] w-[40px] items-center justify-center rounded-control bg-pale text-brand">
          <Landmark size={18} />
        </span>
        <div className="flex min-w-[200px] flex-col gap-1">
          <select
            aria-label="Bank account"
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            className={SELECT}
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} · {a.bank} ••{a.last4}
              </option>
            ))}
          </select>
        </div>
        <label className="flex items-center gap-2 text-caption text-foreground-muted">
          Month
          <input
            type="month"
            aria-label="Month"
            value={month}
            max={thisMonth()}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
            className={SELECT}
          />
        </label>
        <div className="min-w-[220px] flex-1">
          <div className="flex justify-between text-caption">
            <span className="font-semibold">
              {s ? `${s.matchedLines} of ${s.totalLines} lines matched` : 'Loading…'}
            </span>
            <span className="text-foreground-muted">{matchedPct}%</span>
          </div>
          <ProgressBar value={matchedPct} className="mt-1" label="Matched lines" />
        </div>
        {canReconcile && (
          <>
            <Button disabled={closed} onClick={() => setUpload(true)}>
              <Upload size={13} className="mr-2" /> Upload statement
            </Button>
            <Button disabled={closed || busy} onClick={() => void autoMatch()}>
              <RefreshCw size={13} className="mr-2" /> Auto-match
            </Button>
          </>
        )}
      </Card>

      {found.error ? (
        <EmptyState title="Could not load the statement" description={errorMessage(found.error)} />
      ) : !r || !s ? (
        <Card>
          <p role="status" className="text-body text-foreground-muted">
            Loading reconciliation…
          </p>
        </Card>
      ) : (
        <>
          <Card>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-eyebrow uppercase text-foreground-muted">
                  Matching workspace · {monthTitle(month)}
                </div>
                <h2 className="text-heading">
                  {s.totalLines === 0
                    ? 'No statement uploaded'
                    : s.toReviewLines === 0
                      ? 'Everything is explained'
                      : `${s.toReviewLines} lines need you`}
                </h2>
              </div>
              <Segmented
                label="Filter lines"
                value={tab}
                onChange={setTab}
                options={[
                  { id: 'to_review', label: `To review · ${s.toReviewLines}` },
                  { id: 'matched', label: `Matched · ${s.matchedLines}` },
                  { id: 'all', label: `All · ${s.totalLines}` },
                ]}
              />
            </div>
            <div className="mt-4 hidden grid-cols-[1fr_36px_1fr_190px] gap-3 text-eyebrow uppercase text-foreground-muted lg:grid">
              <span>Bank statement</span>
              <span />
              <span>Our books</span>
              <span />
            </div>
            <ul className="mt-2 flex flex-col gap-3" aria-label="Reconciliation lines">
              {r.lines.map((l) => {
                const linked = l.state === 'matched' || l.suggestion !== null
                const label = l.matchedLabel ?? l.suggestion?.label
                return (
                  <li
                    key={l.id}
                    className="grid items-center gap-3 lg:grid-cols-[1fr_36px_1fr_190px]"
                  >
                    <BankCard line={l} />
                    <span
                      className={cn(
                        'hidden h-[30px] w-[30px] items-center justify-center justify-self-center rounded-full lg:flex',
                        linked ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger',
                      )}
                    >
                      {linked ? <Link2 size={14} /> : <Unlink size={14} />}
                    </span>
                    {linked ? (
                      <div className="rounded-control border border-line bg-surface px-4 py-3">
                        <div className="text-subheading">{label}</div>
                        {l.suggestion?.confidence != null && l.state !== 'matched' && (
                          <div className="text-caption text-foreground-muted">
                            Suggested · {l.suggestion.confidence}% sure
                          </div>
                        )}
                      </div>
                    ) : (
                      <Empty text="Nothing in the books for this line" />
                    )}
                    <div className="flex flex-wrap gap-2 lg:justify-end">
                      {l.state === 'matched' ? (
                        <>
                          <Badge tone="success">Matched</Badge>
                          {canReconcile && !closed && l.matchId && (
                            <Button
                              className="h-[32px] border-transparent px-[10px]"
                              disabled={busy}
                              onClick={() =>
                                void act(
                                  { action: 'unmatch', matchId: l.matchId as string },
                                  'Match removed',
                                )
                              }
                            >
                              Unmatch
                            </Button>
                          )}
                        </>
                      ) : l.suggestion ? (
                        canReconcile && (
                          <>
                            <Button
                              variant="primary"
                              className="h-[32px] px-[12px]"
                              disabled={closed || busy}
                              onClick={() =>
                                void act(
                                  {
                                    action: 'confirm',
                                    matchId: (l.suggestion as { matchId: string }).matchId,
                                  },
                                  'Match confirmed',
                                )
                              }
                            >
                              Match
                            </Button>
                            <Button
                              className="h-[32px] border-transparent px-[10px]"
                              disabled={closed || busy}
                              onClick={() =>
                                void act(
                                  {
                                    action: 'reject',
                                    matchId: (l.suggestion as { matchId: string }).matchId,
                                  },
                                  'Marked as not a match',
                                )
                              }
                            >
                              Not a match
                            </Button>
                          </>
                        )
                      ) : (
                        canReconcile && (
                          <Button
                            className="h-[32px] px-[12px]"
                            disabled={closed || busy}
                            onClick={() =>
                              void act(
                                {
                                  action: l.amount < 0 ? 'record_charges' : 'record_interest',
                                  lineId: l.id,
                                },
                                l.amount < 0 ? 'Recorded as bank charges' : 'Recorded as interest',
                              )
                            }
                          >
                            {l.amount < 0 ? 'Record as bank charges' : 'Record as interest'}
                          </Button>
                        )
                      )}
                    </div>
                  </li>
                )
              })}
              {bookOnly.map((k) => (
                <li
                  key={`${k.kind}-${k.id}`}
                  className="grid items-center gap-3 lg:grid-cols-[1fr_36px_1fr_190px]"
                >
                  <Empty text="Not on the statement yet" />
                  <span className="hidden h-[30px] w-[30px] items-center justify-center justify-self-center rounded-full bg-warning-soft text-warning lg:flex">
                    <Unlink size={14} />
                  </span>
                  <div className="rounded-control border border-line bg-surface px-4 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-subheading">{k.title}</div>
                        <div className="text-caption text-foreground-muted">
                          {fmtDay(k.date)}
                          {k.reference ? ` · ${k.reference}` : ''}
                        </div>
                      </div>
                      <div className={cn('text-subheading', amountClass(k.amount))}>
                        {inrSigned(k.kind === 'expense' ? -Math.abs(k.amount) : k.amount)}
                      </div>
                    </div>
                  </div>
                  <div className="lg:text-right">
                    <Badge tone="warning">
                      {k.kind === 'payment' ? 'Uncleared deposit' : 'Unpresented payment'}
                    </Badge>
                  </div>
                </li>
              ))}
              {r.lines.length === 0 && bookOnly.length === 0 && (
                <li className="py-8 text-center text-body text-foreground-muted">
                  {s.totalLines === 0
                    ? 'No statement lines for this month. Upload the statement to begin.'
                    : tab === 'matched'
                      ? 'No lines matched in this view yet.'
                      : 'Nothing to review.'}
                </li>
              )}
            </ul>
          </Card>

          <section
            className="rounded-card bg-navy p-5 text-white"
            aria-label="Reconciliation summary"
          >
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
              {[
                ['Our books', inr(s.bookBalance)],
                ['Uncleared deposits', inr(s.uncleared)],
                ['Unpresented payments', inr(s.unpresented)],
                ['Bank statement', inr(s.bankBalance)],
                ['Difference', inr(s.difference)],
              ].map(([label, value]) => (
                <div key={label}>
                  <div className="text-caption text-white/60">{label}</div>
                  <div className="text-subheading">{value}</div>
                </div>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-caption text-white/70">
                {closed
                  ? `${monthTitle(month)} is closed. Entries are locked.`
                  : s.canClose
                    ? 'Everything is explained. You can close the month.'
                    : 'Match or record every line and explain the difference to close the month.'}
              </p>
              <div className="flex items-center gap-3">
                <span
                  className={cn(
                    'rounded-full px-3 py-1 text-caption font-semibold',
                    s.explained ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger',
                  )}
                >
                  {s.explained ? 'Explained' : `Unexplained ${inr(s.difference)}`}
                </span>
                {canClose &&
                  (closed ? (
                    <button
                      type="button"
                      onClick={() => setReopen(true)}
                      className="h-[38px] rounded-control bg-white/15 px-4 text-button text-white"
                    >
                      Reopen {monthTitle(month)}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!s.canClose || busy}
                      onClick={() => void close()}
                      className="h-[38px] rounded-control bg-white/15 px-4 text-button text-white disabled:cursor-not-allowed disabled:opacity-60 enabled:bg-brand"
                    >
                      Close {monthTitle(month)}
                    </button>
                  ))}
              </div>
            </div>
          </section>
          {error && <Problem message={error} />}
        </>
      )}

      {upload && (
        <UploadModal
          projectId={projectId}
          accountId={accountId}
          onClose={() => setUpload(false)}
          onDone={(added) => {
            toast(`${added} statement lines added`)
            refresh()
          }}
        />
      )}
      {reopen && (
        <ReopenModal
          onClose={() => setReopen(false)}
          onReopen={async (reason) => {
            await periodAction(projectId, {
              action: 'reopen',
              accountId,
              month: `${month}-01`,
              reason,
            })
            toast(`${monthTitle(month)} reopened`)
            refresh()
          }}
        />
      )}
    </>
  )
}

function UploadModal({
  projectId,
  accountId,
  onClose,
  onDone,
}: {
  projectId: string
  accountId: string
  onClose: () => void
  onDone: (added: number) => void
}) {
  const [file, setFile] = useState<File>()
  const [report, setReport] = useState<StatementReport>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  const check = async (f: File) => {
    setFile(f)
    setReport(undefined)
    setError(undefined)
    if (f.size > MAX_STATEMENT_BYTES) return setError('The file is larger than 5 MB.')
    setBusy(true)
    try {
      setReport(await uploadStatement(projectId, accountId, f, true))
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  const add = async () => {
    if (!file) return
    setBusy(true)
    setError(undefined)
    try {
      const done = await uploadStatement(projectId, accountId, file, false)
      onDone(done.newLines)
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Upload bank statement"
      subtitle="A CSV file with date, description, debit or credit, and balance. Save a spreadsheet as CSV first."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!report?.ok || report.newLines === 0 || busy}
            onClick={() => void add()}
          >
            {report?.ok ? `Add ${report.newLines} lines` : 'Add lines'}
          </Button>
        </>
      }
    >
      <FileDrop
        multiple={false}
        accept=".csv,text/csv"
        label={file?.name ?? 'Drop the CSV here or click to choose'}
        onFiles={(f) => void check(f[0])}
      />
      {busy && (
        <p role="status" className="mt-3 text-caption text-foreground-muted">
          Checking…
        </p>
      )}
      {report && (
        <div className="mt-3 text-body">
          <p>
            {report.totalRows} rows read: {report.newLines} new, {report.duplicateLines} already on
            file.
          </p>
          {!report.ok && (
            <ul className="mt-2 flex flex-col gap-1 text-caption text-danger" aria-label="Problems">
              {report.errors.map((e) => (
                <li key={`${e.row}-${e.message}`}>
                  Row {e.row}: {e.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {error && (
        <div className="mt-3">
          <Problem message={error} />
        </div>
      )}
    </Modal>
  )
}

function ReopenModal({
  onClose,
  onReopen,
}: {
  onClose: () => void
  onReopen: (reason: string) => Promise<void>
}) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  return (
    <Modal
      open
      onClose={onClose}
      title="Reopen month"
      subtitle="Reopening unlocks the month's entries. The reason is kept in the audit log."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={reason.trim().length < 3 || busy}
            onClick={() => {
              setBusy(true)
              onReopen(reason).then(onClose, (e: unknown) => {
                setError(errorMessage(e))
                setBusy(false)
              })
            }}
          >
            Reopen
          </Button>
        </>
      }
    >
      <FormField label="Reason" required>
        <Input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
      </FormField>
      {error && (
        <div className="mt-3">
          <Problem message={error} />
        </div>
      )}
    </Modal>
  )
}

function AccountDrawer({
  projectId,
  onClose,
  onDone,
}: {
  projectId: string
  onClose: () => void
  onDone: () => void
}) {
  const [name, setName] = useState('')
  const [bank, setBank] = useState('')
  const [last4, setLast4] = useState('')
  const [type, setType] = useState<'current' | 'escrow' | 'savings'>('current')
  const [opening, setOpening] = useState('')
  const [openingDate, setOpeningDate] = useState(new Date().toISOString().slice(0, 10))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const valid =
    name.trim() !== '' &&
    bank.trim() !== '' &&
    /^\d{4}$/.test(last4) &&
    (opening.trim() === '' || /^-?\d+(\.\d{1,2})?$/.test(opening.trim()))

  const submit = async () => {
    setSaving(true)
    setError(undefined)
    try {
      await createBankAccount(projectId, {
        name,
        bank,
        last4,
        type,
        openingBalance: opening,
        openingDate,
      })
      onDone()
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title="Add bank account"
      subtitle="Only the last four digits are kept, never the account number."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!valid || saving} onClick={() => void submit()}>
            {saving ? 'Adding…' : 'Add account'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <FormField label="Name" required>
          <Input value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
        </FormField>
        <FormField label="Bank" required>
          <Input value={bank} maxLength={100} onChange={(e) => setBank(e.target.value)} />
        </FormField>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Last 4 digits" required>
            <Input
              inputMode="numeric"
              maxLength={4}
              value={last4}
              onChange={(e) => setLast4(e.target.value)}
            />
          </FormField>
          <FormField label="Type">
            <select
              aria-label="Account type"
              value={type}
              onChange={(e) => setType(e.target.value as typeof type)}
              className={cn(SELECT, 'w-full')}
            >
              <option value="current">Current</option>
              <option value="escrow">Escrow</option>
              <option value="savings">Savings</option>
            </select>
          </FormField>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Opening balance (₹)">
            <Input
              inputMode="decimal"
              value={opening}
              onChange={(e) => setOpening(e.target.value)}
            />
          </FormField>
          <FormField label="As of">
            <Input
              type="date"
              value={openingDate}
              onChange={(e) => setOpeningDate(e.target.value)}
            />
          </FormField>
        </div>
        {error && <Problem message={error} />}
      </div>
    </Drawer>
  )
}
