import { useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useSession } from '@shared/auth/session'
import { canSeeItem, hrmsItems } from '@shared/layout/navigation'
import { loadAllProjects, type ProjectDetail } from '@shared/projects/projectsApi'
import AttendancePage from './AttendancePage'
import BiometricsPage from './BiometricsPage'
import DashboardPage from './DashboardPage'
import DepartmentsPage from './DepartmentsPage'
import EmployeesPage from './EmployeesPage'
import HrmsHome from './HrmsHome'
import LabourPage from './LabourPage'
import LeavePage from './LeavePage'
import PayrollPage from './PayrollPage'
import PerformancePage from './PerformancePage'
import RecruitmentPage from './RecruitmentPage'
import SafetyPage from './SafetyPage'
import ScanPage from './ScanPage'
import ShiftsPage from './ShiftsPage'
import TimesheetsPage from './TimesheetsPage'

/**
 * Where HRMS opens: the first section the role is offered, so the dashboard for company-wide roles
 * and Employees for a team lead. A role with no HRMS permission (an employee) opens on their own
 * attendance, the self-service page.
 */
function HrmsLanding() {
  const held = useSession()?.permissions
  const first = hrmsItems.find((item) => item.permission && canSeeItem(item, held))
  return <Navigate to={first?.to ?? '/hrms/attendance'} replace />
}

/** HRMS routes, mounted at /hrms/* by the app. */
export default function HrmsModule() {
  const session = useSession()
  const [projects, setProjects] = useState<ProjectDetail[]>([])
  const [projectId, setProjectId] = useState('')

  useEffect(() => {
    if (!session) return
    let cancelled = false
    loadAllProjects()
      .then((list) => {
        if (!cancelled) setProjects(list.filter((p) => p.status !== 'archived'))
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [session])

  return (
    <div className="flex flex-col gap-4">
      <Routes>
        {/* The page a site's QR code opens: no tabs, one button. */}
        <Route path="scan/:token" element={<ScanPage />} />
        {/* HRMS opens on its dashboard, as CRM does, or the first page the role can open. */}
        <Route index element={<HrmsLanding />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="overview" element={<HrmsHome />} />
        <Route path="employees" element={<EmployeesPage />} />
        <Route path="departments" element={<DepartmentsPage />} />
        <Route path="recruitment" element={<RecruitmentPage />} />
        <Route path="attendance" element={<AttendancePage />} />
        <Route path="biometrics" element={<BiometricsPage />} />
        <Route
          path="contract-labour"
          element={
            <LabourPage projects={projects} projectId={projectId} onProjectChange={setProjectId} />
          }
        />
        <Route path="labour" element={<Navigate to="/hrms/contract-labour" replace />} />
        <Route
          path="safety"
          element={
            <SafetyPage projects={projects} projectId={projectId} onProjectChange={setProjectId} />
          }
        />
        <Route
          path="shifts"
          element={
            <ShiftsPage projects={projects} projectId={projectId} onProjectChange={setProjectId} />
          }
        />
        <Route path="leave" element={<LeavePage />} />
        <Route
          path="timesheets"
          element={
            <TimesheetsPage
              projects={projects}
              projectId={projectId}
              onProjectChange={setProjectId}
            />
          }
        />
        <Route path="payroll" element={<PayrollPage />} />
        <Route
          path="performance"
          element={<PerformancePage projects={projects} projectId={projectId} />}
        />
        <Route path="*" element={<HrmsLanding />} />
      </Routes>
    </div>
  )
}
