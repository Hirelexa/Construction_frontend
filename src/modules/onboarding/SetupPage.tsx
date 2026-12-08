import { useState } from 'react'
import { ArrowRight, Building2 } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { isModuleEnabled, portalFor } from '@shared/auth/access'
import { useSession } from '@shared/auth/session'
import { Badge, Button, Card, PageHeader } from '@shared/components'
import { useCan } from '@shared/auth/useCan'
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
  const session = useSession()
  const project = useProject()
  const isAdmin = useCan('roles:manage')
  const hasCrm = isModuleEnabled(session, 'crm')
  const hasHrms = isModuleEnabled(session, 'hrms')
  const [stage, setStage] = useState<Stage>(project.id ? 'structure' : 'project')
  const [refresh, setRefresh] = useState(0)

  if (!isAdmin) {
    if (!project.id) {
      return (
        <section className="flex flex-col gap-5">
          <PageHeader
            eyebrow="Account access"
            title="No project access yet"
            subtitle="Project membership and access to HRMS are separate. Here’s what is available to your account."
          />
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.8fr)]">
            <Card className="border-brand/15 bg-gradient-to-br from-surface to-pale/30">
              <div className="flex items-start gap-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-control bg-brand/10 text-brand">
                  <Building2 size={23} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <Badge tone={hasHrms ? 'success' : 'warning'}>
                    {hasHrms ? 'HRMS access active' : 'No HRMS role assigned'}
                  </Badge>
                  <h2 className="mt-3 text-heading text-foreground-ink">
                    {hasHrms
                      ? 'Your HRMS invitation is ready'
                      : hasCrm
                        ? 'Your project access is pending'
                        : 'Your account needs an access assignment'}
                  </h2>
                  <p className="mt-2 text-body leading-6 text-foreground-body">
                    {hasHrms
                      ? `You have HRMS access${session?.moduleRoleLabels?.hrms ? ` as ${session.moduleRoleLabels.hrms}` : ''}. You can open HRMS without being assigned to a project.`
                      : hasCrm
                        ? 'Your CRM access is active, but no project has been assigned. HRMS access is managed separately from project membership.'
                        : 'No CRM project or HRMS module access is assigned to your account yet.'}
                  </p>
                  {hasHrms && (
                    <Link
                      to={portalFor(session)}
                      className="mt-5 inline-flex items-center gap-2 rounded-control bg-brand px-4 py-2.5 text-body font-semibold text-white transition-colors hover:bg-brand/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                    >
                      Open HRMS workspace
                      <ArrowRight size={16} aria-hidden="true" />
                    </Link>
                  )}
                </div>
              </div>
            </Card>
            <Card>
              <h2 className="text-subheading text-foreground-ink">Access at a glance</h2>
              <dl className="mt-4 divide-y divide-line">
                {[
                  ['Organization role', session?.roleLabel ?? 'Unavailable'],
                  ['CRM access', hasCrm ? 'Active' : 'Not assigned'],
                  [
                    'HRMS access',
                    hasHrms ? (session?.moduleRoleLabels?.hrms ?? 'Active') : 'Not assigned',
                  ],
                  ['Project membership', 'Not assigned'],
                ].map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between gap-3 py-3">
                    <dt className="text-body text-foreground-muted">{label}</dt>
                    <dd className="text-right text-body font-medium text-foreground-ink">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
            </Card>
          </div>
          <Card>
            <h2 className="text-subheading text-foreground-ink">What happens next?</h2>
            <p className="mt-2 text-body leading-6 text-foreground-body">
              {hasHrms
                ? hasCrm
                  ? 'Your HRMS membership is ready to use. If you also need CRM project access, ask your organization administrator to add you to an existing project.'
                  : 'Your HRMS membership is ready to use. If you also need CRM, ask your organization administrator for CRM module access and a project assignment.'
                : hasCrm
                  ? 'Ask your organization administrator to add you to an existing project for CRM access. If you need HRMS, ask them to invite you to the HRMS module with the appropriate role.'
                  : 'Ask your organization administrator to grant access to the CRM or HRMS module you need. CRM project membership is assigned separately.'}
            </p>
          </Card>
        </section>
      )
    }

    return (
      <section>
        <PageHeader eyebrow="Setup" title="Set up your project" />
        <Card>
          <p className="mb-4 text-body text-foreground-muted">
            This is what is left to set up for {project.name}. The head of your organization can
            complete it.
          </p>
          <SetupChecklist projectId={project.id} />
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
