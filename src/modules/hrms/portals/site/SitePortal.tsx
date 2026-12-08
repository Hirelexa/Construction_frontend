import { Navigate, NavLink, Route, Routes } from 'react-router-dom'
import BulkAttendancePage from './BulkAttendancePage'
import CorrectionHistoryPage from './CorrectionHistoryPage'
import DailyAttendancePage from './DailyAttendancePage'
import ExceptionsPage from './ExceptionsPage'
import MusterPreviewPage from './MusterPreviewPage'
import SiteHome from './SiteHome'

const links = [
  { to: '/hrms/site/home', label: 'Home' },
  { to: '/hrms/site/attendance', label: 'Daily attendance' },
  { to: '/hrms/site/bulk-attendance', label: 'Bulk attendance' },
  { to: '/hrms/site/corrections', label: 'Corrections & history' },
  { to: '/hrms/site/exceptions', label: 'Exceptions' },
  { to: '/hrms/site/muster-preview', label: 'Muster preview' },
]

export default function SitePortal() {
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
        <Route path="exceptions" element={<ExceptionsPage />} />
        <Route path="muster-preview" element={<MusterPreviewPage />} />
        <Route path="*" element={<Navigate to="home" replace />} />
      </Routes>
    </div>
  )
}
