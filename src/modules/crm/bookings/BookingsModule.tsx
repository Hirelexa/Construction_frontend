import { NavLink, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { Card, EmptyState, ToastProvider } from '@shared/components'
import { useProject } from '@shared/project/project'
import { cn } from '@shared/utils/cn'
import CarParkingPage from '../inventory/CarParkingPage'
import InventoryListPage from '../inventory/InventoryListPage'
import InventoryPage from '../inventory/InventoryPage'
import MilestonesPage from '../inventory/MilestonesPage'
import OwnersBookingsPage from '../owners/BookingsPage'
import CommunicationPage from '../owners/CommunicationPage'
import DirectoryPage from '../owners/DirectoryPage'
import OverdueUnitsPage from '../owners/OverdueUnitsPage'
import OwnerListPage from '../owners/OwnerListPage'
import { useBackendProject } from '../owners/hooks'
import { useLiveProject } from '../sales/liveLeads'
import DocumentsPage from '../sales/pages/DocumentsPage'

const TABS = [
  ['Bookings', '/crm/bookings', true],
  ['Owners list', '/crm/bookings/owners', false],
  ['Owner directory', '/crm/bookings/directory', false],
  ['Inventory', '/crm/bookings/inventory', false],
  ['Car parking', '/crm/bookings/parking', false],
  ['Milestones', '/crm/bookings/milestones', false],
  ['Documents', '/crm/bookings/documents', false],
  ['Communication', '/crm/bookings/communication', false],
  ['Overdue units', '/crm/bookings/overdue', false],
] as const

function ProjectSlot({
  projectName,
  render,
}: {
  projectName: string
  render: (projectId: string) => React.ReactNode
}) {
  const backend = useBackendProject(projectName)
  if (backend.status === 'loading') {
    return (
      <Card>
        <p className="text-body text-foreground-muted">Loading project data…</p>
      </Card>
    )
  }
  if (backend.status === 'error') {
    return <EmptyState title="Could not load project data" description={backend.message} />
  }
  if (backend.status === 'no-project') {
    return (
      <EmptyState
        title="No project found"
        description={`No backend project matching "${projectName}" was found.`}
      />
    )
  }
  return <>{render(backend.projectId)}</>
}

function DocumentsOutlet() {
  const { state: liveState } = useLiveProject()
  return <Outlet context={liveState} />
}

/** Consolidated Bookings hub (/bookings/*) combining Bookings, Owners list, Inventory, Parking, Milestones and Documents. */
export default function BookingsModule() {
  const project = useProject()
  return (
    <ToastProvider>
      <div className="flex flex-col gap-4">
        <nav
          aria-label="Bookings sections"
          className="inline-flex w-fit flex-wrap gap-1 rounded-full border border-line bg-surface p-[3px]"
        >
          {TABS.map(([label, to, end]) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'rounded-full px-3.5 py-1.5 text-caption transition-colors',
                  isActive
                    ? 'bg-brand font-medium text-white shadow-sm'
                    : 'text-foreground-muted hover:text-foreground',
                )
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
        <Routes>
          <Route
            index
            element={
              <ProjectSlot
                projectName={project.name}
                render={(projectId) => (
                  <OwnersBookingsPage projectId={projectId} projectName={project.name} />
                )}
              />
            }
          />
          <Route
            path="owners"
            element={
              <ProjectSlot
                projectName={project.name}
                render={(projectId) => (
                  <OwnerListPage projectId={projectId} projectName={project.name} />
                )}
              />
            }
          />
          <Route
            path="directory"
            element={
              <ProjectSlot
                projectName={project.name}
                render={(projectId) => (
                  <DirectoryPage projectId={projectId} projectName={project.name} />
                )}
              />
            }
          />
          <Route
            path="communication"
            element={
              <ProjectSlot
                projectName={project.name}
                render={(projectId) => <CommunicationPage projectId={projectId} />}
              />
            }
          />
          <Route
            path="overdue"
            element={
              <ProjectSlot
                projectName={project.name}
                render={(projectId) => <OverdueUnitsPage projectId={projectId} />}
              />
            }
          />
          <Route path="inventory" element={<InventoryPage />} />
          <Route
            path="inventory/list"
            element={
              <ProjectSlot
                projectName={project.name}
                render={(projectId) => <InventoryListPage projectId={projectId} />}
              />
            }
          />
          <Route
            path="parking"
            element={
              <ProjectSlot
                projectName={project.name}
                render={(projectId) => <CarParkingPage projectId={projectId} />}
              />
            }
          />
          <Route
            path="milestones"
            element={
              <ProjectSlot
                projectName={project.name}
                render={(projectId) => <MilestonesPage projectId={projectId} />}
              />
            }
          />
          <Route element={<DocumentsOutlet />}>
            <Route path="documents" element={<DocumentsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/crm/bookings" replace />} />
        </Routes>
      </div>
    </ToastProvider>
  )
}
