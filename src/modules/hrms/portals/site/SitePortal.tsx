import { Navigate, NavLink, Route, Routes } from 'react-router-dom'
import BulkAttendancePage from './BulkAttendancePage'
import CorrectionHistoryPage from './CorrectionHistoryPage'
import DailyAttendancePage from './DailyAttendancePage'
import SiteExceptions from './SiteExceptions'
import SiteHome from './SiteHome'
import SiteMonthlyMuster from './SiteMonthlyMuster'
import SiteOvertime from './SiteOvertime'
import SiteAttendancePage from '../../SiteAttendancePage'
import WorkforcePage from '../../WorkforcePage'
import type { ProjectDetail } from '@shared/projects/projectsApi'

const links = [
  { to: '/hrms/site/home', label: 'Home' },
  { to: '/hrms/site/attendance', label: 'Daily attendance' },
  { to: '/hrms/site/bulk-attendance', label: 'Bulk attendance' },
  { to: '/hrms/site/corrections', label: 'Corrections & history' },
  { to: '/hrms/site/exceptions', label: 'Exceptions' },
  { to: '/hrms/site/muster', label: 'Muster rolls' },
  { to: '/hrms/site/monthly', label: 'Monthly muster' },
  { to: '/hrms/site/overtime', label: 'Overtime' },
  { to: '/hrms/site/workforce', label: 'Workers & deployments' },
]

export default function SitePortal({ projects }: { projects: readonly ProjectDetail[] }) {
  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="Site manager portal" className="flex flex-wrap gap-2">
        {links.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `rounded-control px-3 py-2 text-caption ${isActive ? 'bg-brand text-white' : 'bg-surface text-foreground-body'}`
            }
          >
            {item.label}
          </NavLink>
        ))}
      </nav>
      <Routes>
        <Route index element={<Navigate to="home" replace />} />
        <Route path="home" element={<SiteHome />} />
        <Route path="attendance" element={<DailyAttendancePage />} />
        <Route path="bulk-attendance" element={<BulkAttendancePage />} />
        <Route path="corrections" element={<CorrectionHistoryPage />} />
        <Route path="exceptions" element={<SiteExceptions />} />
        <Route path="muster" element={<SiteAttendancePage musterOnly />} />
        <Route path="monthly" element={<SiteMonthlyMuster />} />
        <Route path="overtime" element={<SiteOvertime />} />
        <Route path="workforce" element={<WorkforcePage projects={projects} />} />
        <Route path="*" element={<Navigate to="home" replace />} />
      </Routes>
    </div>
  )
}
