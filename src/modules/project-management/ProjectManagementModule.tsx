import PaymentRulesPage from './planning/payment-rules/PaymentRulesPage'
import { useState, type ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { errorMessage } from '@shared/api/client'
import { findProjectId } from '@shared/api/projects'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { EmptyState } from '@shared/components'
import { useProject } from '@shared/project/project'
import ApprovalsPage from '@modules/admin/foundation/ApprovalsPage'
import LandPage from '@modules/admin/foundation/LandPage'
import LegalPage from '@modules/admin/foundation/LegalPage'
import { loadSummary, type FoundationSummary } from '@modules/admin/foundation/foundationApi'
import { PageShimmer } from '@shared/components/LoadingShimmer'
import AreaBuildingPage from './AreaBuildingPage'
import DesignPlanningPage from './DesignPlanningPage'
import GeneralPage from './GeneralPage'
import CommercialMortgagePage from './planning/commercial-mortgage/CommercialMortgagePage'
import ConstructionPlanningPage from './planning/construction-planning/ConstructionPlanningPage'
import CostCodesFinancePage from './planning/cost-codes/CostCodesFinancePage'
import FeasibilityBudgetPage from './planning/feasibility-budget/FeasibilityBudgetPage'
import PropertyInventoryPage from './planning/property-inventory/PropertyInventoryPage'
import SetupOverview from './SetupOverview'
import TeamPage from './TeamPage'
import ReadinessPage from './ReadinessPage'
import RequestsPanel from './RequestsPanel'
import { loadReadinessSummary, type ReadinessSummary } from './readinessApi'
import TechnicalSpecsPage from './TechnicalSpecsPage'
import UnitSchedulesPage from './UnitSchedulesPage'
import WorkflowPage from './WorkflowPage'
import { loadWorkflowSummary, type WorkflowSummary } from './workflowApi'

/**
 * How long the set-up figures (foundation, workflow, readiness, planning) are used without asking
 * again. They change when someone saves, and a save ends this early (see `useAsync`).
 */
const SUMMARY_FRESH_MS = 120_000

/** The Planning & Commercial pages, by their address segment (the nav item's id). */
const PLANNING_PAGES: Record<string, (props: { projectId: string }) => ReactNode> = {
  'property-inventory': PropertyInventoryPage,
  'construction-planning': ConstructionPlanningPage,
  'feasibility-budget': FeasibilityBudgetPage,
  'cost-codes': CostCodesFinancePage,
  'commercial-mortgage': CommercialMortgagePage,
  'payment-rules': PaymentRulesPage,
}

/**
 * Project management, mounted at /project-management/*: the set-up of the project chosen in the
 * top bar, step by step. For the people who manage projects or inventory (the server checks too).
 * The set-up overview, the four Foundation pages (General Information, Land & Ownership, Legal
 * Documentation, Liaisoning & Approvals), the pages of Design & engineering (Area & Building Configuration, Design &
 * Product Planning, Technical Specifications and Unit & Opening Schedules), the five Planning &
 * Commercial pages, and Governance & activation (Project Team, Workflow & Approvals, Readiness &
 * Activation).
 */
export default function ProjectManagementModule() {
  const project = useProject()
  const canManage = useCan('roles:manage')
  const canStructure = useCan('inventory:manage')
  // Billing & Payment Rules is gated by the server on billing_rules:view (the sidebar and the page
  // say the same), not on managing the project: a project manager holds it without roles:manage.
  const canViewPaymentRules = useCan('billing_rules:view')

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
        {canViewPaymentRules && (
          <Route
            path="payment-rules"
            element={
              <ForProject key={project.id} name={project.name}>
                {(projectId) => <PaymentRulesPage key={projectId} projectId={projectId} />}
              </ForProject>
            }
          />
        )}
        <Route
          path="*"
          element={
            <p
              role="alert"
              className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger"
            >
              Only the people who manage projects or inventory can open Project setup.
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
              {(projectId, summary, _changed, governance, problem) => (
                <SetupOverview
                  projectId={projectId}
                  projectName={project.name}
                  summary={summary}
                  problem={problem}
                  workflow={governance.workflow}
                  readiness={governance.readiness}
                  workflowProblem={governance.workflowProblem}
                  readinessProblem={governance.readinessProblem}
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
        <>
          <Route
            path="general"
            element={
              <ForProject key={project.id} name={project.name}>
                {(projectId, _summary, changed) => (
                  <GeneralPage key={projectId} projectId={projectId} onChanged={changed} />
                )}
              </ForProject>
            }
          />
          <Route
            path="land"
            element={
              <ForProject key={project.id} name={project.name}>
                {(projectId, summary, changed) => (
                  <LandPage
                    key={projectId}
                    projectId={projectId}
                    summary={summary}
                    onChanged={changed}
                  />
                )}
              </ForProject>
            }
          />
          <Route
            path="legal"
            element={
              <ForProject key={project.id} name={project.name}>
                {(projectId, summary, changed) => (
                  <LegalPage
                    key={projectId}
                    projectId={projectId}
                    summary={summary}
                    onChanged={changed}
                  />
                )}
              </ForProject>
            }
          />
          <Route
            path="approvals"
            element={
              <ForProject key={project.id} name={project.name}>
                {(projectId, summary, changed) => (
                  <ApprovalsPage
                    key={projectId}
                    projectId={projectId}
                    summary={summary}
                    onChanged={changed}
                  />
                )}
              </ForProject>
            }
          />
        </>
      )}
      {Object.entries(PLANNING_PAGES)
        .filter(([path]) => canManage || (path === 'payment-rules' && canViewPaymentRules))
        .map(([path, Page]) => (
          <Route
            key={path}
            path={path}
            element={
              <ForProject key={project.id} name={project.name}>
                {(projectId) => <Page key={projectId} projectId={projectId} />}
              </ForProject>
            }
          />
        ))}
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
        <>
          <Route
            path="design-planning"
            element={
              <ForProject key={project.id} name={project.name}>
                {(projectId, summary, changed) => (
                  <DesignPlanningPage
                    key={projectId}
                    projectId={projectId}
                    summary={summary}
                    onChanged={changed}
                  />
                )}
              </ForProject>
            }
          />
          <Route
            path="technical-specifications"
            element={
              <ForProject key={project.id} name={project.name}>
                {(projectId, summary, changed) => (
                  <TechnicalSpecsPage
                    key={projectId}
                    projectId={projectId}
                    summary={summary}
                    onChanged={changed}
                  />
                )}
              </ForProject>
            }
          />
          <Route
            path="unit-schedules"
            element={
              <ForProject key={project.id} name={project.name}>
                {(projectId, summary, changed) => (
                  <UnitSchedulesPage
                    key={projectId}
                    projectId={projectId}
                    summary={summary}
                    onChanged={changed}
                  />
                )}
              </ForProject>
            }
          />
        </>
      )}
      <Route path="*" element={<Navigate to={`/project-management/${landing}`} replace />} />
    </Routes>
  )
}

/**
 * Finds the backend project of the one chosen in the top bar, reads its set-up figures, then shows
 * the page for it. `changed` asks for the figures again after something was saved.
 */
/** The figures of the two Governance pages that are not part of the foundation summary. */
export type Governance = {
  workflow?: WorkflowSummary
  readiness?: ReadinessSummary
  workflowProblem?: string
  readinessProblem?: string
}

function ForProject({
  name,
  children,
}: {
  name: string
  children: (
    projectId: string,
    summary: FoundationSummary | undefined,
    changed: () => void,
    /** Why the set-up figures could not be read, when they could not. */
    governance: Governance,
    problem?: string,
  ) => ReactNode
}) {
  const canManage = useCan('roles:manage')
  const [version, setVersion] = useState(0)
  const found = useAsync(`project-management-project:${name}`, () => findProjectId(name))
  const projectId = found.data ?? undefined
  const read = useAsync(
    `project-management-summary:${projectId ?? ''}:${version}`,
    () => loadSummary(projectId ?? ''),
    { enabled: canManage && Boolean(projectId), freshFor: SUMMARY_FRESH_MS },
  )
  const summary = read.data
  const problem = read.error !== undefined && !summary ? errorMessage(read.error) : undefined

  // The set-up overview shows where the two Governance pages stand.
  const workflowRead = useAsync(
    `project-management-workflow:${projectId ?? ''}:${version}`,
    () => loadWorkflowSummary(projectId ?? ''),
    { enabled: canManage && Boolean(projectId), freshFor: SUMMARY_FRESH_MS },
  )
  const readinessRead = useAsync(
    `project-management-readiness:${projectId ?? ''}:${version}`,
    () => loadReadinessSummary(projectId ?? ''),
    { enabled: canManage && Boolean(projectId), freshFor: SUMMARY_FRESH_MS },
  )
  const governance: Governance = {
    workflow: workflowRead.data,
    readiness: readinessRead.data,
    workflowProblem:
      !workflowRead.data && workflowRead.error !== undefined
        ? errorMessage(workflowRead.error)
        : undefined,
    readinessProblem:
      !readinessRead.data && readinessRead.error !== undefined
        ? errorMessage(readinessRead.error)
        : undefined,
  }

  if (found.error) {
    return <EmptyState title="Could not load the project" description={errorMessage(found.error)} />
  }
  if (!projectId) {
    return found.loading ? (
      <PageShimmer label="Loading project details" />
    ) : (
      <EmptyState
        title={`${name} is not set up in the backend yet`}
        description="Ask an administrator to create the project first."
      />
    )
  }
  return <>{children(projectId, summary, () => setVersion((v) => v + 1), governance, problem)}</>
}
