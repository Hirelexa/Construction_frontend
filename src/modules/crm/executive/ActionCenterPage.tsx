import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  PageHeader,
  useToast,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useSession } from '@shared/auth/session'
import {
  IntentKeys,
  forecasts,
  planning,
  type ExceptionItem,
  everyPage,
} from '@shared/api/planning'
import {
  displayMoney,
  ProjectBoundary,
  QueryBoundary,
  useLatestForecast,
  useCanAny,
  useDirectory,
  usePlanningCan,
  useRc2Query,
  useSpcfProject,
} from '@shared/planning'
import { ACTION_KINDS, resolveNotificationLink } from '@shared/notifications/links'
import {
  listNotifications,
  markRead,
  type NotificationItem,
} from '@shared/notifications/notificationsApi'
import { firstBreach, peakGap } from '../finance/spcf/forecastView'
import { loadConstruction } from './executiveApi'
import { constructionView } from './kpi'
import { todayIso } from '@shared/utils/format'
import { ProcurementQueue } from '@modules/procurement/integration/ProcurementQueue'

const PLANNING_KINDS = new Set(Object.keys(ACTION_KINDS))
const today = todayIso

/**
 * Everything waiting on a person across sales planning, payments and cash flow. Opening an item
 * takes you to the screen where it is decided; reading or dismissing a notification never completes
 * the decision behind it. Only the screen that owns the decision can.
 */
export default function ActionCenterPage() {
  const project = useSpcfProject()
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Management"
        title="Action center"
        subtitle="Approvals, verifications, follow-ups and risks waiting on you. Reading an item does not complete it."
      />
      <ProjectBoundary project={project}>
        {(id) => (
          <>
            <Waiting projectId={id} />
            {/* RC5: a separate queue, composed here rather than added to the RC2/RC4 kinds. */}
            <ProcurementQueue projectId={id} />
            <Signals projectId={id} />
            <Notices projectId={id} />
          </>
        )}
      </ProjectBoundary>
    </div>
  )
}

function Open({ kind, needsOverride }: { kind: string; needsOverride?: readonly string[] }) {
  const k = ACTION_KINDS[kind]
  const allowed = useCanAny(needsOverride ?? k?.needs ?? [])
  if (!k) return null
  return allowed ? (
    <Link className="text-brand hover:underline" to={k.to}>
      Open where it is decided
    </Link>
  ) : (
    <span className="text-caption text-foreground-muted">Your role cannot open this</span>
  )
}

function Waiting({ projectId }: { projectId: string }) {
  const toast = useToast()
  const me = useSession()
  const can = usePlanningCan(projectId)
  const dir = useDirectory(projectId)
  const q = useRc2Query(
    `ac-exc:${projectId}`,
    () => everyPage((cursor, limit) => planning.exceptions(projectId, { cursor, limit })),
    useCanAny(['planning:view']),
  )
  const approvals = useRc2Query(
    `ac-appr:${projectId}`,
    () => planning.approvals(projectId, { limit: 50 }),
    useCanAny(['planning:review']),
  )
  // "In progress" means still waiting for a decision; decided approvals are history.
  const pending = (approvals.data?.items ?? []).filter((a) => a.status === 'pending')
  const [keys] = useState(() => new IntentKeys())
  const [busy, setBusy] = useState('')
  const claim = async (x: ExceptionItem) => {
    if (!me) return
    const body = { action: 'assign' as const, expected_version: x.version, owner_id: me.id }
    setBusy(x.id)
    try {
      await planning.actException(projectId, keys.keyFor(`assign:${x.id}`, body), x.id, body)
      keys.settle(`assign:${x.id}`)
      toast('Assigned to you')
      q.reload()
    } catch (e) {
      toast(errorMessage(e))
    } finally {
      setBusy('')
    }
  }
  return (
    <section aria-label="Waiting on you" className="flex flex-col gap-3">
      <h2 className="text-subheading">Waiting on you</h2>
      <QueryBoundary
        query={q}
        what="Action list"
        operations={['listExceptions']}
        isEmpty={(d) => d.items.filter((i) => i.status !== 'resolved').length === 0}
        emptyTitle="Nothing is waiting"
        emptyHint="New approvals, verifications and follow-ups appear here as they are raised."
      >
        {(d) => (
          <Card padded={false}>
            <DataTable
              rowKey={(x) => x.id}
              rows={d.items.filter((i) => i.status !== 'resolved')}
              columns={[
                {
                  id: 'what',
                  header: 'What',
                  render: (x) =>
                    ACTION_KINDS[x.issue.code]?.label ?? x.issue.code.replaceAll('_', ' '),
                },
                { id: 'msg', header: 'Detail', render: (x) => x.issue.message },
                {
                  id: 'sev',
                  header: 'Severity',
                  render: (x) => (
                    <Badge tone={x.issue.severity === 'blocking' ? 'danger' : 'warning'}>
                      {x.issue.severity}
                    </Badge>
                  ),
                },
                { id: 'due', header: 'Due', render: (x) => x.due_on ?? '—' },
                { id: 'owner', header: 'With', render: (x) => dir.userName(x.owner_id) },
                {
                  id: 'go',
                  header: <span className="sr-only">Actions</span>,
                  headerLabel: 'Actions',
                  render: (x) => (
                    <div className="flex flex-wrap items-center gap-2">
                      <Open kind={x.issue.code} />
                      {x.owner_id !== me?.id && (
                        <Button
                          size="sm"
                          disabled={busy === x.id || !can('planning:resolve')}
                          title={
                            can('planning:resolve') ? undefined : 'Your role cannot assign actions'
                          }
                          onClick={() => void claim(x)}
                        >
                          Take this
                        </Button>
                      )}
                    </div>
                  ),
                },
              ]}
            />
          </Card>
        )}
      </QueryBoundary>
      {approvals.status === 'ready' && pending.length > 0 && (
        <Card padded={false}>
          <h3 className="px-4 pt-3 text-label font-medium">Approvals in progress</h3>
          <DataTable
            embedded
            rowKey={(a) => a.id}
            rows={pending}
            columns={[
              { id: 'type', header: 'For', render: (a) => a.source_type.replaceAll('_', ' ') },
              {
                id: 'status',
                header: 'Status',
                render: (a) => <Badge>{a.status.replaceAll('_', ' ')}</Badge>,
              },
              { id: 'owner', header: 'Owner', render: (a) => dir.userName(a.owner_id) },
              {
                id: 'you',
                header: 'You can',
                render: (a) =>
                  a.allowed_actions.length ? a.allowed_actions.join(', ') : 'Nothing yet',
              },
            ]}
          />
        </Card>
      )}
    </section>
  )
}

/** Risks worked out from the latest forecast and the milestone schedule; each links to its source. */
function Signals({ projectId }: { projectId: string }) {
  const fid = useLatestForecast(projectId).id
  const fund = useRc2Query(
    `ac-fund:${projectId}:${fid}`,
    () => forecasts.funding(projectId, fid),
    Boolean(fid),
  )
  const fc = useRc2Query(
    `ac-fc:${projectId}:${fid}`,
    () => forecasts.get(projectId, fid),
    Boolean(fid),
  )
  const canForecast = useCanAny(['forecast:view'])
  const canMs = useCanAny(['milestones:view'])
  const cons = useAsync(`ac-con:${projectId}`, () => loadConstruction(projectId), {
    enabled: canMs,
  })
  const items: { id: string; label: string; text: string; to: string; ok: boolean }[] = []
  if (fc.status === 'ready') {
    const breach = firstBreach(fc.data.periods)
    const peak = peakGap(fc.data.periods)
    if (breach)
      items.push({
        id: 'funding',
        label: 'Funding risk',
        text: `Available cash falls short from ${breach.start}${peak ? `; the widest gap is ${displayMoney(peak.gap, fc.data.currency)}` : ''}.`,
        to: `/crm/finance/forecast?forecast=${fid}`,
        ok: canForecast,
      })
  }
  if (fund.status === 'ready' && fund.data.first_breach && fc.status !== 'ready')
    items.push({
      id: 'funding2',
      label: 'Funding risk',
      text: `The server projects a shortage from ${fund.data.first_breach}.`,
      to: `/crm/finance/forecast?forecast=${fid}`,
      ok: canForecast,
    })
  if (cons.data) {
    const v = constructionView(cons.data.items, today())
    if (v.delayed.length)
      items.push({
        id: 'delay',
        label: 'Construction delay impact',
        text: `${v.delayed.length} milestone${v.delayed.length === 1 ? ' is' : 's are'} late or forecast to slip, starting with ${v.delayed[0].name}. Collections tied to them move later.`,
        to: '/crm/milestones',
        ok: canMs,
      })
  }
  return (
    <section aria-label="Risks" className="flex flex-col gap-3">
      <h2 className="text-subheading">Risks to watch</h2>
      {items.length === 0 ? (
        <Card>
          <p className="text-body text-foreground-muted">
            {fid
              ? 'No funding or construction risk is projected from the data available.'
              : 'Open the rolling forecast and calculate one to check for funding risk.'}
          </p>
        </Card>
      ) : (
        <Card padded={false}>
          <ul>
            {items.map((i) => (
              <li
                key={i.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 last:border-0"
              >
                <div>
                  <Badge tone="warning">{i.label}</Badge>
                  <p className="mt-1 text-body">{i.text}</p>
                </div>
                {i.ok ? (
                  <Link className="text-brand hover:underline" to={i.to}>
                    See the figures
                  </Link>
                ) : (
                  <span className="text-caption text-foreground-muted">
                    Your role cannot open this
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </section>
  )
}

function Notices({ projectId }: { projectId: string }) {
  const toast = useToast()
  const [rev, setRev] = useState(0)
  const list = useAsync(`ac-notes:${projectId}:${rev}`, () =>
    listNotifications(projectId, { limit: 50 }),
  )
  const items = (list.data?.items ?? []).filter(
    (n) => PLANNING_KINDS.has(n.kind) || n.kind === 'marketing_budget_review',
  )
  const read = async (n: NotificationItem) => {
    try {
      await markRead(n.id) // only marks it read: the decision it points to stays pending
      setRev((r) => r + 1)
    } catch (e) {
      toast(errorMessage(e))
    }
  }
  return (
    <section aria-label="Notifications" className="flex flex-col gap-3">
      <h2 className="text-subheading">Planning notifications</h2>
      {list.error ? (
        <EmptyState
          title="Notifications could not be loaded"
          description={errorMessage(list.error)}
        />
      ) : items.length === 0 ? (
        <Card>
          <p className="text-body text-foreground-muted">No planning notifications.</p>
        </Card>
      ) : (
        <Card padded={false}>
          <ul>
            {items.map((n) => (
              <li
                key={n.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 last:border-0"
              >
                <div className="min-w-0">
                  <p className={n.read_at ? 'text-body' : 'text-body font-semibold'}>{n.title}</p>
                  {n.body && <p className="text-caption text-foreground-muted">{n.body}</p>}
                </div>
                <div className="flex items-center gap-2">
                  {n.link && (
                    <Link
                      className="text-brand hover:underline"
                      to={resolveNotificationLink(n.link)}
                    >
                      Open
                    </Link>
                  )}
                  {!n.read_at && (
                    <Button size="sm" onClick={() => void read(n)}>
                      Mark read
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <p className="px-4 py-2 text-caption text-foreground-muted">
            Marking a notification read does not approve, verify or resolve anything.
          </p>
        </Card>
      )}
    </section>
  )
}
