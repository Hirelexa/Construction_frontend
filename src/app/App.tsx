import { Navigate, Route, Routes } from 'react-router-dom'
import RequireAuth from '@shared/auth/RequireAuth'
import { ToastProvider } from '@shared/components'
import ProjectGate from '@shared/layout/ProjectGate'
import ProjectShell from '@shared/layout/ProjectShell'
import { AdminModule } from '@modules/admin'
import {
  DashboardPage,
  FinanceModule,
  InventoryPage,
  MarketingPage,
  OwnersModule,
  SalesModule,
} from '@modules/crm'
import {
  AcceptInvitePage,
  ForgotPasswordPage,
  RequestAccessPage,
  ResetPasswordPage,
  SignInPage,
} from '@modules/auth'
import { ProfilePage } from '@modules/profile'
import { OverviewPage } from '@modules/overview'
import { PartnersModule } from '@modules/partners'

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
          {/* Partners belong to the organization, not to the selected project. */}
          <Route path="/partners/*" element={<PartnersModule />} />
          <Route path="/sales/*" element={<SalesModule />} />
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
      <Route path="/sign-in" element={<SignInPage />} />
      <Route path="/accept-invite" element={<AcceptInvitePage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/request-access" element={<RequestAccessPage />} />
      <Route
        path="/admin/*"
        element={
          <RequireAuth>
            <AdminModule />
          </RequireAuth>
        }
      />
      <Route
        path="*"
        element={
          <RequireAuth>
            <ProjectApp />
          </RequireAuth>
        }
      />
    </Routes>
  )
}
