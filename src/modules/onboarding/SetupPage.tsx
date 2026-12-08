import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Card, PageHeader } from '@shared/components'
import { useCan, useIsOrgAdmin } from '@shared/auth/useCan'
import { setProject, useProject } from '@shared/project/project'
import { refreshProjects } from '@shared/project/refreshProjects'
import ProjectForm from '@modules/admin/ProjectForm'
import { SetupChecklist, StructureStep } from '@modules/setup'

type Stage = 'project' | 'structure' | 'finish'

const STAGES: readonly [Stage, string][] = [
  ['project', '1. Your project'],
  ['structure', '2. Towers and flats'],
  ['finish', '3. What is left'],
]

function Steps({ stage }: { stage: Stage }) {
  return (
    <ol className="mb-5 flex flex-wrap gap-2" aria-label="Setup steps">
      {STAGES.map(([id, label]) => (
        <li
          key={id}
          aria-current={id === stage ? 'step' : undefined}
          className={
            id === stage
              ? 'rounded-control bg-pale px-3 py-1 text-body font-semibold text-brand'
              : 'rounded-control border border-line px-3 py-1 text-body text-foreground-muted'
          }
        >
          {label}
        </li>
      ))}
    </ol>
  )
}

/**
 * First-time setup. A company that has just registered has no project, so the head of the
 * organization adds the first one here, then its towers and flats, then sees what is left
 * (parking, bank account, payment plan). It can be left and resumed: the page always starts at
 * the first step that still needs doing.
 */
export default function SetupPage() {
  const navigate = useNavigate()
  const project = useProject()
  const orgAdmin = useIsOrgAdmin()
  const isAdmin = useCan('roles:manage') || orgAdmin
  const [stage, setStage] = useState<Stage>(project.id ? 'structure' : 'project')
  const [refresh, setRefresh] = useState(0)

  if (!isAdmin) {
    return (
      <section>
        <PageHeader eyebrow="Setup" title="Set up your project" />
        <Card>
          {project.id ? (
            <>
              <p className="mb-4 text-body text-foreground-muted">
                This is what is left to set up for {project.name}. The head of your organization can
                complete it.
              </p>
              <SetupChecklist projectId={project.id} />
            </>
          ) : (
            <p className="text-body text-foreground-muted">
              You are not a member of any project in this organization yet. Ask the head of your
              organization to add you to a project (or to create one), then come back.
            </p>
          )}
        </Card>
      </section>
    )
  }

  const afterProject = async (saved: { id: string }) => {
    await refreshProjects()
    setProject(saved.id)
    setStage('structure')
  }

  return (
    <section>
      <PageHeader
        eyebrow="Setup"
        title={project.id ? `Set up ${project.name}` : 'Add your first project'}
        subtitle="A few quick steps. You can stop at any time and pick up from Settings later."
      />
      <Steps stage={stage} />
      <Card>
        {stage === 'project' && (
          <ProjectForm submitLabel="Create project" onSaved={(p) => void afterProject(p)} />
        )}
        {stage === 'structure' && project.id && (
          <div className="flex flex-col gap-4">
            <StructureStep
              projectId={project.id}
              onDone={() => {
                setRefresh((n) => n + 1)
                setStage('finish')
              }}
            />
            <div className="flex justify-end">
              <Button onClick={() => setStage('finish')}>Skip for now</Button>
            </div>
          </div>
        )}
        {stage === 'finish' && project.id && (
          <div className="flex flex-col gap-4">
            <SetupChecklist projectId={project.id} refreshToken={refresh} />
            <div className="flex flex-wrap justify-between gap-2">
              <Button onClick={() => setStage('structure')}>Back to towers and flats</Button>
              <Button variant="primary" onClick={() => navigate('/crm/dashboard')}>
                Go to the dashboard
              </Button>
            </div>
          </div>
        )}
      </Card>
    </section>
  )
}
