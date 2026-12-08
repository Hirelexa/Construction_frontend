import { useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { hrmsLandingFor } from './portals/portalFor'
import { useSession } from '@shared/auth/session'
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
import RecruitmentPage from './RecruitmentPage'
import SafetyPage from './SafetyPage'
import ScanPage from './ScanPage'
import ShiftsPage from './ShiftsPage'
import SiteAssignmentsDemoPage from './SiteAssignmentsDemoPage'
import TimesheetsPage from './TimesheetsPage'
import SitePortal from './portals/site/SitePortal'
import EmployeePortal from './portals/employee/EmployeePortal'
import ContractorPortal from './portals/contractor/ContractorPortal'

/** HRMS routes, mounted at /hrms/* by the app. */
export default function HrmsModule() {
  const session = useSession()
  const landingPath = hrmsLandingFor(session)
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
        <Route
          index
          element={
            <Navigate
              to={
                landingPath.startsWith('/hrms/') ? landingPath.slice('/hrms/'.length) : landingPath
              }
              replace
            />
          }
        />
        <Route path="site/*" element={<SitePortal />} />
        <Route path="contractor/*" element={<ContractorPortal />} />
        <Route path="me/*" element={<EmployeePortal />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="overview" element={<HrmsHome />} />
        <Route path="employees" element={<EmployeesPage />} />
        <Route path="departments" element={<DepartmentsPage />} />
        <Route path="recruitment" element={<RecruitmentPage />} />
        <Route path="attendance" element={<AttendancePage />} />
        <Route path="site-assignments" element={<SiteAssignmentsDemoPage />} />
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
        <Route path="payroll" element={<PayrollPage projects={projects} projectId={projectId} />} />
        <Route path="*" element={<Navigate to="/hrms/dashboard" replace />} />
      </Routes>
    </div>
  )
}
