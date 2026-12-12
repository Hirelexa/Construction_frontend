import { NavLink, Route, Routes } from 'react-router-dom'
import { EmptyState } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { findProjectId } from '@shared/api/projects'
import { useAsync } from '@shared/api/useAsync'
import { useProject } from '@shared/project/project'
import { cn } from '@shared/utils/cn'
import CarParkingPage from './CarParkingPage'
import InventoryListPage from './InventoryListPage'
import InventoryPage from './InventoryPage'
import MilestonesPage from './MilestonesPage'
import PriceConfigurationPage from './PriceConfigurationPage'
import FloorPlanPage from './plans/FloorPlanPage'

const TABS = [
  ['Units for sale', '/crm/inventory', true],
  ['Inventory list', '/crm/inventory/list', false],
  ['Car parking', '/crm/inventory/parking', false],
  ['Milestones', '/crm/inventory/milestones', false],
  ['Price configuration', '/crm/inventory/pricing', false],
] as const

/** Inventory routes, mounted at /inventory/* by the app: the overview and the three added pages. */
export default function InventoryModule() {
  const project = useProject()
  return (
    <div className="flex flex-col gap-4">
      <nav
        aria-label="Inventory sections"
        className="inline-flex w-fit gap-1 rounded-full border border-line bg-surface p-[3px]"
      >
        {TABS.map(([label, to, end]) => (
          <NavLink
            key={to}
            to={to}
            end={end}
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
      <Routes>
        <Route index element={<InventoryPage />} />
        <Route
          path="list"
          element={<ProjectPage key={project.id} name={project.name} page="list" />}
        />
        <Route
          path="parking"
          element={<ProjectPage key={project.id} name={project.name} page="parking" />}
        />
        <Route
          path="milestones"
          element={<ProjectPage key={project.id} name={project.name} page="milestones" />}
        />
        <Route
          path="pricing"
          element={<ProjectPage key={project.id} name={project.name} page="pricing" />}
        />
        <Route path="plans/:plan" element={<FloorPlanPage />} />
        <Route path="*" element={<InventoryPage />} />
      </Routes>
    </div>
  )
}

/** Finds the backend project of the one chosen in the top bar, then shows the page for it. */
function ProjectPage({
  name,
  page,
}: {
  name: string
  page: 'list' | 'parking' | 'milestones' | 'pricing'
}) {
  const found = useAsync(`inventory-project:${name}`, () => findProjectId(name))
  if (found.error) {
    return <EmptyState title="Could not load inventory" description={errorMessage(found.error)} />
  }
  if (!found.data) {
    return found.loading ? (
      <p role="status" className="text-body text-foreground-muted">
        Loading…
      </p>
    ) : (
      <EmptyState
        title={`${name} is not set up in the backend yet`}
        description="Ask an administrator to create the project before adding its flats."
      />
    )
  }
  if (page === 'list') return <InventoryListPage projectId={found.data} />
  if (page === 'parking') return <CarParkingPage projectId={found.data} />
  if (page === 'pricing') return <PriceConfigurationPage projectId={found.data} />
  return <MilestonesPage projectId={found.data} />
}
