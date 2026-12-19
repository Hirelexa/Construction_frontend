import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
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
  Select,
  Tabs,
  Textarea,
  useToast,
  type BadgeTone,
} from '@shared/components'
import { fmtDayTime, toLocalMinute } from '@shared/utils/format'
import FoundationFrame from '@modules/admin/foundation/FoundationFrame'
import {
  activateProject,
  loadActivationHistory,
  loadReadiness,
  requestActivation,
  saveGate,
  type Activation,
  type Gate,
  type GateKind,
  type GateStatus,
} from './readinessApi'

const TABS = [
  { id: 'checklist', label: 'Readiness checklist' },
  { id: 'history', label: 'Activation history' },
] as const

const STATUS_WORDS: Record<GateStatus, string> = {
  complete: 'Complete',
  under_review: 'Under review',
  pending: 'Pending',
}
const STATUS_TONE: Record<GateStatus, BadgeTone> = {
  complete: 'success',
  under_review: 'info',
  pending: 'warning',
}
const KIND_WORDS: Record<GateKind, string> = {
  computed: 'Clears itself from the project’s records.',
  approval: 'Clears when its approval request is approved in Workflow & Approvals.',
  manual: 'Someone attests it, with the evidence.',
}
const EVENT_WORDS: Record<string, string> = {
  attested: 'Attested',
  withdrawn: 'Withdrawn',
  requested: 'Requested',
  activated: 'Activated',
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
    case 'cost_codes':
      return null
    default:
      return '/project-management/workflow'
  }
}

function activationTone(a: Activation): { tone: BadgeTone; word: string } {
  if (a.activated) return { tone: 'success', word: 'Active' }
  if (a.can_activate) return { tone: 'success', word: 'Ready to activate' }
  if (a.request_status === 'pending') return { tone: 'info', word: 'Waiting for approval' }
  if (a.can_request) return { tone: 'info', word: 'Ready to request' }
  return { tone: 'warning', word: 'Blocked' }
}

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
  const [editing, setEditing] = useState<Gate | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const readiness = useAsync(`readiness:${projectId}:${version}`, () => loadReadiness(projectId))
  const history = useAsync(`readiness-history:${projectId}:${version}`, () =>
    loadActivationHistory(projectId),
  )
  const data = readiness.data
  const open = data ? data.gates.filter((g) => g.mandatory && !g.cleared).length : 0

  const changed = () => {
    setVersion((v) => v + 1)
    onChanged()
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

  const a = data?.activation
  const state = a ? activationTone(a) : undefined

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
          {
            label: 'Cleared',
            value: String(data.cleared),
            note: `of ${data.mandatory} mandatory gates`,
          },
          {
            label: 'Action required',
            value: String(open),
            note: open > 0 ? 'Open mandatory gates' : 'Nothing open',
          },
          { label: 'Activation', value: state?.word ?? '', note: `Project is ${a.project_status}` },
        ]
      }
      note="A project can be activated only when every mandatory gate passes and the activation has been approved by the people the workflow names. Each gate is read from the project's records each time, so it cannot say more than the records do."
    >
      {readiness.error !== undefined && !data && (
        <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger">
          Could not load the readiness. {errorMessage(readiness.error)}
        </p>
      )}
      {data && a && state && (
        <Card className="flex flex-col gap-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-subheading">Activation control</h3>
              <p className="text-caption text-foreground-muted">
                Complete all mandatory gates before release
              </p>
            </div>
            <Badge tone={state.tone}>{state.word}</Badge>
          </div>
          <ProgressBar
            value={data.mandatory === 0 ? 0 : Math.round((data.cleared / data.mandatory) * 100)}
            tone="mint"
            label="Mandatory gates cleared"
          />
          <p className="text-body font-semibold">
            {data.cleared} of {data.mandatory} mandatory gates cleared
          </p>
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
        onChange={setTab}
      />
      {tab === 'checklist' ? (
        !data ? (
          <p role="status" className="px-1 py-6 text-center text-body text-foreground-muted">
            Loading…
          </p>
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
                      '',
                    ].map((h) => (
                      <th key={h} className="px-4 py-2 font-semibold">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.gates.map((gate) => {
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
                          <Badge tone={STATUS_TONE[gate.status]}>{STATUS_WORDS[gate.status]}</Badge>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-1">
                            {link && !gate.cleared && (
                              <Link to={link}>
                                <Button size="sm">Open</Button>
                              </Link>
                            )}
                            <Button size="sm" onClick={() => setEditing(gate)}>
                              Details
                            </Button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )
      ) : !history.data ? (
        <p role="status" className="px-1 py-6 text-center text-body text-foreground-muted">
          Loading…
        </p>
      ) : history.data.length === 0 ? (
        <EmptyState
          title="No activation history yet"
          description="Attestations, the activation request and the activation itself are recorded here."
        />
      ) : (
        <Card padded={false} className="overflow-hidden">
          <ol>
            {history.data.map((event) => (
              <li
                key={event.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 last:border-0"
              >
                <div>
                  <p className="font-semibold">{event.summary}</p>
                  <p className="text-caption text-foreground-muted">
                    {event.actor_name} · {when(event.created_at)}
                  </p>
                </div>
                <Badge tone={event.kind === 'activated' ? 'success' : 'neutral'}>
                  {EVENT_WORDS[event.kind] ?? event.kind}
                </Badge>
              </li>
            ))}
          </ol>
        </Card>
      )}
      {editing && (
        <GateDrawer
          key={editing.key}
          projectId={projectId}
          gate={editing}
          onClose={() => setEditing(null)}
          onSaved={changed}
        />
      )}
    </FoundationFrame>
  )
}

function GateDrawer({
  projectId,
  gate,
  onClose,
  onSaved,
}: {
  projectId: string
  gate: Gate
  onClose: () => void
  onSaved: () => void
}) {
  const toast = useToast()
  const [mandatory, setMandatory] = useState(gate.mandatory ? 'Yes' : 'No')
  const [responsible, setResponsible] = useState(gate.responsible)
  const [due, setDue] = useState(gate.due_date ?? '')
  const [evidence, setEvidence] = useState(gate.kind === 'approval' ? '' : (gate.evidence ?? ''))
  const [notes, setNotes] = useState(gate.notes ?? '')
  const [attested, setAttested] = useState(gate.attested ? 'Yes' : 'No')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setProblem('')
    try {
      await saveGate(projectId, gate.key, {
        mandatory: mandatory === 'Yes',
        responsible: responsible.trim() || null,
        due_date: due || null,
        evidence: evidence.trim() || null,
        notes: notes.trim() || null,
        attested: gate.can_attest && attested === 'Yes',
      })
      toast('Gate saved')
      onSaved()
      onClose()
    } catch (e) {
      setProblem(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Drawer
      open
      title={gate.title}
      subtitle={gate.code}
      onClose={onClose}
      closeOnBackdrop={!busy}
      footer={
        <div className="flex w-full items-center justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form="gate-form" variant="primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save gate'}
          </Button>
        </div>
      }
    >
      <form id="gate-form" noValidate onSubmit={save} className="flex flex-col gap-3">
        <div className="rounded-control bg-neutral-soft px-3 py-2">
          <p className="text-body font-semibold">{gate.detail}</p>
          <p className="text-caption text-foreground-muted">{KIND_WORDS[gate.kind]}</p>
        </div>
        <FormField label="Responsible">
          <Input
            maxLength={120}
            value={responsible}
            onChange={(e) => setResponsible(e.target.value)}
          />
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
        {gate.can_attest && (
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
        <FormField label="Notes">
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
