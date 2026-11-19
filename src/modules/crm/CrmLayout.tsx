import { NavLink, Outlet } from 'react-router-dom'
import { cn } from '@shared/utils/cn'

const SECTIONS = [
  ['Leads', '/crm/leads'],
  ['Opportunities', '/crm/opportunities'],
  ['Bookings', '/crm/bookings'],
  ['Documents', '/crm/documents'],
] as const

/** Section tabs + outlet shared by every Sales page (the top bar lives in the project shell). */
export default function CrmLayout() {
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
      <Outlet />
    </div>
  )
}
