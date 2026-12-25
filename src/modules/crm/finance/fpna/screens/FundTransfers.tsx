import { useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import {
  Badge,
  type BadgeTone,
  Button,
  DataTable,
  Drawer,
  FormField,
  Input,
  Segmented,
  Textarea,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import {
  IntentKeys,
  fpna,
  moneyInput,
  planning,
  toPaise,
  type rc4,
  type rc4_2,
  type rc4_final_2,
} from '@shared/api/planning'
import { NamedSelect, PickerField, QueryBoundary, displayMoney, monthLabel } from '@shared/planning'
import { useProjects } from '@shared/project/project'
import { isBackendId } from '@shared/planning'
import { FileDrop } from '@shared/components'
import ActionDialog from '../../spcf/ActionDialog'
import { useRc2Query } from '../fpnaQuery'
import { useFpna } from '../fpnaState'
import { LookupField } from '../LookupField'
import { lookupOptions, useUserNames } from '../lookupApi'
import { usePagedList } from '../usePagedList'
import { prose } from '../humanize'
import { LoadMore, Money, Panel } from '../ui'
import {
  RECONCILIATION_WORDS,
  STATUS_WORDS,
  availableActions,
  inputProblems,
  legMatches,
  reversalState,
  transferKey,
  type TransferAction,
} from '../transferModel'

const TONE: Record<string, BadgeTone> = {
  draft: 'neutral',
  submitted: 'info',
  returned: 'warning',
  rejected: 'danger',
  cancelled: 'neutral',
  approved: 'info',
  recorded: 'success',
  reversed: 'neutral',
}
const RTONE: Record<string, BadgeTone> = {
  not_applicable: 'neutral',
  not_reconciled: 'warning',
  partially_reconciled: 'warning',
  reconciled: 'success',
  reversed: 'neutral',
}

/**
 * S26 Fund transfers between projects of this organization. A transfer moves money from one
 * project's bank account to another's: it is prepared by one person, decided by another, recorded
 * once the bank has really moved the money, and reconciled to the bank rows of both accounts. The
 * app never instructs a bank. A matched pair is left out of the organization view (the money did not
 * leave the organization) and stays visible in each project.
 */
export default function FundTransfers() {
  const { projectId, can } = useFpna()
  const projects = useProjects()
  const nameOf = (id: string) => projects.find((p) => p.id === id)?.name ?? 'Another project'
  const [search, setSearch] = useSearchParams()
  const open = search.get('transfer')
  const [direction, setDirection] = useState<'all' | 'outgoing' | 'incoming'>('all')
  const [status, setStatus] = useState('')
  const [creating, setCreating] = useState(false)
  const list = usePagedList(`fpna-transfers:${projectId}:${direction}:${status}`, (cursor) =>
    fpna.transfers.list(projectId, { direction, ...(status ? { status } : {}), limit: 20, cursor }),
  )
  const select = (id: string | null) =>
    setSearch(
      (p) => {
        const n = new URLSearchParams(p)
        if (id) n.set('transfer', id)
        else n.delete('transfer')
        return n
      },
      { replace: true },
    )
  return (
    <div className="flex flex-col gap-4">
      <Panel
        title="Transfers between projects"
        actions={
          can('fpna_fundtransfer:create') ? (
            <Button size="sm" variant="primary" onClick={() => setCreating(true)}>
              <Plus size={14} aria-hidden="true" /> New transfer
            </Button>
          ) : undefined
        }
      >
        <div className="mb-3 flex flex-wrap items-end gap-3">
          <Segmented
            label="Direction"
            options={[
              { id: 'all', label: 'All' },
              { id: 'outgoing', label: 'Sent from this project' },
              { id: 'incoming', label: 'Received by this project' },
            ]}
            value={direction}
            onChange={(d) => setDirection(d as typeof direction)}
          />
          <NamedSelect
            label="Status"
            options={Object.entries(STATUS_WORDS).map(([id, label]) => ({ id, label }))}
            placeholder="Any status"
            value={status}
            onChange={setStatus}
          />
        </div>
        <QueryBoundary
          query={list.query}
          what="Transfers"
          operations={['rc42ListTransfers']}
          isEmpty={(d) => d.items.length === 0}
          emptyTitle="No transfers"
          emptyHint="A transfer moves money between two projects of this organization."
        >
          {() => (
            <>
              <DataTable
                embedded
                rowKey={(t) => t.id}
                rows={list.items}
                columns={[
                  {
                    id: 'r',
                    header: 'Reference',
                    render: (t: rc4_2.Rc42Transfer) => (
                      <div className="min-w-[9rem]">
                        <button
                          className="text-left text-brand hover:underline"
                          onClick={() => select(t.id)}
                        >
                          {t.reference}
                        </button>
                        <div className="text-caption text-foreground-muted">
                          {nameOf(t.source_project_id)} → {nameOf(t.destination_project_id)}
                        </div>
                        <div className="mt-1 md:hidden">
                          <Badge tone={TONE[t.status] ?? 'neutral'}>
                            {STATUS_WORDS[t.status] ?? t.status}
                          </Badge>
                        </div>
                      </div>
                    ),
                  },
                  {
                    id: 'a',
                    header: 'Amount',
                    render: (t: rc4_2.Rc42Transfer) => <Money value={t.amount} strong />,
                  },
                  { id: 'd', header: 'Date', render: (t: rc4_2.Rc42Transfer) => t.transfer_date },
                  {
                    id: 's',
                    header: 'Status',
                    render: (t: rc4_2.Rc42Transfer) => (
                      <Badge tone={TONE[t.status] ?? 'neutral'}>
                        {STATUS_WORDS[t.status] ?? t.status}
                      </Badge>
                    ),
                  },
                  {
                    id: 'c',
                    header: 'Reconciliation',
                    render: (t: rc4_2.Rc42Transfer) => (
                      <Badge tone={RTONE[t.reconciliation_status] ?? 'neutral'}>
                        {RECONCILIATION_WORDS[t.reconciliation_status]}
                      </Badge>
                    ),
                  },
                ]}
              />
              <LoadMore list={list} />
            </>
          )}
        </QueryBoundary>
      </Panel>
      {creating && (
        <NewTransfer
          nameOf={nameOf}
          onClose={() => setCreating(false)}
          onDone={(id) => {
            setCreating(false)
            list.reload()
            select(id)
          }}
        />
      )}
      {open && (
        <TransferDrawer
          id={open}
          nameOf={nameOf}
          onClose={() => select(null)}
          onChanged={list.reload}
        />
      )}
    </div>
  )
}

function NewTransfer({
  nameOf,
  onClose,
  onDone,
}: {
  nameOf: (id: string) => string
  onClose: () => void
  onDone: (id: string) => void
}) {
  const { projectId, today } = useFpna()
  const projects = useProjects().filter((p) => p.id !== projectId && isBackendId(p.id))
  const keys = useRef(new IntentKeys())
  const [f, setF] = useState({
    destination: '',
    source_account: '',
    destination_account: '',
    amount: '',
    date: today,
    reference: '',
    reason: '',
    evidence_id: '',
    evidence_name: '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const amount = moneyInput(f.amount)
  const problems = inputProblems({ ...f, amount: amount && toPaise(amount) > 0n ? amount : null })
  const input: rc4_2.Rc42TransferInput | null =
    problems.length === 0
      ? {
          destination_project_id: f.destination,
          source_account_id: f.source_account,
          destination_account_id: f.destination_account,
          amount: amount as string,
          currency: 'INR',
          transfer_date: f.date,
          reference: f.reference.trim(),
          reason: f.reason.trim(),
          ...(f.evidence_id ? { evidence_id: f.evidence_id } : {}),
        }
      : null
  // The server checks the draft as it is typed: issues, the two cash effects, locked months, organization net.
  const preview = useRc2Query(
    `fpna-transfer-preview:${projectId}:${JSON.stringify(input)}`,
    () => fpna.transfers.preview(projectId, crypto.randomUUID(), input as rc4_2.Rc42TransferInput),
    input !== null,
  )
  const blocking = preview.status === 'ready' && preview.data.issues.some((i) => i.blocking)
  const save = async () => {
    if (!input) return
    setBusy(true)
    setError(null)
    try {
      const t = await fpna.transfers.create(projectId, keys.current.keyFor('create', input), input)
      onDone(t.id)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  const upload = async (file: File) => {
    try {
      const d = await planning.upload(
        projectId,
        keys.current.keyFor('upload', { n: file.name, s: file.size }),
        'transfer_evidence',
        file,
      )
      setF((x) => ({ ...x, evidence_id: d.document_id, evidence_name: file.name }))
    } catch (e) {
      setError(errorMessage(e))
    }
  }
  return (
    <Panel title="New transfer">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <FormField label="Destination project" required>
          <NamedSelect
            options={projects.map((p) => ({ id: p.id, label: p.name }))}
            placeholder="Choose a project"
            value={f.destination}
            onChange={(id) => setF({ ...f, destination: id, destination_account: '' })}
          />
        </FormField>
        <LookupField
          kind="bank_account"
          label="From account (this project)"
          required
          value={f.source_account}
          onChange={(id) => setF({ ...f, source_account: id })}
        />
        {f.destination ? (
          <PickerField
            key={f.destination}
            label={`To account (${nameOf(f.destination)})`}
            required
            value={f.destination_account}
            onChange={(id) => setF({ ...f, destination_account: id })}
            load={lookupOptions(f.destination, 'bank_account')}
            placeholder="Search bank account"
          />
        ) : (
          <FormField label="To account">
            <p className="text-caption text-foreground-muted">
              Choose the destination project first.
            </p>
          </FormField>
        )}
        <FormField label="Amount (₹)" required>
          <Input
            inputMode="decimal"
            value={f.amount}
            onChange={(e) => setF({ ...f, amount: e.target.value.trim() })}
          />
        </FormField>
        <FormField label="Transfer date" required>
          <Input
            type="date"
            value={f.date}
            onChange={(e) => setF({ ...f, date: e.target.value })}
          />
        </FormField>
        <FormField label="Reference" required>
          <Input
            value={f.reference}
            maxLength={100}
            onChange={(e) => setF({ ...f, reference: e.target.value })}
          />
        </FormField>
      </div>
      <FormField label="Purpose and reason" required>
        <Textarea
          maxLength={1000}
          value={f.reason}
          onChange={(e) => setF({ ...f, reason: e.target.value })}
        />
      </FormField>
      <div className="mt-2">
        <FileDrop
          multiple={false}
          accept="application/pdf,image/png,image/jpeg"
          label="Supporting evidence (optional)"
          onFiles={(fs) => fs[0] && void upload(fs[0])}
        />
        {f.evidence_name && (
          <p className="text-caption text-foreground-muted">{f.evidence_name} attached</p>
        )}
      </div>
      {preview.status === 'ready' && (
        <div
          className="mt-3 rounded-card border border-line p-3"
          aria-label="What the server says about this draft"
        >
          {preview.data.issues.length > 0 && (
            <ul className="mb-2 list-disc pl-5 text-caption">
              {preview.data.issues.map((i) => (
                <li key={i.code} className={i.blocking ? 'text-danger' : 'text-warning'}>
                  {prose(i.message)} {i.blocking ? '(blocks saving)' : ''}
                </li>
              ))}
            </ul>
          )}
          <DataTable
            embedded
            rowKey={(i) => `${i.project_id}${i.direction}`}
            rows={preview.data.impact}
            columns={[
              { id: 'p', header: 'Project', render: (i: rc4_2.Rc42Impact) => nameOf(i.project_id) },
              {
                id: 'd',
                header: 'Effect',
                render: (i: rc4_2.Rc42Impact) => (i.direction === 'out' ? 'Cash out' : 'Cash in'),
              },
              {
                id: 'a',
                header: 'Amount',
                render: (i: rc4_2.Rc42Impact) => <Money value={i.amount} />,
              },
              { id: 'm', header: 'Month', render: (i: rc4_2.Rc42Impact) => monthLabel(i.month) },
              {
                id: 'l',
                header: 'Month closed?',
                render: (i: rc4_2.Rc42Impact) =>
                  i.period_locked ? <Badge tone="danger">Locked</Badge> : 'Open',
              },
            ]}
          />
          <p className="mt-2 text-caption text-foreground-muted">
            Net effect on the organization: <Money value={preview.data.organization_net} /> (a
            transfer inside the organization adds nothing).
          </p>
        </div>
      )}
      {preview.status === 'error' && (
        <p role="alert" className="mt-2 text-danger">
          {errorMessage(preview.error)}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-danger">
          {error}
        </p>
      )}
      {problems[0] && <p className="mt-2 text-caption text-foreground-muted">{problems[0]}</p>}
      <div className="mt-3 flex flex-wrap gap-3">
        <Button
          variant="primary"
          disabled={busy || !input || preview.status !== 'ready' || blocking}
          onClick={save}
        >
          {busy ? 'Saving…' : 'Save as draft'}
        </Button>
        <Button onClick={onClose}>Cancel</Button>
      </div>
      <p className="mt-2 text-caption text-foreground-muted">
        A draft moves no money and sends nothing to a bank. It is submitted, approved by someone
        else, and recorded only after the bank has really moved the money.
      </p>
    </Panel>
  )
}

function TransferDrawer({
  id,
  nameOf,
  onClose,
  onChanged,
}: {
  id: string
  nameOf: (id: string) => string
  onClose: () => void
  onChanged: () => void
}) {
  const { projectId, can } = useFpna()
  const userName = useUserNames()
  const q = useRc2Query(`fpna-transfer:${projectId}:${id}`, () => fpna.transfers.get(projectId, id))
  const history = useRc2Query(`fpna-transfer-history:${projectId}:${id}`, () =>
    fpna.transfers.history(projectId, id),
  )
  const [dlg, setDlg] = useState<TransferAction | null>(null)
  const [reason, setReason] = useState('')
  const [rec, setRec] = useState({ executed_on: '', external_reference: '' })
  const done = () => {
    setDlg(null)
    setReason('')
    q.reload()
    history.reload()
    onChanged()
  }
  const reasonOk = reason.trim().length >= 3
  return (
    <Drawer open title="Transfer" subtitle={id.slice(0, 8)} onClose={onClose}>
      <QueryBoundary query={q} what="Transfer" operations={['rc42GetTransfer']}>
        {(t) => {
          const actions = availableActions(t, can, projectId)
          const decidedElsewhere =
            t.status === 'submitted' &&
            can('fpna_fundtransfer:act') &&
            t.source_project_id !== projectId
          const decide = (
            action: 'submit' | 'cancel' | 'approve' | 'return' | 'reject',
          ): rc4.Rc4Decision => ({
            expected_version: t.version,
            action,
            reason: reason.trim(),
            ...(t.approval_id && action !== 'submit' && action !== 'cancel'
              ? { approval_id: t.approval_id }
              : {}),
          })
          return (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={TONE[t.status] ?? 'neutral'}>
                  {STATUS_WORDS[t.status] ?? t.status}
                </Badge>
                <Badge tone={RTONE[t.reconciliation_status] ?? 'neutral'}>
                  {RECONCILIATION_WORDS[t.reconciliation_status]}
                </Badge>
                {t.reconciliation_status === 'reconciled' && (
                  <span className="text-caption text-foreground-muted">
                    Both legs are matched: the organization view leaves this transfer out.
                  </span>
                )}
              </div>
              <dl className="grid grid-cols-2 gap-3 text-body">
                {(
                  [
                    ['Reference', t.reference],
                    ['Amount', displayMoney(t.amount)],
                    ['From', nameOf(t.source_project_id)],
                    ['To', nameOf(t.destination_project_id)],
                    ['Transfer date', t.transfer_date],
                    ['Executed on', t.executed_on ?? '—'],
                    ['Bank reference', t.external_reference ?? '—'],
                    ['Prepared by', userName(t.created_by)],
                    ['Approved by', t.approved_by ? userName(t.approved_by) : '—'],
                    ['Recorded by', t.recorded_by ? userName(t.recorded_by) : '—'],
                  ] as const
                ).map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-caption text-foreground-muted">{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="text-body">{t.reason}</p>
              {t.reversal_reason && (
                <p className="text-body text-danger">Reversed: {t.reversal_reason}</p>
              )}
              <p className="text-body">
                <span className="font-medium">Transfer reversal:</span> {reversalState(t)}
              </p>
              <h3 className="text-label font-medium">The two sides</h3>
              <p className="text-caption text-foreground-muted">
                Measured by this transfer's own legs ({transferKey(t)}) only, so other transfers
                between the same projects are never mixed in.
              </p>
              <DataTable
                embedded
                rowKey={(l) => l.leg}
                rows={t.legs}
                emptyMessage="The cash legs are planned when the transfer is approved."
                columns={[
                  {
                    id: 'l',
                    header: 'Side',
                    render: (l: rc4_2.Rc42Leg) => (l.leg === 'source' ? 'Source' : 'Destination'),
                  },
                  {
                    id: 'p',
                    header: 'Project',
                    render: (l: rc4_2.Rc42Leg) => nameOf(l.project_id),
                  },
                  {
                    id: 'd',
                    header: 'Cash',
                    render: (l: rc4_2.Rc42Leg) => (l.direction === 'out' ? 'Out' : 'In'),
                  },
                  {
                    id: 'a',
                    header: 'Amount',
                    render: (l: rc4_2.Rc42Leg) => <Money value={l.amount} />,
                  },
                  {
                    id: 'm',
                    header: 'Matched to the bank',
                    render: (l: rc4_2.Rc42Leg) => <Money value={l.matched} />,
                  },
                  {
                    id: 'r',
                    header: 'Remaining',
                    render: (l: rc4_2.Rc42Leg) => <Money value={l.remaining} />,
                  },
                  { id: 's', header: 'Stage', render: (l: rc4_2.Rc42Leg) => l.stage ?? '—' },
                ]}
              />
              <h3 className="text-label font-medium">Bank matches of each side</h3>
              {t.legs.length === 0 ? (
                <p className="text-caption text-foreground-muted">
                  The legs exist once the transfer is approved.
                </p>
              ) : (
                t.legs.map((l) => (
                  <LegMatchList
                    key={l.leg}
                    leg={l}
                    from={t.transfer_date}
                    title={`${l.leg === 'source' ? 'Source' : 'Destination'} · ${nameOf(l.project_id)}`}
                  />
                ))
              )}
              <div className="flex flex-wrap gap-2">
                {actions.map((a) => (
                  <Button
                    key={a}
                    size="sm"
                    variant={
                      a === 'approve' || a === 'submit' || a === 'record' ? 'primary' : 'outline'
                    }
                    onClick={() => setDlg(a)}
                  >
                    {a[0].toUpperCase() + a.slice(1)}
                  </Button>
                ))}
                {decidedElsewhere && (
                  <p className="text-caption text-foreground-muted">
                    This transfer is decided from its source project, {nameOf(t.source_project_id)}.
                  </p>
                )}
                {actions.length === 0 && !decidedElsewhere && (
                  <p className="text-caption text-foreground-muted">
                    There is nothing you can do with this transfer now.
                  </p>
                )}
              </div>
              <h3 className="text-label font-medium">History</h3>
              <QueryBoundary query={history} what="History" operations={['rc42TransferHistory']}>
                {(h) => (
                  <ol className="flex flex-col gap-1 text-caption">
                    {h.items.map((e) => (
                      <li key={`${e.version}${e.action}${e.at}`}>
                        {new Date(e.at).toLocaleString('en-IN')} · {userName(e.actor_id)} ·{' '}
                        <span className="font-medium">{e.action.replaceAll('_', ' ')}</span>
                        {e.reason ? ` — ${prose(e.reason)}` : ''}
                      </li>
                    ))}
                  </ol>
                )}
              </QueryBoundary>
              {dlg &&
                (dlg === 'submit' ||
                  dlg === 'cancel' ||
                  dlg === 'approve' ||
                  dlg === 'return' ||
                  dlg === 'reject') && (
                  <ActionDialog
                    title={`${dlg[0].toUpperCase()}${dlg.slice(1)} this transfer`}
                    intent={`transfer-${t.id}-${dlg}`}
                    body={decide(dlg)}
                    canConfirm={reasonOk}
                    danger={dlg === 'reject' || dlg === 'cancel'}
                    doneMessage="Done"
                    run={(key) => fpna.transfers.act(projectId, key, t.id, decide(dlg))}
                    onClose={() => setDlg(null)}
                    onDone={done}
                  >
                    <FormField label="Reason" required>
                      <Textarea
                        maxLength={1000}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                      />
                    </FormField>
                    {dlg === 'approve' && (
                      <p className="mt-2 text-caption text-foreground-muted">
                        Approving plans one cash-out in the source project and one cash-in in the
                        destination. It moves no money.
                      </p>
                    )}
                  </ActionDialog>
                )}
              {dlg === 'record' && (
                <ActionDialog
                  title="Record the bank movement"
                  subtitle="Confirm that the bank has really moved the money. Nothing is sent from here."
                  intent={`transfer-${t.id}-record`}
                  body={{ ...rec, reason, v: t.version }}
                  canConfirm={
                    Boolean(rec.executed_on) &&
                    /^[A-Za-z0-9][A-Za-z0-9 ._/-]{2,99}$/.test(rec.external_reference) &&
                    reasonOk
                  }
                  run={(key) =>
                    fpna.transfers.record(projectId, key, t.id, {
                      expected_version: t.version,
                      executed_on: rec.executed_on,
                      external_reference: rec.external_reference,
                      reason: reason.trim(),
                    })
                  }
                  onClose={() => setDlg(null)}
                  onDone={done}
                >
                  <FormField label="Executed on" required>
                    <Input
                      type="date"
                      value={rec.executed_on}
                      onChange={(e) => setRec({ ...rec, executed_on: e.target.value })}
                    />
                  </FormField>
                  <FormField label="Bank reference" required>
                    <Input
                      value={rec.external_reference}
                      onChange={(e) => setRec({ ...rec, external_reference: e.target.value })}
                    />
                  </FormField>
                  <FormField label="Reason" required>
                    <Textarea
                      maxLength={1000}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                    />
                  </FormField>
                </ActionDialog>
              )}
              {dlg === 'reverse' && (
                <ActionDialog
                  title="Reverse this transfer"
                  subtitle="Refused while a leg is matched to a bank row: reverse those matches first."
                  intent={`transfer-${t.id}-reverse`}
                  body={{ reason, v: t.version }}
                  danger
                  confirmLabel="Reverse"
                  canConfirm={reasonOk}
                  run={(key) =>
                    fpna.transfers.reverse(projectId, key, t.id, {
                      expected_version: t.version,
                      reason: reason.trim(),
                    })
                  }
                  onClose={() => setDlg(null)}
                  onDone={done}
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
              {dlg === 'reconcile' && (
                <Reconcile
                  transfer={t}
                  nameOf={nameOf}
                  onClose={() => setDlg(null)}
                  onDone={done}
                />
              )}
            </div>
          )
        }}
      </QueryBoundary>
    </Drawer>
  )
}

/**
 * The bank matches of one leg. RC4 final.2 sends the leg's full match history (`legs[].matches`, oldest first), linked by stable
 * ids with no date window, so a transfer of any date shows every match, its reversal and who made, submitted and decided it. An
 * earlier server sends no history; only then are the matches read from the leg's own project and account around the transfer date.
 */
function LegMatchList({
  leg,
  from,
  title,
}: {
  leg: rc4_final_2.Rc42Leg
  from: string
  title: string
}) {
  const history = leg.matches
  return (
    <div className="rounded-card border border-line p-3">
      <p className="text-body font-medium">
        {title} — matched <Money value={leg.matched} /> of <Money value={leg.amount} />
      </p>
      {!leg.cash_id ? (
        <p className="text-caption text-foreground-muted">No cash line yet for this side.</p>
      ) : history ? (
        <MatchHistory matches={history} />
      ) : (
        <SearchedMatches leg={leg} from={from} />
      )}
    </div>
  )
}

/** Whether a match counts now, was reversed by a later match, or is itself the reversal of one. */
const matchState = (m: rc4_final_2.Rc42LegMatch): { text: string; tone: BadgeTone } =>
  m.reversal_of
    ? { text: 'Reversal of an earlier match', tone: 'warning' }
    : m.reversed_by
      ? { text: 'Reversed', tone: 'neutral' }
      : { text: 'Active', tone: 'success' }

function MatchHistory({ matches }: { matches: readonly rc4_final_2.Rc42LegMatch[] }) {
  const userName = useUserNames()
  const short = (id: string | null) => (id ? id.slice(0, 8) : '—')
  if (matches.length === 0)
    return <p className="text-caption text-foreground-muted">Not matched to a bank row.</p>
  return (
    <DataTable
      embedded
      rowKey={(m) => `${m.match_id}:${m.version}`}
      rows={[...matches]}
      columns={[
        {
          id: 'b',
          header: 'Bank transaction',
          render: (m) =>
            `${m.bank_reference ?? short(m.bank_row_id)}${m.bank_txn_date ? ` · ${m.bank_txn_date}` : ''}`,
        },
        { id: 'a', header: 'Amount (this side)', render: (m) => <Money value={m.amount} /> },
        {
          id: 's',
          header: 'Match status',
          render: (m) => <Badge>{m.status.replaceAll('_', ' ')}</Badge>,
        },
        {
          id: 'k',
          header: 'Counts now',
          render: (m) => {
            const st = matchState(m)
            return <Badge tone={st.tone}>{st.text}</Badge>
          },
        },
        {
          id: 'r',
          header: 'Reversal',
          render: (m) =>
            m.reversal_of
              ? `Reverses match ${short(m.reversal_of)}`
              : m.reversed_by
                ? `Reversed by match ${short(m.reversed_by)}`
                : '—',
        },
        { id: 'c', header: 'Created by', render: (m) => (m.created_by ? userName(m.created_by) : '—') },
        {
          id: 'u',
          header: 'Submitted by',
          render: (m) => (m.submitted_by ? userName(m.submitted_by) : '—'),
        },
        {
          id: 'p',
          header: 'Approval',
          render: (m) => (m.approval_id ? `Request ${short(m.approval_id)}` : 'None yet'),
        },
        {
          id: 't',
          header: 'Created / updated',
          render: (m) =>
            `${new Date(m.created_at).toLocaleString('en-IN')} / ${new Date(m.updated_at).toLocaleString('en-IN')}`,
        },
      ]}
    />
  )
}

/** Earlier servers only: the leg's matches searched in its own project and account, from 31 days before the transfer date. */
function SearchedMatches({ leg, from }: { leg: rc4_2.Rc42Leg; from: string }) {
  const { today } = useFpna()
  const start = new Date(`${from}T00:00:00Z`)
  start.setUTCDate(start.getUTCDate() - 31)
  const startOn = start.toISOString().slice(0, 10)
  const end = today > from ? today : from
  const q = useRc2Query(
    `fpna-leg-matches:${leg.project_id}:${leg.bank_account_id}:${leg.cash_id}:${startOn}:${end}`,
    () =>
      fpna.bank.matches(leg.project_id, {
        start: startOn,
        end,
        account_id: leg.bank_account_id,
        limit: 100,
      }),
    Boolean(leg.cash_id),
  )
  const rows = q.status === 'ready' ? legMatches(leg.cash_id, q.data.items) : []
  return (
    <QueryBoundary query={q} what="Bank matches" operations={['rc4ListMatches']}>
      {() =>
        rows.length === 0 ? (
          <p className="text-caption text-foreground-muted">Not matched to a bank row.</p>
        ) : (
          <DataTable
            embedded
            rowKey={(m) => m.id}
            rows={rows}
            columns={[
              { id: 'i', header: 'Match', render: (m) => m.id.slice(0, 8) },
              {
                id: 'k',
                header: 'Kind',
                render: (m) => (m.isReversal ? 'Reversal of a match' : 'Bank match'),
              },
              { id: 'a', header: 'Amount', render: (m) => <Money value={m.amount} /> },
              {
                id: 's',
                header: 'Status',
                render: (m) => <Badge>{m.status.replaceAll('_', ' ')}</Badge>,
              },
              {
                id: 'r',
                header: 'Reversed',
                render: (m) =>
                  m.isReversal ? '—' : m.reversedBy ? `Yes, by ${m.reversedBy.slice(0, 8)}` : 'No',
              },
            ]}
          />
        )
      }
    </QueryBoundary>
  )
}

/** Proposes the bank matches for one or both legs. They are decided on the bank reconciliation screen. */
function Reconcile({
  transfer,
  nameOf,
  onClose,
  onDone,
}: {
  transfer: rc4_2.Rc42Transfer
  nameOf: (id: string) => string
  onClose: () => void
  onDone: () => void
}) {
  const { projectId, today } = useFpna()
  const [pick, setPick] = useState<Record<string, { row: string; amount: string }>>({})
  const [reason, setReason] = useState('')
  const open = transfer.legs.filter((l) => l.remaining !== '0.00')
  const keys = useRef(new IntentKeys())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [proposed, setProposed] = useState<rc4_2.Rc42ProposedMatch[] | null>(null)
  const legs = open.flatMap((l) => {
    const p = pick[l.leg]
    return p?.row ? [{ l, p }] : []
  })
  const run = async () => {
    setBusy(true)
    setError(null)
    try {
      const body: rc4_2.Rc42Reconcile = {
        reason: reason.trim(),
        legs: legs.map(({ l, p }) => ({
          leg: l.leg,
          bank_row_id: p.row.split(':')[0],
          bank_version: Number(p.row.split(':')[1]),
          ...(moneyInput(p.amount) ? { amount: moneyInput(p.amount) as string } : {}),
        })),
      }
      const r = await fpna.transfers.reconcile(
        projectId,
        keys.current.keyFor('reconcile', body),
        transfer.id,
        body,
      )
      setProposed(r.matches)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Panel title="Reconcile to the bank">
      {proposed ? (
        <div className="flex flex-col gap-2">
          <p className="text-body">
            {proposed.length} match{proposed.length === 1 ? '' : 'es'} proposed. They clear nothing
            until someone else approves them on the Bank reconciliation screen.
          </p>
          <Button size="sm" onClick={onDone}>
            Done
          </Button>
        </div>
      ) : (
        <>
          {open.map((l) => (
            <LegRows
              key={l.leg}
              leg={l}
              title={`${l.leg === 'source' ? 'Source' : 'Destination'}: ${nameOf(l.project_id)}`}
              today={today}
              value={pick[l.leg] ?? { row: '', amount: '' }}
              onChange={(v) => setPick({ ...pick, [l.leg]: v })}
            />
          ))}
          <FormField label="Reason" required>
            <Textarea maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
          </FormField>
          {error && (
            <p role="alert" className="mt-2 text-danger">
              {error}
            </p>
          )}
          <div className="mt-3 flex gap-3">
            <Button
              variant="primary"
              disabled={busy || legs.length === 0 || reason.trim().length < 3}
              onClick={run}
            >
              {busy ? 'Proposing…' : 'Propose the matches'}
            </Button>
            <Button onClick={onClose}>Cancel</Button>
          </div>
        </>
      )}
    </Panel>
  )
}

function LegRows({
  leg,
  title,
  today,
  value,
  onChange,
}: {
  leg: rc4_2.Rc42Leg
  title: string
  today: string
  value: { row: string; amount: string }
  onChange: (v: { row: string; amount: string }) => void
}) {
  // A leg's bank rows are read in the leg's own project and account.
  const start = new Date(`${today}T00:00:00Z`)
  start.setUTCDate(start.getUTCDate() - 120)
  const rows = useRc2Query(`fpna-transfer-rows:${leg.project_id}:${leg.bank_account_id}`, () =>
    fpna.bank.rows(leg.project_id, {
      start: start.toISOString().slice(0, 10),
      end: today,
      account_id: leg.bank_account_id,
      unmatched_only: true,
      limit: 50,
    }),
  )
  return (
    <div className="mb-3 rounded-card border border-line p-3">
      <p className="text-body font-medium">
        {title} — remaining <Money value={leg.remaining} />
      </p>
      <QueryBoundary
        query={rows}
        what="Bank rows"
        operations={['rc4ListBankRows']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="No unmatched bank row on this account"
      >
        {(d) => (
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Bank row">
              <NamedSelect
                options={d.items
                  .filter((r) => r.direction === leg.direction)
                  .map((r) => ({
                    id: `${r.id}:${r.version}`,
                    label: `${r.on} · ${displayMoney(r.unmatched)} · ${r.masked_reference}`,
                  }))}
                placeholder="Choose a bank row"
                value={value.row}
                onChange={(row) => onChange({ ...value, row })}
              />
            </FormField>
            <FormField label="Amount (₹), if less than the whole">
              <Input
                inputMode="decimal"
                value={value.amount}
                onChange={(e) => onChange({ ...value, amount: e.target.value.trim() })}
              />
            </FormField>
          </div>
        )}
      </QueryBoundary>
    </div>
  )
}
