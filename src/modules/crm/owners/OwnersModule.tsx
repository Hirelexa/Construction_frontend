import { Navigate, NavLink, Route, Routes } from 'react-router-dom'
import { EmptyState } from '@shared/components'
import { useProject } from '@shared/project/project'
import { cn } from '@shared/utils/cn'
import BookingsPage from './BookingsPage'
import BookingWorkflowPage from './BookingWorkflowPage'
import { LoadError, Loading } from './controls'
import DirectoryPage from './DirectoryPage'
import { useBackendProject } from './hooks'
import CommunicationPage from './CommunicationPage'
import OverdueUnitsPage from './OverdueUnitsPage'
import OwnerListPage from './OwnerListPage'
import SnagsPage from './SnagsPage'

const TABS = [
  ['Bookings', '/crm/owners/bookings'],
  ['Workflow & handover', '/crm/owners/workflow'],
  ['Snags & requests', '/crm/owners/snags'],
  ['Owner directory', '/crm/owners/directory'],
  ['Owner list', '/crm/owners/list'],
  ['Communication', '/crm/owners/communication'],
  ['Overdue units', '/crm/owners/overdue'],
] as const

/** Owners routes, mounted at /owners/* by the app. */
export default function OwnersModule() {
  const project = useProject()
  return (
    <div className="flex flex-col gap-4">
      <nav
        aria-label="Owners sections"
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
  const project = useBackendProject(name)
  if (project.status === 'loading') return <Loading>Loading owners…</Loading>
  if (project.status === 'no-project') {
    return (
      <EmptyState
        title={`${name} is not set up in the backend yet`}
        description="Ask an administrator to create the project before recording its owners."
      />
    )
  }
  if (project.status === 'error') {
    return <LoadError title="Could not load the owners" message={project.message} />
  }
  return (
    <Routes>
      <Route index element={<Navigate to="bookings" replace />} />
      <Route
        path="bookings"
        element={<BookingsPage projectId={project.projectId} projectName={name} />}
      />
      <Route path="workflow" element={<BookingWorkflowPage projectId={project.projectId} />} />
      <Route path="snags" element={<SnagsPage projectId={project.projectId} />} />
      <Route
        path="directory"
        element={<DirectoryPage projectId={project.projectId} projectName={name} />}
      />
      <Route
        path="list"
        element={<OwnerListPage projectId={project.projectId} projectName={name} />}
      />
      <Route path="communication" element={<CommunicationPage projectId={project.projectId} />} />
      <Route path="overdue" element={<OverdueUnitsPage projectId={project.projectId} />} />
      <Route path="*" element={<Navigate to="/crm/owners/bookings" replace />} />
    </Routes>
  )
}
