import { ArrowLeft } from 'lucide-react'
import { Link, Navigate, Route, Routes } from 'react-router-dom'
import { ModuleTabs } from '@shared/components'
import AttendancePage from './AttendancePage'
import BiometricsPage from './BiometricsPage'
import DashboardPage from './DashboardPage'
import DepartmentsPage from './DepartmentsPage'
import EmployeesPage from './EmployeesPage'
import HrmsHome from './HrmsHome'
import RecruitmentPage from './RecruitmentPage'
import ScanPage from './ScanPage'

const TABS = [
  ['Dashboard', '/hrms/dashboard'],
  ['Employees', '/hrms/employees'],
  ['Departments', '/hrms/departments'],
  ['Recruitment', '/hrms/recruitment'],
  ['Attendance', '/hrms/attendance'],
  ['Biometrics', '/hrms/biometrics'],
] as const

/** HRMS routes, mounted at /hrms/* by the app. */
export default function HrmsModule() {
  return (
    <div className="flex flex-col gap-4">
      <Routes>
        {/* The page a site's QR code opens: no tabs, one button. */}
        <Route path="scan/:token" element={<ScanPage />} />
        {/* The landing page: every area, with the built ones linked. */}
        <Route index element={<HrmsHome />} />
        <Route
          path="*"
          element={
            <>
              <Link
                to="/hrms"
                className="inline-flex w-fit items-center gap-1 text-caption font-medium text-brand"
              >
                <ArrowLeft size={14} />
                HRMS overview
              </Link>
              <ModuleTabs label="HRMS sections" tabs={TABS} />
              <Routes>
                <Route path="dashboard" element={<DashboardPage />} />
                <Route path="employees" element={<EmployeesPage />} />
                <Route path="departments" element={<DepartmentsPage />} />
                <Route path="recruitment" element={<RecruitmentPage />} />
                <Route path="attendance" element={<AttendancePage />} />
                <Route path="biometrics" element={<BiometricsPage />} />
                <Route path="*" element={<Navigate to="/hrms" replace />} />
              </Routes>
            </>
          }
        />
      </Routes>
    </div>
  )
}
