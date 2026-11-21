import { NavLink, Outlet } from 'react-router-dom'
import { cn } from '@shared/utils/cn'
import { useLiveLeads } from './liveLeads'

const SECTIONS = [
  ['Leads', '/sales/leads'],
  ['Opportunities', '/sales/opportunities'],
  ['Bookings', '/sales/bookings'],
  ['Documents', '/sales/documents'],
] as const

/** Section tabs + outlet shared by every Sales page (the top bar lives in the project shell). */
export default function SalesLayout() {
  const liveState = useLiveLeads()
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
      {liveState === 'error' && (
        <p role="alert" className="text-caption text-foreground-body">
          The leads could not be loaded from the server, so demo data is shown.
        </p>
      )}
      <Outlet />
    </div>
  )
}
