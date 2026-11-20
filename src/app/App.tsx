import { Navigate, Route, Routes } from 'react-router-dom'
import { ToastProvider } from '@shared/components'
import ProjectGate from '@shared/layout/ProjectGate'
import ProjectShell from '@shared/layout/ProjectShell'
import { AdminModule } from '@modules/admin'
import { CrmModule } from '@modules/crm'
import { DashboardPage } from '@modules/dashboard'
import { FinanceModule } from '@modules/finance'
import { InventoryPage } from '@modules/inventory'
import { MarketingPage } from '@modules/marketing'
import { OwnersModule } from '@modules/owners'
import { ProfilePage } from '@modules/profile'
import { OverviewPage } from '@modules/overview'

function NotFoundPage() {
  return (
    <section className="rounded-card border border-line bg-surface p-card">
      <h1 className="text-heading">Page not found</h1>
      <p className="mt-2 text-body text-foreground-muted">The requested page does not exist.</p>
    </section>
  )
}

function ProjectApp() {
  return (
    <ProjectShell>
      <ToastProvider>
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route
            path="/dashboard"
            element={
              <ProjectGate>
                <DashboardPage />
              </ProjectGate>
            }
          />
          <Route
            path="/marketing"
            element={
              <ProjectGate>
                <MarketingPage />
              </ProjectGate>
            }
          />
          <Route
            path="/inventory"
            element={
              <ProjectGate>
                <InventoryPage />
              </ProjectGate>
            }
          />
          <Route
            path="/finance/*"
            element={
              <ProjectGate>
                <FinanceModule />
              </ProjectGate>
            }
          />
          <Route
            path="/owners/*"
            element={
              <ProjectGate>
                <OwnersModule />
              </ProjectGate>
            }
          />
          <Route path="/crm/*" element={<CrmModule />} />
          {/* The platform-level control center is no longer in the main navigation. */}
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/overview" element={<OverviewPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </ToastProvider>
    </ProjectShell>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/admin/*" element={<AdminModule />} />
      <Route path="*" element={<ProjectApp />} />
    </Routes>
  )
}
