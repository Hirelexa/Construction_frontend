import { Suspense } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import RequireAuth from '@shared/auth/RequireAuth'
import { useCanOpenModule } from '@shared/auth/modules'
import { ToastProvider } from '@shared/components'
import AppLoading from '@shared/layout/AppLoading'
import ProjectShell from '@shared/layout/ProjectShell'
import { HomeRedirect, ModuleGate } from '@shared/layout/ModuleAccess'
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
  HrmsModule,
  InventoryModule,
  LinkRedirectPage,
  MarketingPage,
  ModuleConfigPage,
  NotificationsPage,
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

/** Keeps old root-level CRM bookmarks and notification links working under `/crm/...`. */
function RedirectToCrm() {
  const { pathname, search, hash } = useLocation()
  return <Navigate to={`/crm${pathname}${search}${hash}`} replace />
}

/** Partners moved into Marketing: old `/crm/partners/...` links open the same page there. */
function RedirectPartnersToMarketing() {
  const { pathname, search, hash } = useLocation()
  const rest = pathname.replace(/^\/crm\/partners/, '')
  return <Navigate to={`/crm/marketing/partners${rest}${search}${hash}`} replace />
}

/** A company with no project yet is taken to first-time setup, wherever it landed (CRM users only). */
function NeedsProject() {
  const { pathname } = useLocation()
  const crm = useCanOpenModule('crm')
  return useNoProjects() && crm && pathname !== '/setup' ? <Navigate to="/setup" replace /> : null
}

function AccessDeniedPage() {
  return (
    <section className="rounded-card border border-line bg-surface p-card">
      <h1 className="text-heading">No module access</h1>
      <p className="mt-2 text-body text-foreground-muted">
        Your account does not have access to CRM or HRMS in this organization. Contact your
        organization administrator to request access.
      </p>
    </section>
  )
}

function ProjectApp() {
  return (
    <ProjectShell>
      <ToastProvider>
        <NeedsProject />
        {/* Nothing in place of a page whose code is on its way: the shell stays as it is. */}
        <Suspense fallback={null}>
          {/* A module's pages show only to someone who can open it (enabled for the company, and a role in it). */}
          <ModuleGate>
            <Routes>
              <Route path="/" element={<HomeRedirect />} />
              <Route path="/access-denied" element={<AccessDeniedPage />} />
              <Route path="/setup" element={<SetupPage />} />
              <Route path="/crm" element={<Navigate to="/crm/dashboard" replace />} />
              <Route path="/crm/dashboard" element={<DashboardPage />} />
              <Route path="/crm/marketing" element={<MarketingPage />} />
              <Route path="/crm/marketing/channels/:sourceId" element={<ChannelDetailPage />} />
              <Route path="/crm/campaign/*" element={<CampaignModule />} />
              <Route path="/crm/bookings/*" element={<BookingsModule />} />
              <Route path="/crm/inventory/*" element={<InventoryModule />} />
              <Route path="/crm/finance/*" element={<FinanceModule />} />
              <Route path="/crm/owners/*" element={<OwnersModule />} />
              {/* Channel partners sit in Marketing; they belong to the organization, not the project. */}
              <Route path="/crm/marketing/partners/*" element={<PartnersModule />} />
              <Route path="/crm/partners/*" element={<RedirectPartnersToMarketing />} />
              <Route path="/crm/sales/*" element={<SalesModule />} />
              <Route path="/dashboard" element={<RedirectToCrm />} />
              <Route path="/marketing/*" element={<RedirectToCrm />} />
              <Route path="/campaign/*" element={<RedirectToCrm />} />
              <Route path="/bookings/*" element={<RedirectToCrm />} />
              <Route path="/inventory/*" element={<RedirectToCrm />} />
              <Route path="/finance/*" element={<RedirectToCrm />} />
              <Route path="/owners/*" element={<RedirectToCrm />} />
              <Route path="/partners/*" element={<RedirectToCrm />} />
              <Route path="/sales/*" element={<RedirectToCrm />} />
              {/* The platform-level control center is outside CRM navigation. */}
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/overview" element={<OverviewPage />} />
              <Route path="/overview/configure/:moduleId" element={<ModuleConfigPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/hrms/*" element={<HrmsModule />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </ModuleGate>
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
