import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Badge,
  Button,
  Card,
  DataTable,
  Drawer,
  FormField,
  Input,
  StatTile,
  Textarea,
  type Column,
} from '@shared/components'
import ExportButton from '@shared/export/ExportButton'
import { useSession } from '@shared/auth/session'
import {
  followups,
  receivables,
  sumMoney,
  type Followup,
  type FollowupAction,
  type Receivable,
  everyPage,
} from '@shared/api/planning'
import { useAsync } from '@shared/api/useAsync'
import {
  OWNER_UNAVAILABLE,
  PickerField,
  QueryBoundary,
  displayMoney,
  memberOptions,
  useDirectory,
  usePlanningCan,
  useRc2Query,
} from '@shared/planning'
import ActionDialog from './ActionDialog'
import DisputeDocuments from './DisputeDocuments'
import { reminderLogs } from './creditApi'
import { todayIso } from '@shared/utils/format'

const BUCKETS = ['future', 'today', '1-7', '8-15', '16-30', '31-60', '61-90', '91+']
const today = todayIso
const label = (s: string) => s.replaceAll('_', ' ')
const STATUS_TONE: Record<Followup['status'], 'info' | 'warning' | 'danger' | 'success'> = {
  open: 'info',
  snoozed: 'warning',
  disputed: 'danger',
  resolved: 'success',
}
const ACTIONS: { id: FollowupAction['action']; label: string; needs: string }[] = [
  { id: 'promise', label: 'Record promise to pay', needs: 'collections:action' },
  { id: 'snooze', label: 'Set next follow-up', needs: 'collections:action' },
  { id: 'assign', label: 'Assign collector', needs: 'collections:assign' },
  { id: 'dispute', label: 'Register dispute', needs: 'collections:action' },
  { id: 'escalate', label: 'Escalate', needs: 'collections:action' },
  { id: 'resolve', label: 'Resolve', needs: 'collections:action' },
]
const REASON_REQUIRED = new Set<FollowupAction['action']>(['dispute', 'escalate', 'resolve'])

/**
 * The collection register: every receivable with its ageing bucket, who is chasing it, the promise
 * to pay and the next follow-up. A follow-up records a conversation; it never changes what the
 * customer owes. A dispute pauses automatic reminders on the server.
 */
export default function FollowupsTab({ projectId }: { projectId: string }) {
  const can = usePlanningCan(projectId)
  const dir = useDirectory(projectId)
  const [bucket, setBucket] = useState('')
  const [disputed, setDisputed] = useState(false)
  const [open, setOpen] = useState<Followup | null>(null)
  const [creating, setCreating] = useState<Receivable | null>(null)
  const asOf = today()
  const ageing = useRc2Query(`fu-ageing:${projectId}:${bucket}:${disputed}`, () =>
    everyPage((cursor, limit) =>
      receivables.ageing(projectId, {
        as_of: asOf,
        bucket,
        disputed: disputed ? true : undefined,
        cursor,
        limit,
      }),
    ),
  )
  const list = useRc2Query(`fu-list:${projectId}`, () =>
    everyPage((cursor, limit) => followups.list(projectId, { cursor, limit })),
  )
  const byInvoice = new Map((list.data?.items ?? []).map((f) => [f.invoice_id, f]))
  const reload = () => {
    ageing.reload()
    list.reload()
  }

  const columns: Column<Receivable>[] = [
    {
      id: 'customer',
      header: 'Customer',
      render: (r) => (
        <Link
          className="text-brand hover:underline"
          to={`/crm/finance/statements/${r.booking_id}`}
          title="Customer statement"
        >
          {dir.booking(r.booking_id)?.buyer ?? dir.bookingName(r.booking_id)}
        </Link>
      ),
    },
    { id: 'unit', header: 'Unit', render: (r) => dir.booking(r.booking_id)?.unit ?? '—' },
    { id: 'out', header: 'Outstanding', render: (r) => displayMoney(r.outstanding, r.currency) },
    {
      id: 'bucket',
      header: 'Ageing',
      render: (r) => (
        <Badge tone={r.bucket === 'future' || r.bucket === 'today' ? 'neutral' : 'warning'}>
          {r.bucket}
        </Badge>
      ),
    },
    { id: 'due', header: 'Due', render: (r) => r.due_on },
    { id: 'promise', header: 'Promise to pay', render: (r) => r.promise_on ?? '—' },
    { id: 'collector', header: 'Collector', render: (r) => dir.userName(r.collector_id) },
    {
      id: 'status',
      header: 'Follow-up',
      render: (r) => {
        const f = byInvoice.get(r.invoice_id)
        return f ? <Badge tone={STATUS_TONE[f.status]}>{label(f.status)}</Badge> : '—'
      },
    },
    {
      id: 'act',
      header: <span className="sr-only">Actions</span>,
      headerLabel: 'Actions',
      render: (r) => {
        const f = byInvoice.get(r.invoice_id)
        return f ? (
          <Button size="sm" onClick={() => setOpen(f)}>
            Open
          </Button>
        ) : (
          <Button
            size="sm"
            disabled={!can('collections:create')}
            title={can('collections:create') ? undefined : 'You cannot start follow-ups'}
            onClick={() => setCreating(r)}
          >
            Follow up
          </Button>
        )
      },
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <QueryBoundary
        query={ageing}
        what="Collection register"
        operations={['ageing', 'listFollowups']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="Nothing outstanding in this view"
        emptyHint="Receivables appear here once demands are raised."
      >
        {(d) => {
          const totals = BUCKETS.map((b) => ({
            b,
            amount: sumMoney(d.items.filter((r) => r.bucket === b).map((r) => r.outstanding)),
            n: d.items.filter((r) => r.bucket === b).length,
          })).filter((t) => t.n > 0)
          return (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <StatTile
                  label="Outstanding in view"
                  value={displayMoney(sumMoney(d.items.map((r) => r.outstanding)))}
                  note={`${d.items.length} demand${d.items.length === 1 ? '' : 's'}`}
                />
                {totals.slice(0, 3).map((t) => (
                  <StatTile
                    key={t.b}
                    label={`Aged ${t.b} days`
                      .replace('Aged future days', 'Not yet due')
                      .replace('Aged today days', 'Due today')}
                    value={displayMoney(t.amount)}
                    note={`${t.n} demand${t.n === 1 ? '' : 's'}`}
                  />
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div role="group" aria-label="Ageing bucket" className="flex flex-wrap gap-1">
                  {['', ...BUCKETS].map((b) => (
                    <Button
                      key={b || 'all'}
                      size="sm"
                      variant={b === bucket ? 'primary' : 'outline'}
                      aria-pressed={b === bucket}
                      onClick={() => setBucket(b)}
                    >
                      {b || 'All'}
                    </Button>
                  ))}
                </div>
                <label className="ml-auto inline-flex items-center gap-2 text-body">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-brand"
                    checked={disputed}
                    onChange={(e) => setDisputed(e.target.checked)}
                  />
                  Disputed only
                </label>
                <ExportButton
                  filename="collection-register"
                  rows={d.items}
                  columns={[
                    {
                      header: 'Customer',
                      value: (r) =>
                        dir.booking(r.booking_id)?.buyer ?? dir.bookingName(r.booking_id),
                    },
                    { header: 'Unit', value: (r) => dir.booking(r.booking_id)?.unit },
                    { header: 'Currency', value: (r) => r.currency },
                    { header: 'Outstanding', value: (r) => r.outstanding },
                    { header: 'Ageing', value: (r) => r.bucket },
                    { header: 'Due', value: (r) => r.due_on },
                    { header: 'Promise to pay', value: (r) => r.promise_on },
                    { header: 'Collector', value: (r) => dir.userName(r.collector_id) },
                    { header: 'Disputed', value: (r) => (r.disputed ? 'Yes' : 'No') },
                    {
                      header: 'Follow-up',
                      value: (r) => {
                        const f = byInvoice.get(r.invoice_id)
                        return f ? label(f.status) : ''
                      },
                    },
                  ]}
                />
              </div>
              <Card padded={false}>
                <DataTable columns={columns} rows={d.items} rowKey={(r) => r.invoice_id} />
              </Card>
            </>
          )
        }}
      </QueryBoundary>
      {creating && (
        <CreateDialog
          projectId={projectId}
          receivable={creating}
          customer={dir.bookingName(creating.booking_id)}
          onClose={() => setCreating(null)}
          onDone={() => {
            setCreating(null)
            reload()
          }}
        />
      )}
      {open && (
        <FollowupDrawer
          projectId={projectId}
          followup={open}
          receivable={ageing.data?.items.find((r) => r.invoice_id === open.invoice_id)}
          onClose={() => setOpen(null)}
          onChanged={() => {
            setOpen(null)
            reload()
          }}
        />
      )}
    </div>
  )
}

function CreateDialog({
  projectId,
  receivable,
  customer,
  onClose,
  onDone,
}: {
  projectId: string
  receivable: Receivable
  customer: string
  onClose: () => void
  onDone: () => void
}) {
  const me = useSession()
  const [f, setF] = useState({ owner_id: me?.id ?? '', next_on: '', promise_on: '', reason: '' })
  const body = {
    invoice_id: receivable.invoice_id,
    owner_id: f.owner_id,
    next_on: f.next_on,
    reason: f.reason.trim(),
    ...(f.promise_on ? { promise_on: f.promise_on } : {}),
  }
  const problems = [
    !f.owner_id && 'Choose who is collecting.',
    !f.next_on && 'Set the next follow-up date.',
    f.next_on && f.next_on < today() && 'The next follow-up cannot be in the past.',
    f.promise_on && f.promise_on < today() && 'The promised date cannot be in the past.',
    f.reason.trim().length < 3 && 'Say what was discussed or why this is being chased.',
  ].filter(Boolean) as string[]
  return (
    <ActionDialog
      title="Start a follow-up"
      subtitle={`${customer} · ${displayMoney(receivable.outstanding, receivable.currency)} outstanding`}
      intent="create-followup"
      body={body}
      run={(key) => followups.create(projectId, key, body)}
      canConfirm={problems.length === 0}
      doneMessage="Follow-up started"
      onClose={onClose}
      onDone={onDone}
    >
      <PickerField
        label="Collection executive"
        required
        value={f.owner_id}
        valueLabel={f.owner_id === me?.id ? `${me.name} (you)` : undefined}
        onChange={(id) => setF({ ...f, owner_id: id })}
        load={memberOptions(projectId)}
        unavailableHint={OWNER_UNAVAILABLE}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Next follow-up" required>
          <Input
            type="date"
            min={today()}
            value={f.next_on}
            onChange={(e) => setF({ ...f, next_on: e.target.value })}
          />
        </FormField>
        <FormField label="Promise to pay on">
          <Input
            type="date"
            min={today()}
            value={f.promise_on}
            onChange={(e) => setF({ ...f, promise_on: e.target.value })}
          />
        </FormField>
      </div>
      <FormField label="Comment" required>
        <Textarea
          maxLength={300}
          value={f.reason}
          onChange={(e) => setF({ ...f, reason: e.target.value })}
        />
      </FormField>
      {problems.length > 0 && (
        <ul className="list-disc pl-5 text-caption text-foreground-muted">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
    </ActionDialog>
  )
}

function FollowupDrawer({
  projectId,
  followup,
  receivable,
  onClose,
  onChanged,
}: {
  projectId: string
  followup: Followup
  receivable: Receivable | undefined
  onClose: () => void
  onChanged: () => void
}) {
  const can = usePlanningCan(projectId)
  const dir = useDirectory(projectId)
  const [action, setAction] = useState<FollowupAction['action'] | null>(null)
  const position = useRc2Query(
    `fu-pos:${projectId}:${receivable?.booking_id}`,
    () => receivables.position(projectId, receivable!.booking_id),
    Boolean(receivable),
  )
  const logs = useAsync(`fu-logs:${projectId}`, () => reminderLogs(projectId), {})
  const sent = (logs.data ?? []).filter((l) => l.invoice_id === followup.invoice_id)
  const closed = followup.status === 'resolved'
  return (
    <Drawer
      open
      title="Follow-up"
      subtitle={dir.bookingName(receivable?.booking_id)}
      onClose={onClose}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={STATUS_TONE[followup.status]}>{label(followup.status)}</Badge>
          <span className="text-body text-foreground-muted">
            Collector {dir.userName(followup.owner_id)}
          </span>
        </div>
        <dl className="grid grid-cols-2 gap-3 text-body">
          <div>
            <dt className="text-caption text-foreground-muted">Next follow-up</dt>
            <dd>{followup.next_on}</dd>
          </div>
          <div>
            <dt className="text-caption text-foreground-muted">Promise to pay</dt>
            <dd>{followup.promise_on ?? '—'}</dd>
          </div>
          {receivable && (
            <div>
              <dt className="text-caption text-foreground-muted">Outstanding on this demand</dt>
              <dd>{displayMoney(receivable.outstanding, receivable.currency)}</dd>
            </div>
          )}
          {position.status === 'ready' && (
            <div>
              <dt className="text-caption text-foreground-muted">Customer overdue in total</dt>
              <dd>{displayMoney(position.data.overdue, position.data.currency)}</dd>
            </div>
          )}
        </dl>
        <p className="text-body">{followup.reason}</p>
        {receivable && (
          <Link
            className="text-brand hover:underline"
            to={`/crm/finance/statements/${receivable.booking_id}`}
          >
            Open the customer statement
          </Link>
        )}
        {!closed && (
          <div className="flex flex-wrap gap-2">
            {ACTIONS.map((a) => (
              <Button
                key={a.id}
                size="sm"
                variant={a.id === 'dispute' || a.id === 'escalate' ? 'danger' : 'outline'}
                disabled={!can(a.needs)}
                title={can(a.needs) ? undefined : 'Your role cannot do this'}
                onClick={() => setAction(a.id)}
              >
                {a.label}
              </Button>
            ))}
          </div>
        )}
        <section aria-label="Activity">
          <h3 className="text-label font-medium">Activity history</h3>
          {followup.history.length === 0 ? (
            <p className="text-desc text-foreground-muted">No activity recorded yet.</p>
          ) : (
            <ol className="mt-2 flex flex-col gap-2 border-l border-line pl-3">
              {[...followup.history].reverse().map((h) => (
                <li key={h.id} className="text-body">
                  <span className="font-medium">{label(h.action)}</span>{' '}
                  <span className="text-foreground-muted">
                    by {dir.userName(h.actor_id)} ·{' '}
                    {new Date(h.occurred_at).toLocaleString('en-IN')}
                  </span>
                  {h.reason && <p className="text-foreground-body">{h.reason}</p>}
                </li>
              ))}
            </ol>
          )}
        </section>
        <section aria-label="Reminders sent">
          <h3 className="text-label font-medium">Reminders sent</h3>
          {sent.length === 0 ? (
            <p className="text-desc text-foreground-muted">
              No automatic reminders have gone out for this demand.
            </p>
          ) : (
            <ul className="mt-1 text-body">
              {sent.map((l) => (
                <li key={l.id}>
                  {new Date(l.sent_at).toLocaleDateString('en-IN')} · {label(l.channel)} ·{' '}
                  {label(l.stage)} · {label(l.status)}
                </li>
              ))}
            </ul>
          )}
        </section>
        <DisputeDocuments projectId={projectId} followupId={followup.id} />
      </div>
      {action && (
        <FollowupActionDialog
          projectId={projectId}
          followup={followup}
          action={action}
          onClose={() => setAction(null)}
          onDone={() => {
            setAction(null)
            onChanged()
          }}
        />
      )}
    </Drawer>
  )
}

function FollowupActionDialog({
  projectId,
  followup,
  action,
  onClose,
  onDone,
}: {
  projectId: string
  followup: Followup
  action: FollowupAction['action']
  onClose: () => void
  onDone: () => void
}) {
  const [f, setF] = useState({ reason: '', owner_id: '', promise_on: '', next_on: '' })
  const needsReason = REASON_REQUIRED.has(action)
  const body: FollowupAction = {
    action,
    expected_version: followup.version,
    ...(f.reason.trim() ? { reason: f.reason.trim() } : {}),
    ...(action === 'assign' ? { owner_id: f.owner_id } : {}),
    ...(action === 'promise' ? { promise_on: f.promise_on } : {}),
    ...(action === 'promise' || action === 'snooze' ? { next_on: f.next_on } : {}),
  }
  const ok =
    (!needsReason || f.reason.trim().length >= 3) &&
    (action !== 'assign' || Boolean(f.owner_id)) &&
    (action !== 'promise' ||
      (Boolean(f.promise_on) &&
        Boolean(f.next_on) &&
        f.promise_on >= today() &&
        f.next_on >= today())) &&
    (action !== 'snooze' || Boolean(f.next_on))
  return (
    <ActionDialog
      title={ACTIONS.find((a) => a.id === action)?.label ?? action}
      intent={`followup:${followup.id}:${action}`}
      body={body}
      run={(key) => followups.act(projectId, key, followup.id, body)}
      canConfirm={ok}
      danger={action === 'escalate' || action === 'dispute'}
      onClose={onClose}
      onDone={onDone}
    >
      {action === 'assign' && (
        <PickerField
          label="Collection executive"
          required
          value={f.owner_id}
          onChange={(id) => setF({ ...f, owner_id: id })}
          load={memberOptions(projectId)}
          unavailableHint={OWNER_UNAVAILABLE}
        />
      )}
      {action === 'promise' && (
        <FormField label="Customer promises to pay on" required>
          <Input
            type="date"
            min={today()}
            value={f.promise_on}
            onChange={(e) => setF({ ...f, promise_on: e.target.value })}
          />
        </FormField>
      )}
      {(action === 'promise' || action === 'snooze') && (
        <FormField label="Next follow-up" required>
          <Input
            type="date"
            min={today()}
            value={f.next_on}
            onChange={(e) => setF({ ...f, next_on: e.target.value })}
          />
        </FormField>
      )}
      {action === 'dispute' && (
        <p className="text-body">
          A dispute pauses automatic reminders for this demand until it is resolved.
        </p>
      )}
      <FormField label={needsReason ? 'Reason' : 'Comment'} required={needsReason}>
        <Textarea
          maxLength={300}
          value={f.reason}
          onChange={(e) => setF({ ...f, reason: e.target.value })}
        />
      </FormField>
    </ActionDialog>
  )
}
