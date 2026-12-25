import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Button, Card, DataTable } from '@shared/components'
import { fpna, type rc4 } from '@shared/api/planning'
import { NamedSelect, QueryBoundary } from '@shared/planning'
import { useRc2Query } from '../fpnaQuery'
import { useFpna } from '../fpnaState'
import { useUserNames } from '../lookupApi'
import { usePagedList } from '../usePagedList'
import { subjectText } from '../humanize'
import { SUBJECT_TEXT, subjectKind, subjectOps } from '../approvalSubjects'
import { DecisionBar, LoadMore, Panel, SourceList, StatusBadge } from '../ui'
import { label } from '../format'
import { route } from '../screens'

/**
 * S20 Financial approvals. The queue is a projection of the decisions waiting at each level; it is
 * not a second source of truth. A decision is made once, on the subject itself, with its version and
 * approval ID; the maker cannot approve their own request. Notifications and this screen only show
 * work: reading either never decides it.
 */
export default function Approvals() {
  const { projectId } = useFpna()
  const userName = useUserNames()
  const [mine, setMine] = useState(true)
  // A decision queue opens on what still needs deciding; the history is one choice away.
  const [status, setStatus] = useState('pending')
  const [open, setOpen] = useState<rc4.Rc4Approval | null>(null)
  const list = usePagedList(`fpna-approvals:${projectId}:${mine}:${status}`, (cursor) =>
    fpna.approvals(projectId, { mine, ...(status ? { status } : {}), limit: 20, cursor }),
  )
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex items-center gap-2 text-body">
            <input
              type="checkbox"
              className="h-4 w-4 accent-brand"
              checked={mine}
              onChange={(e) => setMine(e.target.checked)}
            />
            Only items assigned to me
          </label>
          <NamedSelect
            label="Status"
            options={['pending', 'approved', 'returned', 'rejected'].map((s) => ({
              id: s,
              label: label(s),
            }))}
            placeholder="Any status"
            value={status}
            onChange={setStatus}
          />
          <Link className="text-brand hover:underline" to="/crm/action-center">
            Open the Action Center
          </Link>
        </div>
      </Card>
      <QueryBoundary
        query={list.query}
        what="Approvals"
        operations={['rc4ListApprovals']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="Nothing is waiting"
        emptyHint="Decisions appear here as budgets, movements, facilities and closes are submitted."
      >
        {() => (
          <Card padded={false}>
            <DataTable
              rowKey={(a) => a.id}
              rows={list.items}
              columns={[
                {
                  id: 's',
                  header: 'Subject',
                  render: (a) => (
                    <button
                      className="text-left text-brand hover:underline"
                      onClick={() => setOpen(a)}
                    >
                      {subjectText(a.subject.entity_type, a.subject.reference)}
                    </button>
                  ),
                },
                { id: 'l', header: 'Level', render: (a) => a.level },
                { id: 'st', header: 'Status', render: (a) => <StatusBadge status={a.status} /> },
                { id: 'o', header: 'Assigned to', render: (a) => userName(a.assigned_to) },
                {
                  id: 'd',
                  header: 'Due',
                  render: (a) => (a.due_at ? new Date(a.due_at).toLocaleDateString('en-IN') : '—'),
                },
                {
                  id: 'a',
                  header: 'You can',
                  render: (a) =>
                    a.allowed_actions.length
                      ? a.allowed_actions.map(label).join(', ')
                      : 'View only',
                },
              ]}
            />
            <LoadMore list={list} />
          </Card>
        )}
      </QueryBoundary>
      {open && (
        <Subject
          approval={open}
          onChanged={() => {
            setOpen(null)
            list.reload()
          }}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  )
}

function Subject({
  approval,
  onChanged,
  onClose,
}: {
  approval: rc4.Rc4Approval
  onChanged: () => void
  onClose: () => void
}) {
  const { projectId } = useFpna()
  const kind = subjectKind(approval.subject.entity_type)
  const ops = kind ? subjectOps(projectId, kind) : null
  const rec = useRc2Query(
    `fpna-subject:${projectId}:${approval.subject.entity_id}`,
    () => ops!.get(approval.subject.entity_id),
    Boolean(ops),
  )
  const audit = useRc2Query(`fpna-subject-audit:${projectId}:${approval.subject.entity_id}`, () =>
    fpna.audit(projectId, {
      start: '2000-01-01',
      end: '2100-01-01',
      subject_id: approval.subject.entity_id,
      limit: 20,
    }),
  )
  const userName = useUserNames()
  return (
    <Panel
      title={subjectText(approval.subject.entity_type, approval.subject.reference)}
      actions={
        <Button size="sm" onClick={onClose}>
          Close
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <SourceList sources={[approval.subject]} />
        <p className="text-caption text-foreground-muted">
          Level {approval.level} of this approval. Version {approval.subject.version}.
        </p>
        {!kind || !ops ? (
          <p className="text-body">This kind of record is decided on its own screen.</p>
        ) : (
          <QueryBoundary query={rec} what="Record" operations={[]}>
            {(r) => (
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <Badge>{label(r.status)}</Badge>
                  <Link
                    className="text-brand hover:underline"
                    to={`${route(SUBJECT_TEXT[kind].screen)}?${kind === 'budget' ? 'plan' : 'id'}=${r.id}`}
                  >
                    See the business impact on its screen
                  </Link>
                </div>
                <DecisionBar
                  record={r}
                  noun={SUBJECT_TEXT[kind].noun}
                  permission={SUBJECT_TEXT[kind].permission}
                  submitPermission={SUBJECT_TEXT[kind].submit}
                  run={(key, body) => ops.act(key, r.id, body)}
                  onDone={onChanged}
                />
              </div>
            )}
          </QueryBoundary>
        )}
        <QueryBoundary
          query={audit}
          what="Prior decisions"
          operations={['rc4ListAudit']}
          isEmpty={(d) => d.items.length === 0}
          emptyTitle="No prior decisions"
        >
          {(d) => (
            <ol className="flex flex-col gap-1 border-l border-line pl-3">
              {d.items.map((e) => (
                <li key={e.id} className="text-body">
                  <span className="font-medium">{label(e.action)}</span>{' '}
                  <span className="text-foreground-muted">
                    by {userName(e.actor_id)} · {new Date(e.at).toLocaleString('en-IN')}
                  </span>
                  {e.reason && <p>{e.reason}</p>}
                </li>
              ))}
            </ol>
          )}
        </QueryBoundary>
      </div>
    </Panel>
  )
}
