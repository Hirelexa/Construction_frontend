import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { IntentKeys, type rc5 } from '@shared/api/planning'
import { ApiError } from '@shared/api/client'
import { Badge, Button, Card, FormField, Modal, Segmented, Textarea, useToast } from '@shared/components'
import { NamedSelect } from '@shared/planning'
import {
  AuditTrail,
  Boundary,
  describeError,
  docPath,
  invalidateProcurement,
  KIND_LABEL,
  LoadMore,
  OptionSelect,
  RequestId,
  reviews,
  useAccess,
  useHere,
  useListFilters,
  useOptionLabel,
  useP5Pages,
  Workspace,
} from '../core'
import { DocPicker } from '../reports/DocPicker'

type Issue = rc5.Rc5Issue
type IssueStatus = Issue['status']
type GroupBy = 'status' | 'source' | 'severity' | 'owner'
type FixAction = rc5.Rc5Fix['action']

const ACT = 'procurement_exception:act'
const STATUS_WORD: Record<IssueStatus, string> = { open: 'Open', assigned: 'Assigned', resolved: 'Resolved' }
const STATUS_TONE = { open: 'danger', assigned: 'warning', resolved: 'success' } as const
const FIX_WORD: Record<FixAction, string> = { assign: 'Assign owner', resolve: 'Resolve with correction', reopen: 'Reopen' }

/**
 * P28 Exceptions and reminders (rc5ListExceptions, rc5ActException). Filters `?status=` and `?source=<document id>` come from
 * the URL so other screens can link here already filtered. Issues are grouped by status, source family, severity or owner over
 * the pages loaded so far. Assign, resolve (with a linked correcting document) and reopen each send the issue's version and a
 * reason; a stale version is refused and the list is read again.
 */
export function ExceptionsPage() {
  const { projectId, can } = useAccess()
  const f = useListFilters()
  const user = useOptionLabel('user')
  const status = (f.get('status') || undefined) as IssueStatus | undefined
  const source = f.get('source')
  const group = (f.get('group') || 'status') as GroupBy
  const pages = useP5Pages(`exc:${projectId}:${status ?? ''}:${source}`, (cursor) =>
    reviews.exceptions(projectId, { status, source_id: source || undefined, cursor, limit: 50 }),
  )
  const [fix, setFix] = useState<{ issue: Issue; action: FixAction } | null>(null)
  const canAct = can(ACT)

  const groupOf = (i: Issue): string =>
    group === 'status'
      ? STATUS_WORD[i.status]
      : group === 'source'
        ? KIND_LABEL[i.subject.kind]
        : group === 'severity'
          ? i.blocking
            ? 'Blocking'
            : 'Not blocking'
          : i.owner_id
            ? user(i.owner_id)
            : 'No owner'
  const groups = new Map<string, Issue[]>()
  for (const i of pages.items) groups.set(groupOf(i), [...(groups.get(groupOf(i)) ?? []), i])

  return (
    <Workspace id="P28" chips={[status && STATUS_WORD[status], source && 'One source document']}>
      <Card padded={false}>
        <div className="grid gap-3 border-b border-line px-4 py-3 sm:grid-cols-2 lg:grid-cols-3">
          <FormField label="Status">
            <NamedSelect
              options={(Object.keys(STATUS_WORD) as IssueStatus[]).map((s) => ({ id: s, label: STATUS_WORD[s] }))}
              placeholder="Any status"
              value={status ?? ''}
              onChange={(v) => f.set('status', v)}
            />
          </FormField>
          <div className="flex flex-col gap-[6px]">
            <span className="text-label font-medium text-foreground-body">Group by</span>
            <Segmented<GroupBy>
              label="Group by"
              options={[
                { id: 'status', label: 'Status' },
                { id: 'source', label: 'Source' },
                { id: 'severity', label: 'Severity' },
                { id: 'owner', label: 'Owner' },
              ]}
              value={group}
              onChange={(g) => f.set('group', g === 'status' ? '' : g)}
            />
          </div>
          {source && (
            <div className="flex items-end gap-2 pb-1 text-caption">
              <span>Showing issues for one source document.</span>
              <Button size="sm" variant="outline" onClick={() => f.set('source', '')}>
                Show all
              </Button>
            </div>
          )}
        </div>
        {!canAct && (
          <p role="note" className="border-b border-line px-4 py-2 text-caption text-foreground-muted">
            You can view exceptions; assigning, resolving and reopening need the exception action permission.
          </p>
        )}
        <Boundary
          state={pages.query}
          what="Exceptions"
          isEmpty={(d) => d.items.length === 0}
          emptyTitle="No exceptions match"
          emptyHint="Nothing open with these filters."
        >
          {() => (
            <div className="flex flex-col">
              {pages.hasMore && (
                <p role="note" className="px-4 pt-3 text-caption text-foreground-muted">
                  Groups and counts cover the issues loaded so far; load more to include the rest.
                </p>
              )}
              {[...groups.entries()].map(([name, list]) => (
                <section key={name} aria-label={name} className="border-b border-line px-4 py-3 last:border-b-0">
                  <h2 className="mb-2 text-subheading font-semibold">
                    {name} <span className="text-caption text-foreground-muted">({list.length}{pages.hasMore ? '+' : ''})</span>
                  </h2>
                  <ul className="flex flex-col gap-3">
                    {list.map((i) => (
                      <IssueCard key={i.id} issue={i} canAct={canAct} onAct={(action) => setFix({ issue: i, action })} />
                    ))}
                  </ul>
                </section>
              ))}
              <LoadMore pages={pages} />
            </div>
          )}
        </Boundary>
      </Card>
      {fix && (
        <FixDialog
          issue={fix.issue}
          action={fix.action}
          onClose={() => setFix(null)}
          onDone={() => {
            setFix(null)
            invalidateProcurement()
            pages.query.reload()
          }}
          onStale={() => pages.query.reload()}
        />
      )}
    </Workspace>
  )
}

function IssueCard({ issue: i, canAct, onAct }: { issue: Issue; canAct: boolean; onAct: (a: FixAction) => void }) {
  const user = useOptionLabel('user')
  const here = useHere()
  const [history, setHistory] = useState(false)
  const allowed: FixAction[] = i.status === 'resolved' ? ['reopen'] : ['assign', 'resolve']
  return (
    <li className="rounded-control border border-line px-3 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={STATUS_TONE[i.status]}>{STATUS_WORD[i.status]}</Badge>
            <Badge tone={i.blocking ? 'danger' : 'neutral'}>{i.blocking ? 'Blocking' : 'Not blocking'}</Badge>
            <span className="text-caption text-foreground-muted">
              {i.code} · version {i.version}
            </span>
          </div>
          <p className="text-body text-foreground-ink">{i.detail}</p>
          <p className="text-caption text-foreground-body">
            Source:{' '}
            <Link className="text-brand hover:underline" to={docPath(i.subject.kind, i.subject.id, here)}>
              {KIND_LABEL[i.subject.kind]} (v{i.subject.version})
            </Link>
            {' · '}Owner: {i.owner_id ? user(i.owner_id) : 'No owner yet'}
          </p>
          {i.reason && <p className="text-caption text-foreground-muted">Last reason: {i.reason}</p>}
          <p className="text-caption text-foreground-muted">
            The server does not give an opening date for issues; the history shows when each step happened.
          </p>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Exception actions">
          {canAct &&
            allowed.map((a) => (
              <Button key={a} size="sm" variant={a === 'resolve' ? 'primary' : 'outline'} onClick={() => onAct(a)}>
                {FIX_WORD[a]}
              </Button>
            ))}
          <Button size="sm" variant="outline" aria-expanded={history} onClick={() => setHistory((h) => !h)}>
            {history ? 'Hide history' : 'History'}
          </Button>
        </div>
      </div>
      {history && (
        <div className="mt-3">
          <AuditTrail subjectId={i.id} />
        </div>
      )}
    </li>
  )
}

function FixDialog({
  issue,
  action,
  onClose,
  onDone,
  onStale,
}: {
  issue: Issue
  action: FixAction
  onClose: () => void
  onDone: () => void
  onStale: () => void
}) {
  const { projectId } = useAccess()
  const toast = useToast()
  const keys = useRef(new IntentKeys())
  const [owner, setOwner] = useState(issue.owner_id ?? '')
  const [correction, setCorrection] = useState<rc5.Rc5Ref | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [stale, setStale] = useState(false)
  const body: rc5.Rc5Fix = {
    expected_version: issue.version,
    action,
    reason: reason.trim(),
    ...(action === 'assign' && owner ? { owner_id: owner } : {}),
    ...(action === 'resolve' && correction ? { correction } : {}),
  }
  const ok =
    !stale &&
    body.reason.length >= 3 &&
    (action !== 'assign' || Boolean(owner)) &&
    (action !== 'resolve' || correction !== null)
  const intent = `exception:${issue.id}:${issue.version}:${action}`
  const go = async () => {
    setBusy(true)
    setError(null)
    try {
      await reviews.actException(projectId, keys.current.keyFor(intent, body), issue.id, body)
      keys.current.settle(intent)
      toast(`${FIX_WORD[action]}: done`)
      onDone()
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        setStale(true)
        onStale()
      }
      setError(e)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      onClose={onClose}
      title={FIX_WORD[action]}
      subtitle={`${issue.code} · version ${issue.version}`}
      closeOnBackdrop={!busy}
      footer={
        <>
          <Button onClick={onClose}>{stale ? 'Close' : 'Cancel'}</Button>
          <Button variant="primary" disabled={busy || !ok} onClick={go}>
            {busy ? 'Working…' : 'Confirm'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-body">{issue.detail}</p>
        {action === 'assign' && (
          <FormField label="Owner" required>
            <OptionSelect kind="user" label="Owner" value={owner} onChange={setOwner} placeholder="Choose a person" />
          </FormField>
        )}
        {action === 'resolve' && (
          <DocPicker
            label="Correcting document"
            required
            value={correction}
            onChange={setCorrection}
            defaultKind={issue.subject.kind}
          />
        )}
        {action === 'reopen' && <p className="text-caption text-foreground-muted">The issue opens again with its history kept.</p>}
        <FormField label="Reason" required error={reason && reason.trim().length < 3 ? 'At least 3 characters.' : undefined}>
          <Textarea maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
        </FormField>
        {stale && (
          <p role="alert" className="rounded-control bg-warning-soft px-3 py-2 text-caption">
            Someone changed this issue meanwhile. The list has been read again; close this and act on the current version.
          </p>
        )}
        {error && !stale ? (
          <div role="alert" className="text-body text-danger">
            {describeError(error)}
            <RequestId error={error} />
          </div>
        ) : null}
      </div>
    </Modal>
  )
}
