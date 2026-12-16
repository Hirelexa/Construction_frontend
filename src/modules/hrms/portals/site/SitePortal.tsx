import { useState } from 'react'
import { Navigate, NavLink, Route, Routes } from 'react-router-dom'
import BulkAttendancePage from './BulkAttendancePage'
import CorrectionHistoryPage from './CorrectionHistoryPage'
import DailyAttendancePage from './DailyAttendancePage'
import DailyProgressPage from './DailyProgressPage'
import HandoverPage from './HandoverPage'
import SiteExceptions from './SiteExceptions'
import SiteHome from './SiteHome'
import ManpowerRequestsPage from './ManpowerRequestsPage'
import TransfersPage from './TransfersPage'
import MusterPreviewPage from './MusterPreviewPage'
import SiteMonthlyMuster from './SiteMonthlyMuster'
import SiteOvertime from './SiteOvertime'
import SiteSetupPage from './SiteSetupPage'
import SiteTimesheetsPage from './SiteTimesheetsPage'
import SafetyPage from '../../SafetyPage'
import { SiteChecklistsPage, SiteClearancePage } from './SiteSafetyPages'
import ProductivityPage from '../../ProductivityPage'
import SiteAttendancePage from '../../SiteAttendancePage'
import WorkforcePage from '../../WorkforcePage'
import LeavePage from '../../LeavePage'
import { EmployeePayslips } from '../employee/EmployeePortal'
import type { ProjectDetail } from '@shared/projects/projectsApi'

const links = [
  { to: '/hrms/site/home', label: 'Home' },
  { to: '/hrms/site/leave', label: 'Leave' },
  { to: '/hrms/site/timesheets', label: 'Timesheets' },
  { to: '/hrms/site/payslips', label: 'My payslips' },
  { to: '/hrms/site/attendance', label: 'Daily attendance' },
  { to: '/hrms/site/bulk-attendance', label: 'Bulk attendance' },
  { to: '/hrms/site/progress', label: 'Daily progress' },
  { to: '/hrms/site/handover', label: 'Shift handovers' },
  { to: '/hrms/site/productivity', label: 'Productivity' },
  { to: '/hrms/site/corrections', label: 'Corrections & history' },
  { to: '/hrms/site/exceptions', label: 'Exceptions' },
  { to: '/hrms/site/muster', label: 'Muster rolls' },
  { to: '/hrms/site/muster-preview', label: 'Generate muster' },
  { to: '/hrms/site/monthly', label: 'Monthly muster' },
  { to: '/hrms/site/overtime', label: 'Overtime' },
  { to: '/hrms/site/workforce', label: 'Workers & deployments' },
  { to: '/hrms/site/clearance', label: 'Clearance & gate passes' },
  { to: '/hrms/site/safety-checklists', label: 'Safety checklists' },
  { to: '/hrms/site/safety', label: 'Safety & incidents' },
  { to: '/hrms/site/manpower', label: 'Manpower requests' },
  { to: '/hrms/site/transfers', label: 'Transfers' },
  { to: '/hrms/site/setup', label: 'Site setup' },
]

export default function SitePortal({ projects }: { projects: readonly ProjectDetail[] }) {
  const [safetyProjectId, setSafetyProjectId] = useState('')
  return (
    <div className="flex flex-col gap-4">
      <nav
        aria-label="Site manager portal"
        className="no-scroll -mx-4 overflow-x-auto px-4 pb-1 sm:mx-0 sm:overflow-visible sm:px-0"
      >
        <div className="flex w-max gap-2 sm:w-auto sm:flex-wrap">
          {links.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex min-h-10 shrink-0 items-center rounded-full border px-3 text-caption font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                  isActive
                    ? 'border-brand bg-brand text-white shadow-sm'
                    : 'border-line bg-surface text-foreground-body hover:border-brand/40 hover:text-foreground-ink'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </div>
      </nav>
      <Routes>
        <Route index element={<Navigate to="home" replace />} />
        <Route path="home" element={<SiteHome />} />
        <Route path="leave" element={<LeavePage siteMode />} />
        <Route path="timesheets" element={<SiteTimesheetsPage />} />
        <Route path="payslips" element={<EmployeePayslips />} />
        <Route path="attendance" element={<DailyAttendancePage />} />
        <Route path="bulk-attendance" element={<BulkAttendancePage />} />
        <Route path="progress" element={<DailyProgressPage />} />
        <Route path="handover" element={<HandoverPage />} />
        <Route path="productivity" element={<ProductivityPage projects={projects} />} />
        <Route path="corrections" element={<CorrectionHistoryPage />} />
        <Route path="exceptions" element={<SiteExceptions />} />
        <Route path="muster" element={<SiteAttendancePage musterOnly />} />
        <Route path="muster-preview" element={<MusterPreviewPage />} />
        <Route path="monthly" element={<SiteMonthlyMuster />} />
        <Route path="overtime" element={<SiteOvertime />} />
        <Route path="workforce" element={<WorkforcePage projects={projects} />} />
        <Route path="clearance" element={<SiteClearancePage />} />
        <Route path="safety-checklists" element={<SiteChecklistsPage />} />
        <Route
          path="safety"
          element={
            <SafetyPage
              projects={projects}
              projectId={safetyProjectId}
              onProjectChange={setSafetyProjectId}
            />
          }
        />
        <Route path="manpower" element={<ManpowerRequestsPage />} />
        <Route path="transfers" element={<TransfersPage />} />
        <Route path="setup" element={<SiteSetupPage />} />
        <Route path="*" element={<Navigate to="/hrms/site/home" replace />} />
      </Routes>
    </div>
  )
}
