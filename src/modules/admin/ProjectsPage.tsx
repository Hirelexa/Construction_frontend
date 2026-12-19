import { useState } from 'react'
import { FolderPlus } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  Checkbox,
  EmptyState,
  Modal,
  PageHeader,
  useToast,
  type BadgeTone,
} from '@shared/components'
import { setProject } from '@shared/project/project'
import { refreshProjects } from '@shared/project/refreshProjects'
import {
  loadAllProjects,
  updateProject,
  type ProjectDetail,
  type ProjectStatus,
} from '@shared/projects/projectsApi'
import { fmtDayYear } from '@shared/utils/format'
import ProjectForm from './ProjectForm'

const STATUS: Record<ProjectStatus, { label: string; tone: BadgeTone }> = {
  planning: { label: 'Planning', tone: 'info' },
  active: { label: 'Active', tone: 'success' },
  completed: { label: 'Completed', tone: 'neutral' },
  archived: { label: 'Archived', tone: 'outline' },
}

const day = (iso: string | null) => (iso ? fmtDayYear(iso) : '—')

type StatusFilter = 'all' | 'active' | 'inactive'

export default function ProjectsPage() {
  const toast = useToast()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const rawStatus = searchParams.get('status')
  const statusFilter: StatusFilter =
    rawStatus === 'active' || rawStatus === 'inactive' ? rawStatus : 'all'
  const setStatusFilter = (next: StatusFilter) => {
    const params = new URLSearchParams(searchParams)
    if (next === 'all') params.delete('status')
    else params.set('status', next)
    setSearchParams(params, { replace: true })
  }
  const canManage = useCan('roles:manage')
  const [version, setVersion] = useState(0)
  const loaded = useAsync(`projects:${version}`, loadAllProjects)
  const [showArchived, setShowArchived] = useState(false)
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<ProjectDetail | null>(null)
  const [archiving, setArchiving] = useState<ProjectDetail | null>(null)
  const [archiveError, setArchiveError] = useState('')
  const [added, setAdded] = useState<ProjectDetail | null>(null)

  const all = loaded.data ?? []
  const nonArchived = all.filter((p) => p.status !== 'archived')
  const base = showArchived ? all : nonArchived
  const activeCount = base.filter((p) => p.status === 'active').length
  const inactiveCount = base.filter((p) => p.status !== 'active').length
  const visible =
    statusFilter === 'active'
      ? base.filter((p) => p.status === 'active')
      : statusFilter === 'inactive'
        ? base.filter((p) => p.status !== 'active')
        : base
  const hiddenCount = all.length - nonArchived.length

  /** Reload this page's list and the project switcher after a change. */
  const refresh = async () => {
    setVersion((v) => v + 1)
    await refreshProjects().catch(() => undefined)
  }

  const changeStatus = async (project: ProjectDetail, status: ProjectStatus) => {
    try {
      await updateProject(project.id, { status })
    } catch (error) {
      return errorMessage(error)
    }
    await refresh()
    return null
  }

  const restore = async (project: ProjectDetail) => {
    const problem = await changeStatus(project, 'planning')
    toast(problem ?? `${project.name} restored`)
  }

  const archive = async () => {
    if (!archiving) return
    const problem = await changeStatus(archiving, 'archived')
    if (problem) {
      setArchiveError(problem)
      return
    }
    toast(`${archiving.name} archived`)
    setArchiving(null)
  }

  const closeArchive = () => {
    setArchiving(null)
    setArchiveError('')
  }

  const openAdded = (project: ProjectDetail) => {
    setProject(project.id)
    navigate('/crm/dashboard')
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Projects"
        subtitle="The projects of your organization. Archiving a project hides it from the project switcher; nothing is deleted."
        actions={
          canManage && (
            <Button variant="primary" onClick={() => setAdding(true)}>
              <FolderPlus size={14} className="mr-2" /> Add project
            </Button>
          )
        }
      />

      {!canManage && (
        <p className="text-caption text-foreground-muted">
          Only the head of the organization can add or change projects.
        </p>
      )}

      {added && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-success-soft px-3 py-2 text-body text-success"
        >
          <span>{added.name} was added.</span>
          <span className="flex gap-2">
            <Button variant="primary" onClick={() => openAdded(added)}>
              Open project
            </Button>
            <Button onClick={() => setAdded(null)}>Dismiss</Button>
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div role="tablist" aria-label="Project status filter" className="flex flex-wrap gap-2">
            {(
              [
                ['all', `All (${base.length})`],
                ['active', `Active (${activeCount})`],
                ['inactive', `Inactive (${inactiveCount})`],
              ] as const
            ).map(([id, label]) => (
              <Button
                key={id}
                size="sm"
                role="tab"
                aria-selected={statusFilter === id}
                variant={statusFilter === id ? 'primary' : 'outline'}
                onClick={() => setStatusFilter(id)}
              >
                {label}
              </Button>
            ))}
          </div>
          <Checkbox
            label="Show archived"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
          />
        </div>
        {loaded.data && (
          <p className="text-caption text-foreground-muted">
            {visible.length} {visible.length === 1 ? 'project' : 'projects'}
            {!showArchived && hiddenCount > 0 && ` (${hiddenCount} archived hidden)`}
          </p>
        )}
      </div>

      {loaded.error !== undefined ? (
        <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger">
          Could not load the projects. {errorMessage(loaded.error)}
        </p>
      ) : !loaded.data ? (
        <p className="text-body text-foreground-muted">Loading projects…</p>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<FolderPlus size={28} />}
          title={
            all.length === 0
              ? 'No projects yet'
              : base.length === 0
                ? 'No active projects'
                : statusFilter === 'active'
                  ? 'No active projects'
                  : 'No inactive projects'
          }
          description={
            all.length === 0
              ? 'Add your first project to start setting it up.'
              : base.length === 0
                ? 'All projects are archived. Show archived projects to restore one.'
                : 'No projects match this status filter.'
          }
          action={
            canManage && all.length === 0 ? (
              <Button variant="primary" onClick={() => setAdding(true)}>
                Add project
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card padded={false} className="overflow-hidden">
          <div className="thin-scroll overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-body">
              <thead>
                <tr className="text-label uppercase text-foreground-muted">
                  {['Project', 'City', 'Status', 'Launch', 'Possession', ''].map((h) => (
                    <th key={h} className="border-b border-line px-4 py-2 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((p) => (
                  <tr key={p.id} className="border-b border-line">
                    <td className="px-4 py-3">
                      {canManage ? (
                        <Link
                          to={`/admin/projects/${p.id}/general`}
                          className="text-subheading text-brand hover:underline"
                        >
                          {p.name}
                        </Link>
                      ) : (
                        <div className="text-subheading">{p.name}</div>
                      )}
                      <div className="text-caption text-foreground-muted">{p.code}</div>
                    </td>
                    <td className="px-4 py-3">{p.city || '—'}</td>
                    <td className="px-4 py-3">
                      <Badge tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Badge>
                    </td>
                    <td className="px-4 py-3 text-foreground-muted">{day(p.launch_date)}</td>
                    <td className="px-4 py-3 text-foreground-muted">{day(p.possession_date)}</td>
                    <td className="px-4 py-3">
                      {canManage && (
                        <div className="flex justify-end gap-2">
                          <Button aria-label={`Edit ${p.name}`} onClick={() => setEditing(p)}>
                            Edit
                          </Button>
                          {p.status === 'archived' ? (
                            <Button
                              aria-label={`Restore ${p.name}`}
                              onClick={() => void restore(p)}
                            >
                              Restore
                            </Button>
                          ) : (
                            <Button
                              aria-label={`Archive ${p.name}`}
                              onClick={() => setArchiving(p)}
                            >
                              Archive
                            </Button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={adding} title="Add project" onClose={() => setAdding(false)}>
        <ProjectForm
          onCancel={() => setAdding(false)}
          onSaved={(project) => {
            setAdding(false)
            setAdded(project)
            void refresh()
          }}
        />
      </Modal>

      <Modal open={editing !== null} title="Edit project" onClose={() => setEditing(null)}>
        {editing && (
          <ProjectForm
            initial={editing}
            onCancel={() => setEditing(null)}
            onSaved={(project) => {
              setEditing(null)
              toast(`${project.name} saved`)
              void refresh()
            }}
          />
        )}
      </Modal>

      <Modal
        closeOnBackdrop={false}
        open={archiving !== null}
        title="Archive this project?"
        onClose={closeArchive}
      >
        {archiving && (
          <div className="flex flex-col gap-3">
            <p className="text-body text-foreground-body">
              {archiving.name} will disappear from the project switcher, but it keeps all its data.
              You can restore it at any time from this page.
            </p>
            {archiveError && (
              <p
                role="alert"
                className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
              >
                {archiveError}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button onClick={closeArchive}>Cancel</Button>
              <Button variant="primary" onClick={() => void archive()}>
                Archive project
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
