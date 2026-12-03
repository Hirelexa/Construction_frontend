import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Pencil, Play, Trash2 } from 'lucide-react'
import {
  RUN_STATUSES,
  deleteAutomation,
  getAutomation,
  isStateTrigger,
  listRuns,
  previewAutomation,
  runAutomationNow,
  type ActionType,
  type Automation,
  type AutomationAction,
  type AutomationRun,
  type RunCounts,
  type RunStatus,
} from '@shared/api/automations'
import { ApiError, errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  Modal,
  PageHeader,
  Segmented,
  useToast,
  type Column,
} from '@shared/components'
import { fmtDayTime, fmtDayYear, toLocalMinute } from '@shared/utils/format'
import AutomationDrawer from './AutomationDrawer'
import { ActiveBadge, ActiveSwitch, PreviewBox } from './AutomationParts'
import {
  RESULT_LABEL,
  RUN_STATUS,
  actionLabel,
  actionSentence,
  runCountsText,
  runsText,
  runTriggerText,
  triggerText,
} from './automationText'
import { count, describeRules, matchText } from './rules'
import { useAutomationChoices, type AutomationChoices } from './useLookups'

const Back = () => (
  <Link
    to="/crm/campaign/automations"
    className="inline-flex w-fit items-center gap-1 text-caption text-foreground-muted hover:text-brand"
  >
    <ArrowLeft size={14} aria-hidden="true" /> All automations
  </Link>
)

export default function AutomationDetailPage({ projectId }: { projectId: string }) {
  const { automationId = '' } = useParams()
  const [rev, setRev] = useState(0)
  const loaded = useAsync(`automation:${projectId}:${automationId}:${rev}`, () =>
    getAutomation(projectId, automationId),
  )
  // Switched on or off here: shown at once, until the reload brings the same or a newer version.
  const [changed, setChanged] = useState<Automation | null>(null)
  const fetched = loaded.data?.id === automationId ? loaded.data : undefined
  const automation =
    fetched && changed?.id === fetched.id && changed.version > fetched.version ? changed : fetched

  if (loaded.error && !automation) {
    const gone = loaded.error instanceof ApiError && loaded.error.status === 404
    return (
      <div className="flex flex-col gap-4">
        <Back />
        <EmptyState
          title={gone ? 'This automation does not exist' : 'Could not load the automation'}
          description={gone ? 'It may have been deleted.' : errorMessage(loaded.error)}
        />
      </div>
    )
  }
  if (!automation) {
    return (
      <Card>
        <p role="status" className="text-body text-foreground-muted">
          Loading automation…
        </p>
      </Card>
    )
  }
  return (
    <AutomationView
      projectId={projectId}
      automation={automation}
      rev={rev}
      refresh={() => setRev((r) => r + 1)}
      onChanged={(next) => {
        setChanged(next)
        setRev((r) => r + 1)
      }}
    />
  )
}

type ViewProps = {
  projectId: string
  automation: Automation
  rev: number
  refresh: () => void
  onChanged: (automation: Automation) => void
}

function AutomationView({ projectId, automation: a, rev, refresh, onChanged }: ViewProps) {
  const canEdit = useCan('marketing:campaign')
  const toast = useToast()
  const navigate = useNavigate()
  const choices = useAutomationChoices(projectId)
  const [open, setOpen] = useState<'edit' | 'run' | 'delete' | null>(null)
  const [busy, setBusy] = useState(false)
  const [ran, setRan] = useState<RunCounts | null>(null)

  const runNow = async () => {
    setBusy(true)
    try {
      setRan(await runAutomationNow(projectId, a.id))
    } catch (error) {
      // A 409 means it was switched off meanwhile: the reload shows where it stands.
      toast(errorMessage(error))
    } finally {
      setBusy(false)
      setOpen(null)
      refresh()
    }
  }

  const destroy = async () => {
    setBusy(true)
    try {
      await deleteAutomation(projectId, a.id)
      toast(`Automation "${a.name}" deleted`)
      navigate('/crm/campaign/automations')
    } catch (error) {
      toast(errorMessage(error))
      setBusy(false)
      setOpen(null)
      refresh()
    }
  }

  const actions = canEdit ? (
    <>
      <ActiveSwitch
        projectId={projectId}
        automation={a}
        onChanged={onChanged}
        onConflict={refresh}
      />
      <Button
        variant="primary"
        disabled={busy || !a.active}
        title={a.active ? undefined : 'Switch it on to run it now.'}
        onClick={() => setOpen('run')}
      >
        <Play size={14} className="mr-2" /> Run now
      </Button>
      <Button onClick={() => setOpen('edit')}>
        <Pencil size={14} className="mr-2" /> Edit
      </Button>
      <Button variant="ghost" onClick={() => setOpen('delete')}>
        <Trash2 size={14} className="mr-2" /> Delete
      </Button>
    </>
  ) : undefined

  return (
    <div className="flex flex-col gap-4">
      <Back />
      <PageHeader
        eyebrow="Automation"
        title={a.name}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            <ActiveBadge active={a.active} />
            <span>
              {a.active
                ? `${a.activatedAt ? `On since ${fmtDayYear(a.activatedAt)}` : 'On'} · ${runsText(a.runsLast7Days)}`
                : 'Off: it does nothing until it is switched on.'}
            </span>
          </span>
        }
        actions={actions}
      />
      {a.description && <p className="text-body text-foreground-body">{a.description}</p>}
      {ran && (
        <p
          role="status"
          aria-label="Ran now"
          className="rounded-card border border-line bg-success-soft/50 px-4 py-3 text-body text-foreground-ink"
        >
          Ran now. {runCountsText(ran)}
        </p>
      )}

      <Summary automation={a} choices={choices} />
      <SavedPreview projectId={projectId} automation={a} rev={rev} />
      <RunHistory projectId={projectId} automation={a} rev={rev} />

      {open === 'edit' && (
        <AutomationDrawer
          projectId={projectId}
          automation={a}
          onClose={() => setOpen(null)}
          onConflict={refresh}
          onSaved={() => {
            toast('Automation saved')
            setOpen(null)
            refresh()
          }}
        />
      )}
      <Modal
        open={open === 'run'}
        title="Run now"
        subtitle={a.name}
        onClose={() => setOpen(null)}
        footer={
          <>
            <Button onClick={() => setOpen(null)}>Not yet</Button>
            <Button variant="primary" disabled={busy} onClick={() => void runNow()}>
              Run now
            </Button>
          </>
        }
      >
        <p className="text-body">
          Run “{a.name}” now on the leads it would catch right now? It handles up to 500 leads at a
          time.
        </p>
      </Modal>
      <Modal
        closeOnBackdrop={false}
        open={open === 'delete'}
        title="Delete automation"
        subtitle={a.name}
        onClose={() => setOpen(null)}
        footer={
          <>
            <Button onClick={() => setOpen(null)}>Cancel</Button>
            <Button variant="danger" disabled={busy} onClick={() => void destroy()}>
              Delete automation
            </Button>
          </>
        }
      >
        <p className="text-body">
          Delete “{a.name}”? It stops for good. Leads keep what it already did.
        </p>
      </Modal>
    </div>
  )
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-[2px]">
      <dt className="text-caption text-foreground-muted">{label}</dt>
      <dd className="text-body text-foreground-ink">{children}</dd>
    </div>
  )
}

/** When it acts, on whom, and what it does, in sentences. */
function Summary({
  automation: a,
  choices,
}: {
  automation: Automation
  choices: AutomationChoices
}) {
  const rules = a.conditions ? describeRules(a.conditions, choices) : []
  return (
    <Card role="region" aria-label="How it works" className="flex flex-col gap-3">
      <h2 className="text-subheading text-foreground-ink">How it works</h2>
      <dl className="flex flex-col gap-3">
        <Item label="When">{triggerText(a.triggerType, a.triggerConfig, choices.segments)}</Item>
        <Item label="Only if">
          {a.conditions && rules.length > 0 ? (
            <span className="flex flex-col gap-2">
              <span className="text-caption text-foreground-muted">{matchText(a.conditions)}</span>
              <ul aria-label="Conditions" className="flex flex-wrap gap-2">
                {rules.map((rule) => (
                  <li key={rule}>
                    <Badge tone="outline">{rule}</Badge>
                  </li>
                ))}
              </ul>
            </span>
          ) : (
            'No conditions: every lead it catches.'
          )}
        </Item>
        <Item label="Then">
          <ol aria-label="Actions" className="flex list-decimal flex-col gap-1 pl-5">
            {a.actions.map((action, i) => (
              <li key={i}>{actionSentence(action, choices)}</li>
            ))}
          </ol>
        </Item>
        {isStateTrigger(a.triggerType) && (
          <Item label="Leads who already matched">
            {a.includeExisting
              ? 'Handled too when it is switched on.'
              : 'Left alone: it only acts on leads who match after it is switched on.'}
          </Item>
        )}
        {a.createdByName && (
          <Item label="Created by">
            {a.createdByName} · {fmtDayYear(a.createdAt)}
          </Item>
        )}
      </dl>
    </Card>
  )
}

function SavedPreview({
  projectId,
  automation: a,
  rev,
}: {
  projectId: string
  automation: Automation
  rev: number
}) {
  const preview = useAsync(`automation-saved-preview:${projectId}:${a.id}:${rev}`, () =>
    previewAutomation(projectId, a.id),
  )
  return (
    <PreviewBox
      label="Who it would catch now"
      triggerType={a.triggerType}
      actions={a.actions}
      preview={preview.data}
      loading={preview.loading && !preview.data}
      error={preview.error}
    />
  )
}

type Filter = RunStatus | 'all'
const FILTERS: readonly { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  ...RUN_STATUSES.map((s) => ({ id: s, label: RUN_STATUS[s].label })),
]

/** Each run's action results; `saved` gives the channel of a message action. */
function Outcome({ run, saved }: { run: AutomationRun; saved: readonly AutomationAction[] }) {
  return (
    <div className="flex flex-col gap-[2px]">
      {run.error && <p className="text-caption text-foreground-body">{run.error}</p>}
      {run.outcome.length > 0 && (
        <ul className="flex flex-col gap-[2px]">
          {run.outcome.map((o, i) => {
            const action = saved[i]?.type === o.action ? saved[i] : { type: o.action as ActionType }
            return (
              <li key={i} className="text-caption text-foreground-body">
                {actionLabel(action)}:{' '}
                <span
                  className={
                    o.result === 'failed'
                      ? 'text-danger'
                      : o.result === 'skipped'
                        ? 'text-foreground-muted'
                        : 'text-success'
                  }
                >
                  {RESULT_LABEL[o.result]}
                </span>
                {o.reason ? ` — ${o.reason}` : ''}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

const PAGE = 25

/** What it did, newest first: the lead, when, what set it off and each action's result. */
function RunHistory({
  projectId,
  automation: a,
  rev,
}: {
  projectId: string
  automation: Automation
  rev: number
}) {
  const [status, setStatus] = useState<Filter>('all')
  const key = `automation-runs:${projectId}:${a.id}:${status}:${rev}`
  const filter = status === 'all' ? null : status
  const first = useAsync(key, () => listRuns(projectId, a.id, { status: filter, limit: PAGE }))
  const [more, setMore] = useState<{ key: string; items: AutomationRun[] } | null>(null)
  const [busy, setBusy] = useState(false)
  const [moreError, setMoreError] = useState('')
  const rows = [...(first.data?.items ?? []), ...(more?.key === key ? more.items : [])]
  const total = first.data?.total ?? 0

  const loadMore = async () => {
    setBusy(true)
    setMoreError('')
    try {
      const page = await listRuns(projectId, a.id, {
        status: filter,
        limit: PAGE,
        offset: rows.length,
      })
      setMore({ key, items: [...(more?.key === key ? more.items : []), ...page.items] })
    } catch (error) {
      setMoreError(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const columns: readonly Column<AutomationRun>[] = [
    {
      id: 'lead',
      header: 'Lead',
      width: 200,
      render: (r) =>
        r.leadName ? (
          <span className="flex flex-col">
            <Link to={`/crm/sales/leads/${r.leadId}`} className="hover:text-brand hover:underline">
              {r.leadName}
            </Link>
            <span className="text-caption font-normal text-foreground-muted">{r.leadNumber}</span>
          </span>
        ) : (
          r.leadNumber
        ),
    },
    { id: 'when', header: 'When', width: 150, render: (r) => fmtDayTime(toLocalMinute(r.ranAt)) },
    { id: 'trigger', header: 'Trigger', render: (r) => runTriggerText(r) },
    {
      id: 'status',
      header: 'Status',
      render: (r) => <Badge tone={RUN_STATUS[r.status].tone}>{RUN_STATUS[r.status].label}</Badge>,
    },
    {
      id: 'outcome',
      header: 'What it did',
      width: 340,
      render: (r) => <Outcome run={r} saved={a.actions} />,
    },
  ]

  return (
    <section aria-label="Run history" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="text-subheading text-foreground-ink">Run history</h2>
        <p className="text-caption text-foreground-muted">
          Each lead it acted on, newest first, with what each action did.
        </p>
      </div>
      <Segmented label="Run status" options={FILTERS} value={status} onChange={setStatus} />
      {first.error && !first.data ? (
        <p className="text-caption text-foreground-muted">
          Could not load the runs. {errorMessage(first.error)}
        </p>
      ) : !first.data ? (
        <p role="status" className="text-caption text-foreground-muted">
          Loading runs…
        </p>
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(r) => r.id}
            emptyMessage={
              status === 'all' ? 'It has not acted on any lead yet.' : 'No run with this status.'
            }
          />
          {total > 0 && (
            <p className="text-caption text-foreground-muted">
              Showing {count(rows.length)} of {count(total)}
            </p>
          )}
          {moreError && <p className="text-caption text-danger">{moreError}</p>}
          {rows.length < total && (
            <Button className="self-center" disabled={busy} onClick={() => void loadMore()}>
              {busy ? 'Loading…' : 'Load more'}
            </Button>
          )}
        </>
      )}
    </section>
  )
}
