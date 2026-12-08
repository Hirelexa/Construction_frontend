import { Navigate, Route, Routes } from 'react-router-dom'
import BulkAttendancePage from './BulkAttendancePage'
import CorrectionHistoryPage from './CorrectionHistoryPage'
import DailyAttendancePage from './DailyAttendancePage'
import ExceptionsPage from './ExceptionsPage'
import MusterPreviewPage from './MusterPreviewPage'
import SiteHome from './SiteHome'
import SiteMonthlyMuster from './SiteMonthlyMuster'
import SiteOvertime from './SiteOvertime'
import SiteSetupPage from './SiteSetupPage'

export default function SitePortal() {
  return (
    <div className="flex flex-col gap-4">
      <Routes>
        <Route index element={<Navigate to="home" replace />} />
        <Route path="home" element={<SiteHome />} />
        <Route path="attendance" element={<DailyAttendancePage />} />
        <Route path="bulk-attendance" element={<BulkAttendancePage />} />
        <Route path="corrections" element={<CorrectionHistoryPage />} />
        <Route path="exceptions" element={<ExceptionsPage />} />
        <Route path="muster-preview" element={<MusterPreviewPage />} />
        <Route path="monthly" element={<SiteMonthlyMuster />} />
        <Route path="overtime" element={<SiteOvertime />} />
        <Route path="setup" element={<SiteSetupPage />} />
        <Route path="*" element={<Navigate to="home" replace />} />
      </Routes>
    </div>
  )
}
