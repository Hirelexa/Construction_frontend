import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Pencil, Percent, Plus } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  Select,
  StackedBar,
  useToast,
} from '@shared/components'
import { useProject } from '@shared/project/project'
import { fmtDayYear } from '@shared/utils/format'
import { listProjects, listRules, type Rule } from './api'
import { BASIS_LABEL, TRIGGER_LABEL, pctText } from './format'
import RuleDrawer from './RuleDrawer'

const SEGMENT = ['bg-brand', 'bg-mint', 'bg-peach', 'bg-lavender', 'bg-teal']

const localToday = () => {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function period(
  rule: Rule,
  today: string,
): { text: string; badge: string; tone: 'success' | 'info' | 'neutral' } {
  const range = `${fmtDayYear(rule.from)} – ${rule.to ? `until ${fmtDayYear(rule.to)}` : 'open ended'}`
  if (rule.from > today)
    return { text: range, badge: `Starts ${fmtDayYear(rule.from)}`, tone: 'info' }
  if (rule.to && rule.to <= today) return { text: range, badge: 'Ended', tone: 'neutral' }
  return { text: range, badge: 'In effect', tone: 'success' }
}

function RuleCard({ rule, onEdit }: { rule: Rule; onEdit?: () => void }) {
  const p = period(rule, localToday())
  return (
    <Card className="flex flex-col gap-3" aria-label={`Rule ${rule.name}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate text-heading">{rule.name}</h2>
          <div className="mt-1 flex flex-wrap gap-1">
            {rule.isDefault && <Badge tone="dark">Default</Badge>}
            <Badge tone={p.tone}>{p.badge}</Badge>
          </div>
        </div>
        {onEdit && (
          <Button onClick={onEdit} aria-label={`Edit ${rule.name}`}>
            <Pencil size={13} className="mr-2" /> Edit
          </Button>
        )}
      </div>
      <div className="flex items-baseline gap-2">
        <span className="text-stat text-foreground-ink">{pctText(rule.rate)}</span>
        <span className="text-body text-foreground-muted">
          of {BASIS_LABEL[rule.basis].toLowerCase()} · GST {pctText(rule.gst)}
        </span>
      </div>
      <p className="text-caption text-foreground-muted">{p.text}</p>
      <StackedBar
        segments={rule.tranches.map((t, i) => ({
          value: Number(t.share),
          className: SEGMENT[i % SEGMENT.length],
          label: `${t.label}: ${pctText(t.share)}`,
        }))}
      />
      <ul className="flex flex-col gap-1">
        {rule.tranches.map((t, i) => (
          <li key={t.label} className="flex items-center justify-between gap-2 text-body">
            <span className="flex min-w-0 items-center gap-2">
              <span
                className={`h-[10px] w-[10px] shrink-0 rounded-[3px] ${SEGMENT[i % SEGMENT.length]}`}
              />
              <span className="truncate">{t.label}</span>
              <span className="text-caption text-foreground-muted">{TRIGGER_LABEL[t.trigger]}</span>
            </span>
            <span className="font-semibold">{pctText(t.share)}</span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

/** Commission rules, per project: the rate, the basis, GST, and the tranches it is paid in. */
export default function CommissionRulesPage() {
  const toast = useToast()
  const canManage = useCan('partners:manage')
  const selectedProject = useProject()
  const [params, setParams] = useSearchParams()
  const projects = useAsync('projects', listProjects)
  const list = projects.data ?? []
  const byName = list.find(
    (p) => p.name.trim().toLowerCase() === selectedProject.name.toLowerCase(),
  )
  const project = list.find((p) => p.id === params.get('project')) ?? byName ?? list[0]

  const [version, setVersion] = useState(0)
  const rules = useAsync(`rules|${project?.id ?? ''}|${version}`, () =>
    project ? listRules(project.id) : Promise.resolve([]),
  )
  const [editing, setEditing] = useState<Rule | 'new' | null>(null)

  const header = (
    <PageHeader
      eyebrow="Partners"
      title="Commission rules"
      subtitle="What a partner earns on a booking in each project, and when it is paid. Editing a rule changes only commissions created afterwards."
      actions={
        project && canManage ? (
          <Button variant="primary" onClick={() => setEditing('new')}>
            <Plus size={14} className="mr-2" /> New rule
          </Button>
        ) : undefined
      }
    />
  )

  if (projects.error) {
    return (
      <div className="flex flex-col gap-4">
        {header}
        <p role="alert" className="text-body text-danger">
          Could not load projects. {errorMessage(projects.error)}
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {header}

      {projects.loading && !projects.data ? (
        <p className="text-body text-foreground-muted">Loading projects…</p>
      ) : !project ? (
        <EmptyState
          title="No projects yet"
          description="Commission rules belong to a project. Create a project first."
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-body text-foreground-muted">Project</span>
            <div className="w-[240px]">
              <Select
                aria-label="Project"
                options={list.map((p) => p.name)}
                value={project.name}
                onChange={(e) => {
                  const next = list.find((p) => p.name === e.target.value)
                  if (next) setParams({ project: next.id }, { replace: true })
                }}
              />
            </div>
          </div>

          {rules.error ? (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-control bg-danger-soft px-3 py-2 text-body text-danger"
            >
              <span>Could not load the rules. {errorMessage(rules.error)}</span>
              <Button onClick={() => setVersion((v) => v + 1)}>Try again</Button>
            </div>
          ) : rules.loading && !rules.data ? (
            <p className="text-body text-foreground-muted">Loading rules…</p>
          ) : (rules.data ?? []).length === 0 ? (
            <EmptyState
              icon={<Percent size={28} />}
              title={`No commission rules for ${project.name}`}
              description="Add a default rule so bookings that come through a partner earn a commission."
              action={
                canManage ? (
                  <Button variant="primary" onClick={() => setEditing('new')}>
                    <Plus size={14} className="mr-2" /> New rule
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid gap-grid md:grid-cols-2 xl:grid-cols-3">
              {(rules.data ?? []).map((r) => (
                <RuleCard
                  key={r.id}
                  rule={r}
                  onEdit={canManage ? () => setEditing(r) : undefined}
                />
              ))}
            </div>
          )}

          {editing && (
            <RuleDrawer
              projectId={project.id}
              projectName={project.name}
              rule={editing === 'new' ? null : editing}
              onClose={() => setEditing(null)}
              onSaved={(r) => {
                setEditing(null)
                setVersion((v) => v + 1)
                toast(editing === 'new' ? `Rule ${r.name} created` : `Rule ${r.name} saved`)
              }}
            />
          )}
        </>
      )}
    </div>
  )
}
