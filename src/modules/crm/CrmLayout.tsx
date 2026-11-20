import { Outlet } from 'react-router-dom'
import { ModuleTabs } from '@shared/components'

const SECTIONS = [
  ['Leads', '/crm/leads'],
  ['Opportunities', '/crm/opportunities'],
  ['Bookings', '/crm/bookings'],
  ['Documents', '/crm/documents'],
] as const

/** Section tabs + outlet shared by every Sales page (the top bar lives in the project shell). */
export default function CrmLayout() {
  return (
    <div className="flex flex-col gap-5">
      <ModuleTabs label="Sales sections" tabs={SECTIONS} />
      <Outlet />
    </div>
  )
}
