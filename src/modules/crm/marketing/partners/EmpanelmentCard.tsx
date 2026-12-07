import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Pencil } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { Badge, Button, Card, Checkbox, Modal, Select } from '@shared/components'
import {
  listProjects,
  listRules,
  setProjects,
  type Empanelment,
  type Partner,
  type Project,
  type Rule,
} from './api'

const DEFAULT_RULE = 'Project default rule'

/** Rules of several projects, keyed by project id. */
async function rulesFor(projectIds: string[]): Promise<Record<string, Rule[]>> {
  const lists = await Promise.all(projectIds.map((id) => listRules(id)))
  return Object.fromEntries(projectIds.map((id, i) => [id, lists[i]]))
}

/** The projects a partner may work on, each with its commission rule or the project's default. */
export default function EmpanelmentCard({
  partner,
  onSaved,
}: {
  partner: Partner
  onSaved: (p: Partner) => void
}) {
  const canManage = useCan('partners:manage')
  const [editing, setEditing] = useState(false)
  const projects = useAsync('projects', listProjects)
  const ids = partner.projects.map((e) => e.projectId)
  const rules = useAsync(`rules|${ids.join(',')}`, () => rulesFor(ids))
  const name = (id: string) => projects.data?.find((p) => p.id === id)?.name ?? 'Project'
  const ruleName = (e: Empanelment) =>
    e.ruleId
      ? (rules.data?.[e.projectId]?.find((r) => r.id === e.ruleId)?.name ?? 'Own rule')
      : DEFAULT_RULE
  const editable = canManage && partner.status !== 'terminated'

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-heading">Empanelled projects</h2>
        {editable && (
          <Button size="md" onClick={() => setEditing(true)} aria-label="Edit projects">
            <Pencil size={13} className="mr-2" /> Edit
          </Button>
        )}
      </div>
      {partner.projects.length === 0 ? (
        <p className="text-body text-foreground-muted">
          {partner.status === 'terminated'
            ? 'A terminated partner cannot be empanelled.'
            : 'Not empanelled for any project yet. Leads and bookings can name a partner only in projects they are empanelled for.'}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {partner.projects.map((e) => (
            <li
              key={e.projectId}
              className="flex items-start justify-between gap-2 rounded-control border border-line p-3"
            >
              <div className="min-w-0">
                <div className="truncate text-subheading">{name(e.projectId)}</div>
                <div className="text-caption text-foreground-muted">{ruleName(e)}</div>
              </div>
              <Badge tone={e.active ? 'success' : 'neutral'}>
                {e.active ? 'Active' : 'Paused'}
              </Badge>
            </li>
          ))}
        </ul>
      )}
      <Link
        to="/crm/marketing/partners/commission-rules"
        className="text-caption font-semibold text-brand"
      >
        Commission rules by project
      </Link>
      {editing && projects.data && (
        <EmpanelmentModal
          partner={partner}
          projects={projects.data}
          onClose={() => setEditing(false)}
          onSaved={(p) => {
            setEditing(false)
            onSaved(p)
          }}
        />
      )}
    </Card>
  )
}

function EmpanelmentModal({
  partner,
  projects,
  onClose,
  onSaved,
}: {
  partner: Partner
  projects: Project[]
  onClose: () => void
  onSaved: (p: Partner) => void
}) {
  const [draft, setDraft] = useState<Empanelment[]>(partner.projects)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const rules = useAsync(`rules|all|${projects.map((p) => p.id).join(',')}`, () =>
    rulesFor(projects.map((p) => p.id)),
  )
  const find = (id: string) => draft.find((e) => e.projectId === id)
  const change = (id: string, patch: Partial<Empanelment>) =>
    setDraft((d) => d.map((e) => (e.projectId === id ? { ...e, ...patch } : e)))
  const toggle = (id: string) =>
    setDraft((d) =>
      d.some((e) => e.projectId === id)
        ? d.filter((e) => e.projectId !== id)
        : [...d, { projectId: id, ruleId: null, active: true }],
    )

  const save = async () => {
    setBusy(true)
    setError('')
    try {
      onSaved(await setProjects(partner.id, draft))
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      title="Empanelled projects"
      subtitle={`${partner.name} · ${partner.code}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy} onClick={() => void save()}>
            {busy ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-caption text-foreground-muted">
          Without a rule of their own, a partner earns the project’s default rule on the booking
          date.
        </p>
        {projects.length === 0 && (
          <p className="text-body text-foreground-muted">No projects yet.</p>
        )}
        <ul className="flex flex-col gap-2">
          {projects.map((project) => {
            const e = find(project.id)
            const options = rules.data?.[project.id] ?? []
            return (
              <li
                key={project.id}
                className="flex flex-col gap-2 rounded-control border border-line p-3"
              >
                <Checkbox
                  label={<span className="text-subheading">{project.name}</span>}
                  aria-label={`Empanel for ${project.name}`}
                  checked={!!e}
                  onChange={() => toggle(project.id)}
                />
                {e && (
                  <div className="flex flex-wrap items-center gap-3 pl-6">
                    <div className="min-w-[220px] flex-1">
                      <Select
                        aria-label={`Commission rule for ${project.name}`}
                        options={[DEFAULT_RULE, ...options.map((r) => r.name)]}
                        value={options.find((r) => r.id === e.ruleId)?.name ?? DEFAULT_RULE}
                        onChange={(ev) =>
                          change(project.id, {
                            ruleId: options.find((r) => r.name === ev.target.value)?.id ?? null,
                          })
                        }
                      />
                    </div>
                    <Checkbox
                      label="Active"
                      checked={e.active}
                      onChange={(ev) => change(project.id, { active: ev.target.checked })}
                    />
                  </div>
                )}
              </li>
            )
          })}
        </ul>
        {error && (
          <p role="alert" className="text-body text-danger">
            {error}
          </p>
        )}
      </div>
    </Modal>
  )
}
