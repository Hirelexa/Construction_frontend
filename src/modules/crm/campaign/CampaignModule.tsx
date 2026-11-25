import { Navigate, NavLink, Route, Routes } from 'react-router-dom'
import { errorMessage } from '@shared/api/client'
import { findProjectId } from '@shared/api/projects'
import { useAsync } from '@shared/api/useAsync'
import { Card, EmptyState, PageHeader } from '@shared/components'
import { useProject } from '@shared/project/project'
import { cn } from '@shared/utils/cn'
import AnalyticsPage from './AnalyticsPage'
import AutomationDetailPage from './AutomationDetailPage'
import AutomationsPage from './AutomationsPage'
import CampaignDetailPage from './CampaignDetailPage'
import CampaignsPage from './CampaignsPage'
import ListDetailPage from './ListDetailPage'
import ListsPage from './ListsPage'
import ScoringPage from './ScoringPage'
import SegmentDetailPage from './SegmentDetailPage'
import SegmentsPage from './SegmentsPage'
import TemplatesPage from './TemplatesPage'

const TABS = [
  ['Lists', '/campaign/lists'],
  ['Segments', '/campaign/segments'],
  ['Campaigns', '/campaign/campaigns'],
  ['Automations', '/campaign/automations'],
  ['Templates', '/campaign/templates'],
  ['Scoring', '/campaign/scoring'],
  ['Analytics', '/campaign/analytics'],
] as const

/**
 * Campaign routes, mounted at /campaign/* by the app: lists and segments of the project's leads,
 * the campaigns planned and tracked with them, the automations that act on leads by themselves, and
 * the analytics of the leads they bring.
 */
export default function CampaignModule() {
  const project = useProject()
  return (
    <div className="flex flex-col gap-4">
      <nav
        aria-label="Campaign sections"
        className="inline-flex w-fit gap-1 rounded-full border border-line bg-surface p-[3px]"
      >
        {TABS.map(([label, to]) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                'rounded-full px-[14px] py-[6px] text-caption font-medium',
                isActive ? 'bg-pale text-brand' : 'text-foreground-body',
              )
            }
          >
            {label}
          </NavLink>
        ))}
      </nav>
      {/* Keyed by project so switching projects starts a fresh load. */}
      <ProjectRoutes key={project.id} name={project.name} />
    </div>
  )
}

function ProjectRoutes({ name }: { name: string }) {
  const found = useAsync(`project:${name}`, () => findProjectId(name))
  const projectId = found.data
  if (projectId) {
    return (
      <Routes>
        <Route index element={<Navigate to="lists" replace />} />
        <Route path="lists" element={<ListsPage projectId={projectId} projectName={name} />} />
        <Route path="lists/:listId" element={<ListDetailPage projectId={projectId} />} />
        <Route
          path="segments"
          element={<SegmentsPage projectId={projectId} projectName={name} />}
        />
        <Route path="segments/:segmentId" element={<SegmentDetailPage projectId={projectId} />} />
        <Route
          path="campaigns"
          element={<CampaignsPage projectId={projectId} projectName={name} />}
        />
        <Route
          path="campaigns/:campaignId"
          element={<CampaignDetailPage projectId={projectId} />}
        />
        <Route
          path="automations"
          element={<AutomationsPage projectId={projectId} projectName={name} />}
        />
        <Route
          path="automations/:automationId"
          element={<AutomationDetailPage projectId={projectId} />}
        />
        <Route
          path="templates"
          element={<TemplatesPage projectId={projectId} projectName={name} />}
        />
        <Route path="scoring" element={<ScoringPage projectId={projectId} projectName={name} />} />
        <Route
          path="analytics"
          element={<AnalyticsPage projectId={projectId} projectName={name} />}
        />
        <Route path="*" element={<Navigate to="lists" replace />} />
      </Routes>
    )
  }
  return (
    <div className="flex flex-col gap-4">
      <PageHeader eyebrow="Campaign" title="Lists, segments and campaigns" />
      {found.error ? (
        <EmptyState title="Could not load the project" description={errorMessage(found.error)} />
      ) : found.loading ? (
        <Card>
          <p role="status" className="text-body text-foreground-muted">
            Loading…
          </p>
        </Card>
      ) : (
        <EmptyState
          title={`${name} is not set up in the backend yet`}
          description="Ask an administrator to create the project before grouping its leads or planning campaigns."
        />
      )}
    </div>
  )
}
