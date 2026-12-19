import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { CircleCheck, Download, Lock, Plus } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import {
  Badge,
  Button,
  Card,
  Drawer,
  EmptyState,
  FormField,
  Input,
  ProgressBar,
  SearchField,
  Select,
  Tabs,
  Textarea,
  useToast,
  type BadgeTone,
} from '@shared/components'
import { fmtDayTime, toLocalMinute } from '@shared/utils/format'
import FoundationFrame from '@modules/admin/foundation/FoundationFrame'
import { downloadCsv } from './csv'
import {
  activateProject,
  addReview,
  assessReadiness,
  createGate,
  deleteGate,
  loadActivationHistory,
  loadReadiness,
  requestActivation,
  saveGate,
  type Activation,
  type ActivationEvent,
  type EventStatus,
  type Gate,
  type GateKind,
  type GateStatus,
} from './readinessApi'

const TABS = [
  { id: 'checklist', label: 'Readiness checklist' },
  { id: 'history', label: 'Activation history' },
] as const

const PAGE = 10
const ALL = 'All statuses'

const GATE_WORDS: Record<GateStatus, string> = {
  complete: 'Complete',
  under_review: 'Under review',
  pending: 'Pending',
}
const GATE_TONE: Record<GateStatus, BadgeTone> = {
  complete: 'success',
  under_review: 'info',
  pending: 'warning',
}
const EVENT_WORDS: Record<EventStatus, string> = {
  complete: 'Complete',
  ready: 'Ready',
  pending: 'Pending',
  blocked: 'Blocked',
}
const EVENT_TONE: Record<EventStatus, BadgeTone> = {
  complete: 'success',
  ready: 'success',
  pending: 'warning',
  blocked: 'danger',
}
const KIND_WORDS: Record<GateKind, string> = {
  computed: 'Clears itself from the project’s records.',
  approval: 'Clears when its approval request is approved in Workflow & Approvals.',
  manual: 'Someone attests it, with the evidence.',
}

const when = (iso: string): string => fmtDayTime(toLocalMinute(iso))

/** Where each gate is worked on, so a gate that is not clear points at the page that clears it. */
const gateLink = (key: string, projectId: string): string | null => {
  const admin = `/admin/projects/${projectId}`
  switch (key) {
    case 'general':
      return `${admin}/general`
    case 'land':
      return `${admin}/land`
    case 'approvals':
      return `${admin}/approvals`
    case 'inventory':
      return '/project-management/area'
    case 'team':
      return '/project-management/team'
    case 'legal':
    case 'area':
    case 'design':
    case 'budget':
      return '/project-management/workflow'
    default:
      return null
  }
}

function activationTone(a: Activation): { tone: BadgeTone; word: string } {
  if (a.activated) return { tone: 'success', word: 'Active' }
  if (a.can_activate) return { tone: 'success', word: 'Ready to activate' }
  if (a.request_status === 'pending') return { tone: 'info', word: 'Waiting for approval' }
  if (a.can_request) return { tone: 'info', word: 'Ready to request' }
  return { tone: 'danger', word: 'Blocked' }
}

const pageOf = <T,>(rows: readonly T[], page: number): T[] =>
  rows.slice(page * PAGE, page * PAGE + PAGE)

type ReadinessPageProps = {
  projectId: string
  /** Called after something changed, so the sidebar's dot can follow. */
  onChanged: () => void
}

/** The gates a project has to pass, and its activation once they all do. */
export default function ReadinessPage({ projectId, onChanged }: ReadinessPageProps) {
  const toast = useToast()
  const [tab, setTab] = useState<string>('checklist')
  const [version, setVersion] = useState(0)
  const [gateDrawer, setGateDrawer] = useState<Gate | 'new' | null>(null)
  const [eventDrawer, setEventDrawer] = useState<ActivationEvent | 'new' | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [text, setText] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(0)
  const readiness = useAsync(`readiness:${projectId}:${version}`, () => loadReadiness(projectId))
  const history = useAsync(`readiness-history:${projectId}:${version}`, () =>
    loadActivationHistory(projectId),
  )
  const data = readiness.data
  const a = data?.activation
  const state = a ? activationTone(a) : undefined
  const open = data ? data.gates.filter((g) => g.mandatory && !g.cleared).length : 0

  const changed = () => {
    setVersion((v) => v + 1)
    onChanged()
  }
  const resetFilters = () => {
    setText('')
    setStatus('')
    setPage(0)
  }

  const act = async (run: () => Promise<unknown>, done: string) => {
    setBusy(true)
    setProblem('')
    try {
      await run()
      toast(done)
      changed()
    } catch (e) {
      setProblem(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const evaluate = async () => {
    setBusy(true)
    setProblem('')
    try {
      const result = await assessReadiness(projectId)
      const left = result.mandatory - result.cleared
      toast(
        left > 0
          ? `${left} mandatory ${left === 1 ? 'gate remains' : 'gates remain'}. Activation blocked.`
          : 'Every mandatory gate is clear.',
      )
      changed()
    } catch (e) {
      setProblem(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const needle = text.trim().toLowerCase()
  const gates = (data?.gates ?? []).filter(
    (g) =>
      (!needle ||
        [g.title, g.code, g.responsible, g.evidence ?? '', g.detail]
          .join(' ')
          .toLowerCase()
          .includes(needle)) &&
      (!status || g.status === status),
  )
  const events = (history.data ?? []).filter(
    (e) =>
      (!needle ||
        [e.summary, e.code, e.actor_name, e.decision ?? '']
          .join(' ')
          .toLowerCase()
          .includes(needle)) &&
      (!status || e.status === status),
  )
  const rows = tab === 'checklist' ? gates : events
  const last = Math.max(0, Math.ceil(rows.length / PAGE) - 1)
  const shown = Math.min(page, last)
  const filtered = needle !== '' || status !== ''

  const exportCsv = () => {
    if (tab === 'checklist') {
      downloadCsv(
        'Readiness checklist.csv',
        ['Gate / dependency', 'Code', 'Responsible', 'Mandatory', 'Evidence', 'Status'],
        gates.map((g) => [
          g.title,
          g.code,
          g.responsible,
          g.mandatory ? 'Yes' : 'No',
          g.evidence ?? '',
          GATE_WORDS[g.status],
        ]),
      )
    } else {
      downloadCsv(
        'Activation history.csv',
        ['Event / reference', 'Code', 'Actor', 'Date', 'Decision', 'Status'],
        events.map((e) => [
          e.summary,
          e.code,
          e.actor_name,
          when(e.created_at),
          e.decision ?? '',
          e.status ? EVENT_WORDS[e.status] : '',
        ]),
      )
    }
    toast('CSV exported')
  }

  const statusOptions =
    tab === 'checklist'
      ? (Object.entries(GATE_WORDS) as [string, string][])
      : (Object.entries(EVENT_WORDS) as [string, string][])

  return (
    <FoundationFrame
      title="Readiness & Activation"
      description="Readiness gates, dependencies & activation"
      status={
        data
          ? a?.activated
            ? 'complete'
            : data.gates.some((g) => g.cleared)
              ? 'in_progress'
              : 'not_started'
          : undefined
      }
      figures={
        data &&
        a && [
          {
            label: 'Readiness gates',
            value: String(data.gates.length),
            note: 'Activation checklist',
          },
          { label: 'Cleared', value: String(data.cleared), note: 'Verified dependencies' },
          { label: 'Action required', value: String(open), note: 'Open critical items' },
          {
            label: 'Activation',
            value: state?.word ?? '',
            note: a.activated ? 'The project is active' : 'Until mandatory gates pass',
          },
        ]
      }
      note="A project can be activated only when every mandatory gate passes and the activation has been approved by the people the workflow names. Each built-in gate is read from the project's records each time, so it cannot say more than the records do."
    >
      {readiness.error !== undefined && !data && (
        <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger">
          Could not load the readiness. {errorMessage(readiness.error)}
        </p>
      )}
      {data && a && state && (
        <Card className="flex flex-col gap-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="flex h-9 w-9 items-center justify-center rounded-control bg-warning-soft text-warning"
              >
                <Lock size={18} />
              </span>
              <div>
                <h3 className="text-subheading">Activation control</h3>
                <p className="text-caption text-foreground-muted">
                  Complete all mandatory gates before release
                </p>
              </div>
            </div>
            <Button size="sm" disabled={busy} onClick={() => void evaluate()}>
              <CircleCheck size={14} className="mr-1" /> Evaluate readiness
            </Button>
          </div>
          <ProgressBar
            value={data.mandatory === 0 ? 0 : Math.round((data.cleared / data.mandatory) * 100)}
            tone="mint"
            label="Mandatory gates cleared"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-body font-semibold">
              {data.cleared} of {data.mandatory} mandatory gates cleared
            </p>
            <Badge tone={state.tone}>{state.word}</Badge>
          </div>
          {a.blocked_by && <p className="text-body text-foreground-muted">{a.blocked_by}</p>}
          {problem && (
            <p
              role="alert"
              className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
            >
              {problem}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {a.can_request && (
              <Button
                variant="primary"
                disabled={busy}
                onClick={() => void act(() => requestActivation(projectId), 'Activation requested')}
              >
                Request activation
              </Button>
            )}
            {a.can_activate && (
              <Button
                variant="primary"
                disabled={busy}
                onClick={() => void act(() => activateProject(projectId), 'Project activated')}
              >
                Activate project
              </Button>
            )}
            {a.request_status === 'pending' && (
              <Link to="/project-management/workflow">
                <Button>Open approvals</Button>
              </Link>
            )}
          </div>
        </Card>
      )}
      <Tabs
        variant="line"
        label="Readiness & Activation sections"
        items={TABS.map(({ id, label }) => ({ id, label }))}
        active={tab}
        onChange={(id) => {
          setTab(id)
          resetFilters()
        }}
      />

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-subheading">
              {tab === 'checklist' ? 'Readiness checklist' : 'Activation history'}
            </h3>
            <p className="text-caption text-foreground-muted">
              {rows.length} {rows.length === 1 ? 'record' : 'records'}
            </p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" onClick={exportCsv}>
              <Download size={14} className="mr-1" /> Export CSV
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => (tab === 'checklist' ? setGateDrawer('new') : setEventDrawer('new'))}
            >
              <Plus size={14} className="mr-1" /> {tab === 'checklist' ? 'Add gate' : 'Add review'}
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SearchField
            className="max-w-[260px] flex-1"
            placeholder="Search records..."
            aria-label="Search records"
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              setPage(0)
            }}
            onClear={() => {
              setText('')
              setPage(0)
            }}
          />
          <Select
            className="max-w-[180px]"
            aria-label="Filter by status"
            options={[ALL, ...statusOptions.map(([, label]) => label)]}
            value={statusOptions.find(([value]) => value === status)?.[1] ?? ALL}
            onChange={(e) => {
              setStatus(statusOptions.find(([, label]) => label === e.target.value)?.[0] ?? '')
              setPage(0)
            }}
          />
          <Button size="sm" disabled={!filtered} onClick={resetFilters}>
            Clear filters
          </Button>
        </div>

        {tab === 'checklist' ? (
          !data ? (
            <p role="status" className="px-1 py-6 text-center text-body text-foreground-muted">
              Loading…
            </p>
          ) : gates.length === 0 ? (
            <EmptyState title="No records found" description="Try clearing the filters." />
          ) : (
            <Card padded={false} className="overflow-hidden">
              <div className="thin-scroll overflow-x-auto">
                <table
                  aria-label="Readiness checklist"
                  className="w-full min-w-[860px] text-left text-body"
                >
                  <thead>
                    <tr className="border-b border-line bg-neutral-soft text-caption text-foreground-muted">
                      {[
                        'Gate / dependency',
                        'Responsible',
                        'Mandatory',
                        'Evidence',
                        'Status',
                        'Action',
                      ].map((h) => (
                        <th key={h} className="px-4 py-2 font-semibold">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {pageOf(gates, shown).map((gate) => {
                      const link = gateLink(gate.key, projectId)
                      return (
                        <tr key={gate.key} className="border-b border-line last:border-0">
                          <td className="px-4 py-3">
                            <p className="font-semibold">{gate.title}</p>
                            <p className="text-caption text-foreground-muted">
                              {gate.code} · {gate.detail}
                            </p>
                          </td>
                          <td className="px-4 py-3">{gate.responsible}</td>
                          <td className="px-4 py-3">{gate.mandatory ? 'Yes' : 'No'}</td>
                          <td className="px-4 py-3">{gate.evidence ?? '—'}</td>
                          <td className="px-4 py-3">
                            <Badge tone={GATE_TONE[gate.status]}>{GATE_WORDS[gate.status]}</Badge>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex gap-1">
                              {link && !gate.cleared && (
                                <Link to={link}>
                                  <Button size="sm">Open</Button>
                                </Link>
                              )}
                              <Button size="sm" onClick={() => setGateDrawer(gate)}>
                                View / edit
                              </Button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <Footer shown={shown} total={gates.length} last={last} onPage={setPage} />
            </Card>
          )
        ) : !history.data ? (
          <p role="status" className="px-1 py-6 text-center text-body text-foreground-muted">
            Loading…
          </p>
        ) : events.length === 0 ? (
          <EmptyState
            title={filtered ? 'No records found' : 'No activation history yet'}
            description={
              filtered
                ? 'Try clearing the filters.'
                : 'Use “Add review” to write down a review of the project’s readiness.'
            }
          />
        ) : (
          <Card padded={false} className="overflow-hidden">
            <div className="thin-scroll overflow-x-auto">
              <table
                aria-label="Activation history"
                className="w-full min-w-[760px] text-left text-body"
              >
                <thead>
                  <tr className="border-b border-line bg-neutral-soft text-caption text-foreground-muted">
                    {['Event / reference', 'Actor', 'Date', 'Decision', 'Status', 'Action'].map(
                      (h) => (
                        <th key={h} className="px-4 py-2 font-semibold">
                          {h}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {pageOf(events, shown).map((event) => (
                    <tr key={event.id} className="border-b border-line last:border-0">
                      <td className="px-4 py-3">
                        <p className="font-semibold">{event.summary}</p>
                        <p className="text-caption text-foreground-muted">{event.code}</p>
                      </td>
                      <td className="px-4 py-3">{event.actor_name}</td>
                      <td className="px-4 py-3">{when(event.created_at)}</td>
                      <td className="px-4 py-3">{event.decision ?? '—'}</td>
                      <td className="px-4 py-3">
                        {event.status ? (
                          <Badge tone={EVENT_TONE[event.status]}>{EVENT_WORDS[event.status]}</Badge>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Button size="sm" onClick={() => setEventDrawer(event)}>
                          View
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Footer shown={shown} total={events.length} last={last} onPage={setPage} />
          </Card>
        )}
      </div>

      {gateDrawer && (
        <GateDrawer
          key={gateDrawer === 'new' ? 'new' : gateDrawer.key}
          projectId={projectId}
          gate={gateDrawer === 'new' ? null : gateDrawer}
          onClose={() => setGateDrawer(null)}
          onSaved={changed}
        />
      )}
      {eventDrawer && (
        <EventDrawer
          key={eventDrawer === 'new' ? 'new' : eventDrawer.id}
          projectId={projectId}
          event={eventDrawer === 'new' ? null : eventDrawer}
          onClose={() => setEventDrawer(null)}
          onSaved={changed}
        />
      )}
    </FoundationFrame>
  )
}

function Footer({
  shown,
  total,
  last,
  onPage,
}: {
  shown: number
  total: number
  last: number
  onPage: (page: number) => void
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2 text-caption text-foreground-muted">
      <span>
        Showing {total === 0 ? 0 : shown * PAGE + 1}–{Math.min((shown + 1) * PAGE, total)} of{' '}
        {total}
      </span>
      <div className="flex gap-2">
        <Button size="sm" disabled={shown === 0} onClick={() => onPage(shown - 1)}>
          Previous
        </Button>
        <Button size="sm" disabled={shown >= last} onClick={() => onPage(shown + 1)}>
          Next
        </Button>
      </div>
    </div>
  )
}

function GateDrawer({
  projectId,
  gate,
  onClose,
  onSaved,
}: {
  projectId: string
  /** The gate being changed; null adds a gate of the project's own. */
  gate: Gate | null
  onClose: () => void
  onSaved: () => void
}) {
  const toast = useToast()
  const adding = gate === null
  const manual = adding || gate.can_attest
  const [title, setTitle] = useState(gate?.title ?? '')
  const [mandatory, setMandatory] = useState(gate && !gate.mandatory ? 'No' : 'Yes')
  const [responsible, setResponsible] = useState(gate?.responsible ?? '')
  const [verifier, setVerifier] = useState(gate?.verifier ?? '')
  const [due, setDue] = useState(gate?.due_date ?? '')
  const [evidence, setEvidence] = useState(gate?.kind === 'approval' ? '' : (gate?.evidence ?? ''))
  const [notes, setNotes] = useState(gate?.notes ?? '')
  const [attested, setAttested] = useState(gate?.attested ? 'Yes' : 'No')
  const [submitted, setSubmitted] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const titleMissing = (adding || gate.custom) && !title.trim()

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setSubmitted(true)
    setProblem('')
    if (titleMissing) return
    setBusy(true)
    try {
      const body = {
        mandatory: mandatory === 'Yes',
        responsible: responsible.trim() || null,
        verifier: verifier.trim() || null,
        due_date: due || null,
        evidence: evidence.trim() || null,
        notes: notes.trim() || null,
        attested: manual && attested === 'Yes',
      }
      if (adding) await createGate(projectId, { ...body, title: title.trim() })
      else
        await saveGate(projectId, gate.key, { ...body, title: gate.custom ? title.trim() : null })
      toast(adding ? 'Gate added' : 'Gate saved')
      onSaved()
      onClose()
    } catch (e) {
      setProblem(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!gate) return
    setBusy(true)
    setProblem('')
    try {
      await deleteGate(projectId, gate.key)
      toast('Gate removed')
      onSaved()
      onClose()
    } catch (e) {
      setConfirming(false)
      setProblem(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Drawer
      open
      title={adding ? 'Add gate' : 'Record details'}
      subtitle={gate ? `${gate.title} • ${gate.code}` : undefined}
      onClose={onClose}
      closeOnBackdrop={!busy}
      footer={
        <div className="flex w-full items-center gap-2">
          {gate?.custom &&
            (confirming ? (
              <>
                <Button disabled={busy} onClick={() => void remove()}>
                  Yes, remove
                </Button>
                <Button disabled={busy} onClick={() => setConfirming(false)}>
                  Keep
                </Button>
              </>
            ) : (
              <Button disabled={busy} onClick={() => setConfirming(true)}>
                Remove
              </Button>
            ))}
          <span className="flex-1" />
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form="gate-form" variant="primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save record'}
          </Button>
        </div>
      }
    >
      <form id="gate-form" noValidate onSubmit={save} className="flex flex-col gap-3">
        {gate && (
          <div className="rounded-control bg-neutral-soft px-3 py-2">
            <p className="text-body font-semibold">{gate.detail}</p>
            <p className="text-caption text-foreground-muted">
              {gate.custom ? KIND_WORDS.manual : KIND_WORDS[gate.kind]}
            </p>
          </div>
        )}
        {(adding || gate.custom) && (
          <FormField
            label="Gate / dependency"
            required
            error={submitted && titleMissing ? 'Enter the gate.' : undefined}
          >
            <Input maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} />
          </FormField>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Responsible">
            <Input
              maxLength={120}
              value={responsible}
              onChange={(e) => setResponsible(e.target.value)}
            />
          </FormField>
          <FormField label="Verifier">
            <Input maxLength={120} value={verifier} onChange={(e) => setVerifier(e.target.value)} />
          </FormField>
          <FormField label="Mandatory">
            <Select
              options={['Yes', 'No']}
              value={mandatory}
              onChange={(e) => setMandatory(e.target.value)}
            />
          </FormField>
          <FormField label="Due date">
            <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          </FormField>
          {manual && (
            <>
              <FormField label="Evidence" required={attested === 'Yes'}>
                <Input
                  maxLength={300}
                  value={evidence}
                  onChange={(e) => setEvidence(e.target.value)}
                />
              </FormField>
              <FormField label="Attested">
                <Select
                  options={['Yes', 'No']}
                  value={attested}
                  onChange={(e) => setAttested(e.target.value)}
                />
              </FormField>
            </>
          )}
        </div>
        <FormField label="Verification notes">
          <Textarea
            rows={3}
            maxLength={4000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </FormField>
        {problem && (
          <p
            role="alert"
            className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
          >
            {problem}
          </p>
        )}
      </form>
    </Drawer>
  )
}

const REVIEW_STATUS: readonly (readonly [EventStatus, string])[] = [
  ['complete', 'Complete'],
  ['ready', 'Ready'],
  ['pending', 'Pending'],
  ['blocked', 'Blocked'],
]

function EventDrawer({
  projectId,
  event,
  onClose,
  onSaved,
}: {
  projectId: string
  /** The entry being looked at (history is never changed); null writes a new review. */
  event: ActivationEvent | null
  onClose: () => void
  onSaved: () => void
}) {
  const toast = useToast()
  const [summary, setSummary] = useState('')
  const [decision, setDecision] = useState('')
  const [status, setStatus] = useState<EventStatus>('complete')
  const [notes, setNotes] = useState('')
  const [evidence, setEvidence] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  if (event) {
    return (
      <Drawer open title="Record details" subtitle={event.code} onClose={onClose}>
        <dl className="flex flex-col gap-3">
          {[
            ['Event / reference', event.summary],
            ['Actor', event.actor_name],
            ['Date', when(event.created_at)],
            ['Decision', event.decision ?? '—'],
            ['Status', event.status ? EVENT_WORDS[event.status] : '—'],
            ['Evidence reference', event.evidence ?? '—'],
            ['Decision notes', event.notes ?? '—'],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-caption text-foreground-muted">{label}</dt>
              <dd className="whitespace-pre-wrap text-body font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-caption text-foreground-muted">
          The history is a record: an entry is never changed or removed.
        </p>
      </Drawer>
    )
  }

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setSubmitted(true)
    setProblem('')
    if (!summary.trim()) return
    setBusy(true)
    try {
      await addReview(projectId, {
        summary: summary.trim(),
        decision: decision.trim() || null,
        status,
        notes: notes.trim() || null,
        evidence: evidence.trim() || null,
      })
      toast('Review added')
      onSaved()
      onClose()
    } catch (err) {
      setProblem(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Drawer
      open
      title="Add review"
      onClose={onClose}
      closeOnBackdrop={!busy}
      footer={
        <div className="flex w-full items-center justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form="review-form" variant="primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save record'}
          </Button>
        </div>
      }
    >
      <form id="review-form" noValidate onSubmit={save} className="flex flex-col gap-3">
        <FormField
          label="Event / reference"
          required
          error={submitted && !summary.trim() ? 'Enter the event.' : undefined}
        >
          <Input maxLength={160} value={summary} onChange={(e) => setSummary(e.target.value)} />
        </FormField>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Decision">
            <Input maxLength={120} value={decision} onChange={(e) => setDecision(e.target.value)} />
          </FormField>
          <FormField label="Status">
            <Select
              options={REVIEW_STATUS.map(([, label]) => label)}
              value={REVIEW_STATUS.find(([value]) => value === status)?.[1] ?? ''}
              onChange={(e) =>
                setStatus(
                  REVIEW_STATUS.find(([, label]) => label === e.target.value)?.[0] ?? status,
                )
              }
            />
          </FormField>
        </div>
        <FormField label="Evidence reference">
          <Input maxLength={300} value={evidence} onChange={(e) => setEvidence(e.target.value)} />
        </FormField>
        <FormField label="Decision notes">
          <Textarea
            rows={4}
            maxLength={4000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </FormField>
        {problem && (
          <p
            role="alert"
            className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
          >
            {problem}
          </p>
        )}
      </form>
    </Drawer>
  )
}
