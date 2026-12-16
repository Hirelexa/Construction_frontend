import { useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useSession } from '@shared/auth/session'
import { loadAllProjects, type ProjectDetail } from '@shared/projects/projectsApi'
import AttendancePage from './AttendancePage'
import BillingPage from './BillingPage'
import BiometricsPage from './BiometricsPage'
import ContractorsPage from './ContractorsPage'
import DashboardPage from './DashboardPage'
import DepartmentsPage from './DepartmentsPage'
import EmployeeDetailPage from './EmployeeDetailPage'
import EmployeesPage from './EmployeesPage'
import { GatePassCheckPage } from './GatePassView'
import HrmsHome from './HrmsHome'
import LeavePage from './LeavePage'
import LabourPage from './LabourPage'
import ContractorPortal from './portals/contractor/ContractorPortal'
import EmployeePortal from './portals/employee/EmployeePortal'
import PayRunPayslipsPage from './PayRunPayslipsPage'
import PayrollPage from './PayrollPage'
import ProductivityPage from './ProductivityPage'
import RecruitmentPage from './RecruitmentPage'
import SafetyPage from './SafetyPage'
import ScanPage from './ScanPage'
import ShiftsPage from './ShiftsPage'
import SiteAssignmentsPage from './SiteAssignmentsPage'
import SiteAttendancePage from './SiteAttendancePage'
import TeamAccessPage from './TeamAccessPage'
import TimesheetsPage from './TimesheetsPage'
import SitePortal from './portals/site/SitePortal'
import TradesPage from './TradesPage'
import { hrmsLandingFor, restrictedPortalRedirect } from './portals/portalFor'
import WorkforcePage from './WorkforcePage'

/** HRMS routes, mounted at /hrms/* by the app. */
export default function HrmsModule() {
  const session = useSession()
  const { pathname } = useLocation()
  const [projects, setProjects] = useState<ProjectDetail[]>([])
  const [projectId, setProjectId] = useState('')
  const portalRedirect = restrictedPortalRedirect(session, pathname)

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

  if (portalRedirect) return <Navigate to={portalRedirect} replace />

  return (
    <div className="flex flex-col gap-4">
      <Routes>
        {/* The page a site's QR code opens: no tabs, one button. */}
        <Route path="scan/:token" element={<ScanPage />} />
        {/* The page a worker's gate pass QR code opens at the gate. */}
        <Route path="gate-pass/:token" element={<GatePassCheckPage />} />
        {/* HRMS opens on its dashboard, as CRM does. */}
        <Route index element={<Navigate to={hrmsLandingFor(session)} replace />} />
        <Route path="site/*" element={<SitePortal projects={projects} />} />
        <Route path="contractor/*" element={<ContractorPortal />} />
        <Route path="me/*" element={<EmployeePortal />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="overview" element={<HrmsHome />} />
        <Route path="employees" element={<EmployeesPage />} />
        <Route path="employees/:employeeId" element={<EmployeeDetailPage />} />
        <Route path="departments" element={<DepartmentsPage />} />
        <Route path="recruitment" element={<RecruitmentPage />} />
        <Route path="attendance" element={<AttendancePage />} />
        <Route path="site-assignments" element={<SiteAssignmentsPage />} />
        <Route path="biometrics" element={<BiometricsPage />} />
        <Route
          path="contract-labour"
          element={
            <LabourPage projects={projects} projectId={projectId} onProjectChange={setProjectId} />
          }
        />
        <Route path="workforce" element={<WorkforcePage projects={projects} />} />
        <Route path="site-attendance" element={<SiteAttendancePage />} />
        <Route path="billing" element={<BillingPage projects={projects} />} />
        <Route path="contractors" element={<ContractorsPage />} />
        <Route path="trades" element={<TradesPage />} />
        <Route path="access" element={<TeamAccessPage />} />
        <Route path="labour" element={<Navigate to="/hrms/workforce" replace />} />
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
        {/* The portal screens built by the Site, Contractor and Employee lanes. */}
        <Route path="contractor/*" element={<ContractorPortal />} />
        <Route path="me/*" element={<EmployeePortal />} />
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
        <Route path="payroll/runs/:payRunId" element={<PayRunPayslipsPage />} />
        <Route path="productivity" element={<ProductivityPage projects={projects} />} />
        <Route path="*" element={<Navigate to={hrmsLandingFor(session)} replace />} />
      </Routes>
    </div>
  )
}
