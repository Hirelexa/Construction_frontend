import { Navigate, Route, Routes } from 'react-router-dom'
import AttendancePage from './AttendancePage'
import BiometricsPage from './BiometricsPage'
import DashboardPage from './DashboardPage'
import DepartmentsPage from './DepartmentsPage'
import EmployeesPage from './EmployeesPage'
import HrmsHome from './HrmsHome'
import PlannedPage from './PlannedPage'
import RecruitmentPage from './RecruitmentPage'
import ScanPage from './ScanPage'

/** The areas still to come: address, name and what it will do. */
const PLANNED: readonly (readonly [string, string, string])[] = [
  ['leave', 'Leave', 'Leave requests, balances, approval chains, and holiday calendars.'],
  ['shifts', 'Shifts & rosters', 'Shift definitions, crew rosters, and site-wise duty schedules.'],
  [
    'timesheets',
    'Timesheets',
    'Regular and overtime hours logged against project sites and cost heads.',
  ],
  [
    'contract-labour',
    'Contract labour',
    'Contractor workforces, muster rolls, and site deployment tracking.',
  ],
  [
    'safety',
    'Safety & compliance',
    'Safety inductions, toolbox talks, permits, and statutory workforce checks.',
  ],
  [
    'payroll',
    'Payroll & performance',
    'Salary runs from synced attendance, deductions, and performance reviews.',
  ],
]

/** HRMS routes, mounted at /hrms/* by the app. */
export default function HrmsModule() {
  return (
    <div className="flex flex-col gap-4">
      <Routes>
        {/* The page a site's QR code opens: no tabs, one button. */}
        <Route path="scan/:token" element={<ScanPage />} />
        {/* HRMS opens on its dashboard, as CRM does. */}
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route
          path="*"
          element={
            <>
              <Routes>
                <Route path="dashboard" element={<DashboardPage />} />
                <Route path="overview" element={<HrmsHome />} />
                <Route path="employees" element={<EmployeesPage />} />
                <Route path="departments" element={<DepartmentsPage />} />
                <Route path="recruitment" element={<RecruitmentPage />} />
                <Route path="attendance" element={<AttendancePage />} />
                <Route path="biometrics" element={<BiometricsPage />} />
                {/* Built elsewhere and integrated later: replace the element, keep the path. */}
                {PLANNED.map(([path, title, summary]) => (
                  <Route
                    key={path}
                    path={path}
                    element={<PlannedPage title={title} summary={summary} />}
                  />
                ))}
                <Route path="*" element={<Navigate to="/hrms/dashboard" replace />} />
              </Routes>
            </>
          }
        />
      </Routes>
    </div>
  )
}
