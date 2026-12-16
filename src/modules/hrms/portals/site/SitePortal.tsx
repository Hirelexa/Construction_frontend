import { useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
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

export default function SitePortal({ projects }: { projects: readonly ProjectDetail[] }) {
  const [safetyProjectId, setSafetyProjectId] = useState('')
  return (
    <div className="flex flex-col gap-4">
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
