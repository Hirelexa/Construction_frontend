import { Suspense } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import RequireAuth from '@shared/auth/RequireAuth'
import { ToastProvider } from '@shared/components'
import AppLoading from '@shared/layout/AppLoading'
import ProjectShell from '@shared/layout/ProjectShell'
import { useNoProjects } from '@shared/project/project'
// Every page is its own chunk, fetched when it is first opened (see ./pages).
import {
  AcceptInvitePage,
  AdminModule,
  BookingsModule,
  CampaignModule,
  CaptureFormPage,
  ChannelDetailPage,
  DashboardPage,
  FinanceModule,
  ForgotPasswordPage,
  InventoryModule,
  LinkRedirectPage,
  MarketingPage,
  OverviewPage,
  OwnersModule,
  PartnersModule,
  ProfilePage,
  RequestAccessPage,
  ResetPasswordPage,
  SalesModule,
  SetupPage,
  SignInPage,
  UnsubscribePage,
} from './pages'

function NotFoundPage() {
  return (
    <section className="rounded-card border border-line bg-surface p-card">
      <h1 className="text-heading">Page not found</h1>
      <p className="mt-2 text-body text-foreground-muted">The requested page does not exist.</p>
    </section>
  )
}

/** A company with no project yet is taken to first-time setup, wherever it landed. */
function NeedsProject() {
  const { pathname } = useLocation()
  return useNoProjects() && pathname !== '/setup' ? <Navigate to="/setup" replace /> : null
}

function ProjectApp() {
  return (
    <ProjectShell>
      <ToastProvider>
        <NeedsProject />
        {/* Nothing in place of a page whose code is on its way: the shell stays as it is. */}
        <Suspense fallback={null}>
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/setup" element={<SetupPage />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/marketing" element={<MarketingPage />} />
            <Route path="/marketing/channels/:sourceId" element={<ChannelDetailPage />} />
            <Route path="/campaign/*" element={<CampaignModule />} />
            <Route path="/bookings/*" element={<BookingsModule />} />
            <Route path="/inventory/*" element={<InventoryModule />} />
            <Route path="/finance/*" element={<FinanceModule />} />
            <Route path="/owners/*" element={<OwnersModule />} />
            {/* Partners belong to the organization, not to the selected project. */}
            <Route path="/partners/*" element={<PartnersModule />} />
            <Route path="/sales/*" element={<SalesModule />} />
            {/* The platform-level control center is no longer in the main navigation. */}
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/overview" element={<OverviewPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </ToastProvider>
    </ProjectShell>
  )
}

export default function App() {
  return (
    <Suspense fallback={<AppLoading />}>
      <Routes>
        <Route path="/sign-in" element={<SignInPage />} />
        <Route path="/accept-invite" element={<AcceptInvitePage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/request-access" element={<RequestAccessPage />} />
        {/* The link in campaign emails: for the people emailed, never signed in. */}
        <Route path="/unsubscribe/:token" element={<UnsubscribePage />} />
        {/* A tracked link in a campaign message: the server counts the click and redirects. */}
        <Route path="/l/:token" element={<LinkRedirectPage />} />
        {/* Public QR / web lead capture form for any marketing source. */}
        <Route path="/capture/:token" element={<CaptureFormPage />} />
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
    </Suspense>
  )
}
