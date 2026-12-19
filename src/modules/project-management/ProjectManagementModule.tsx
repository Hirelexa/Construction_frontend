import { useEffect, useState, type ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { errorMessage } from '@shared/api/client'
import { findProjectId } from '@shared/api/projects'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { EmptyState } from '@shared/components'
import { projectManagementItems } from '@shared/layout/navigation'
import { setNavStatuses } from '@shared/layout/navStatus'
import { useProject } from '@shared/project/project'
import { loadSummary, type FoundationSummary } from '@modules/admin/foundation/foundationApi'
import AreaBuildingPage from './AreaBuildingPage'
import SetupOverview from './SetupOverview'
import TeamPage from './TeamPage'
import ReadinessPage from './ReadinessPage'
import RequestsPanel from './RequestsPanel'
import { loadReadinessSummary, type ReadinessSummary } from './readinessApi'
import WorkflowPage from './WorkflowPage'
import { loadWorkflowSummary, type WorkflowSummary } from './workflowApi'

/**
 * Project management, mounted at /project-management/*: the set-up of the project chosen in the
 * top bar, step by step. For the people who manage projects or inventory (the server checks too).
 * The set-up overview and Area & Building Configuration are built; the other pages of Design &
 * engineering come next.
 */
export default function ProjectManagementModule() {
  const project = useProject()
  const canManage = useCan('roles:manage')
  const canStructure = useCan('inventory:manage')

  if (!canManage && !canStructure) {
    // Someone who only decides approvals still gets their own list, where the notices point.
    return (
      <Routes>
        <Route
          path="workflow"
          element={
            <ForProject key={project.id} name={project.name}>
              {(projectId, _summary, changed) => (
                <div className="flex flex-col gap-4">
                  <h2 className="text-heading">My approvals</h2>
                  <RequestsPanel
                    projectId={projectId}
                    workflows={[]}
                    canManage={false}
                    onChanged={changed}
                  />
                </div>
              )}
            </ForProject>
          }
        />
        <Route
          path="*"
          element={
            <p
              role="alert"
              className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger"
            >
              Only the people who manage projects or inventory can open Project management.
            </p>
          }
        />
      </Routes>
    )
  }
  // The set-up overview reads the whole project's figures, which only project managers may.
  const landing = canManage ? 'setup' : 'area'
  return (
    <Routes>
      <Route index element={<Navigate to={`/project-management/${landing}`} replace />} />
      {canManage && (
        <Route
          path="setup"
          element={
            <ForProject key={project.id} name={project.name}>
              {(projectId, summary, _changed, governance) => (
                <SetupOverview
                  projectId={projectId}
                  projectName={project.name}
                  summary={summary}
                  workflow={governance.workflow}
                  readiness={governance.readiness}
                />
              )}
            </ForProject>
          }
        />
      )}
      <Route
        path="area"
        element={
          <ForProject key={project.id} name={project.name}>
            {(projectId, summary, changed) => (
              <AreaBuildingPage
                key={projectId}
                projectId={projectId}
                summary={summary}
                onChanged={changed}
              />
            )}
          </ForProject>
        }
      />
      {canManage && (
        <Route
          path="team"
          element={
            <ForProject key={project.id} name={project.name}>
              {(projectId, summary, changed) => (
                <TeamPage
                  key={projectId}
                  projectId={projectId}
                  summary={summary}
                  onChanged={changed}
                />
              )}
            </ForProject>
          }
        />
      )}
      {canManage && (
        <Route
          path="workflow"
          element={
            <ForProject key={project.id} name={project.name}>
              {(projectId, _summary, changed) => (
                <WorkflowPage key={projectId} projectId={projectId} onChanged={changed} />
              )}
            </ForProject>
          }
        />
      )}
      {canManage && (
        <Route
          path="readiness"
          element={
            <ForProject key={project.id} name={project.name}>
              {(projectId, _summary, changed) => (
                <ReadinessPage key={projectId} projectId={projectId} onChanged={changed} />
              )}
            </ForProject>
          }
        />
      )}
      {canManage && (
        <Route
          path="readiness"
          element={
            <ForProject key={project.id} name={project.name}>
              {(projectId, _summary, changed) => (
                <ReadinessPage key={projectId} projectId={projectId} onChanged={changed} />
              )}
            </ForProject>
          }
        />
      )}
      {projectManagementItems
        .filter((item) => !['area', 'setup', 'team', 'workflow', 'readiness'].includes(item.id))
        .map((item) => (
          <Route
            key={item.id}
            path={item.id}
            element={
              <EmptyState
                title={item.label}
                description="This page of Design & engineering is coming next."
              />
            }
          />
        ))}
      <Route path="*" element={<Navigate to={`/project-management/${landing}`} replace />} />
    </Routes>
  )
}

/**
 * Finds the backend project of the one chosen in the top bar, reads its set-up figures, then shows
 * the page for it. `changed` asks for the figures again after something was saved.
 */
/** The figures of the two Governance pages that are not part of the foundation summary. */
export type Governance = { workflow?: WorkflowSummary; readiness?: ReadinessSummary }

function ForProject({
  name,
  children,
}: {
  name: string
  children: (
    projectId: string,
    summary: FoundationSummary | undefined,
    changed: () => void,
    governance: Governance,
  ) => ReactNode
}) {
  const canManage = useCan('roles:manage')
  const [version, setVersion] = useState(0)
  const found = useAsync(`project-management-project:${name}`, () => findProjectId(name))
  const projectId = found.data ?? undefined
  const summary = useAsync(
    `project-management-summary:${projectId ?? ''}:${version}`,
    () => loadSummary(projectId ?? ''),
    { enabled: canManage && Boolean(projectId) },
  ).data

  // The sidebar's dot beside each page follows what the server counted.
  const workflow = useAsync(
    `project-management-workflow:${projectId ?? ''}:${version}`,
    () => loadWorkflowSummary(projectId ?? ''),
    { enabled: canManage && Boolean(projectId) },
  ).data
  const readiness = useAsync(
    `project-management-readiness:${projectId ?? ''}:${version}`,
    () => loadReadinessSummary(projectId ?? ''),
    { enabled: canManage && Boolean(projectId) },
  ).data
  useEffect(() => {
    if (!summary) return
    setNavStatuses({
      area: summary.area.status,
      team: summary.team.status,
      ...(workflow ? { workflow: workflow.status } : {}),
      ...(readiness ? { readiness: readiness.status } : {}),
    })
  }, [summary, workflow, readiness])

  if (found.error) {
    return <EmptyState title="Could not load the project" description={errorMessage(found.error)} />
  }
  if (!projectId) {
    return found.loading ? (
      <p role="status" className="text-body text-foreground-muted">
        Loading…
      </p>
    ) : (
      <EmptyState
        title={`${name} is not set up in the backend yet`}
        description="Ask an administrator to create the project first."
      />
    )
  }
  return (
    <>{children(projectId, summary, () => setVersion((v) => v + 1), { workflow, readiness })}</>
  )
}
