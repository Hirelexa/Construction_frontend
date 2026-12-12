import { NavLink, Outlet } from 'react-router-dom'
import { cn } from '@shared/utils/cn'
import { useProject } from '@shared/project/project'
import { useLiveLeads } from './liveLeads'

const SECTIONS = [
  ['Opportunities', '/crm/sales/opportunities'],
  ['Hot / Warm / Cold Leads', '/crm/sales/temperature'],
  ['Negotiations', '/crm/sales/negotiations'],
  ['Cost Sheets', '/crm/sales/cost-sheets'],
  ['Booking Requests', '/crm/sales/booking-requests'],
] as const

/** Section tabs + outlet shared by every Sales page (the top bar lives in the project shell). */
export default function SalesLayout() {
  const liveState = useLiveLeads()
  const project = useProject()
  return (
    <div className="flex flex-col gap-4">
      <nav
        aria-label="Sales sections"
        className="inline-flex w-fit gap-1 rounded-full border border-line bg-surface p-[3px]"
      >
        {SECTIONS.map(([label, to]) => (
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
      {liveState === 'no-project' && (
        <p role="status" className="text-caption text-foreground-body">
          There is no project named {project.name} on the server yet, so there is nothing to show.
        </p>
      )}
      {liveState === 'error' && (
        <p role="alert" className="text-caption text-foreground-body">
          The leads could not be loaded from the server. Check the connection and reload.
        </p>
      )}
      {/* Pages read the live state to offer server-only actions (lists). */}
      <Outlet context={liveState} />
    </div>
  )
}
