import { Suspense } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import {
  crmLandingFor,
  crmPortalFor,
  restrictedCrmPortalRedirect,
} from '@modules/crm/portals/portalFor'
import ModuleGate from '@shared/auth/ModuleGate'
import { PermissionGate } from '@shared/planning/PermissionGate'
import RequireAuth from '@shared/auth/RequireAuth'
import { isModuleEnabled, resolveLandingPath } from '@shared/auth/access'
import { useSession } from '@shared/auth/session'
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
  ChannelPartnerPortal,
  CommHubModule,
  DashboardPage,
  FinanceModule,
  ForgotPasswordPage,
  HrmsModule,
  InventoryModule,
  LinkRedirectPage,
  MarketingPage,
  MarketingProjectionsPage,
  ExecutivePage,
  ActionCenterPage,
  ApModule,
  MilestonesModule,
  ModuleConfigPage,
  NotificationsPage,
  OverviewPage,
  OwnersModule,
  PartnersModule,
  PreSalesModule,
  ProfilePage,
  ProcurementModule,
  ProjectManagementModule,
  PublicApplyPage,
  ReportsModule,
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

/** Keep project-scoped CRM pages in setup without blocking the organization control center. */
function NeedsProject() {
  const { pathname } = useLocation()
  const user = useSession()
  const isCrmRoute = pathname === '/crm' || pathname.startsWith('/crm/')
  // A channel partner belongs to no project: their portal reads their own business, not a project's.
  const isPartner = crmPortalFor(user) === 'partner'
  return useNoProjects() && isCrmRoute && isModuleEnabled(user, 'crm') && !isPartner ? (
    <Navigate to="/setup" replace />
  ) : null
}

function LandingRedirect() {
  const user = useSession()
  return <Navigate to={resolveLandingPath(user)} replace />
}

function OverviewRoute() {
  const user = useSession()
  const destination = resolveLandingPath(user, '/overview')
  return destination === '/overview' ? <OverviewPage /> : <Navigate to={destination} replace />
}

function CrmIndexRedirect() {
  const user = useSession()
  return <Navigate to={crmLandingFor(user)} replace />
}

function CrmPortalGuard() {
  const user = useSession()
  const { pathname } = useLocation()
  const redirect = restrictedCrmPortalRedirect(user, pathname)
  return redirect ? <Navigate to={redirect} replace /> : <Outlet />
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
          <Routes>
            <Route path="/" element={<LandingRedirect />} />
            <Route path="/access-denied" element={<AccessDeniedPage />} />
            <Route path="/setup" element={<SetupPage />} />
            {/* Every CRM page sits behind the gate: no CRM access means a "no access" page. */}
            <Route element={<ModuleGate module="crm" />}>
              <Route element={<CrmPortalGuard />}>
                <Route path="/crm" element={<CrmIndexRedirect />} />
                <Route path="/crm/partner/*" element={<ChannelPartnerPortal />} />
                <Route path="/crm/dashboard" element={<DashboardPage />} />
                <Route
                  path="/crm/executive"
                  element={
                    <PermissionGate
                      any={[
                        'sales_planning:view',
                        'forecast:view',
                        'collections:view',
                        'payment_evidence:view',
                        'marketing_planning:view',
                      ]}
                    >
                      <ExecutivePage />
                    </PermissionGate>
                  }
                />
                <Route
                  path="/crm/action-center"
                  element={
                    <PermissionGate
                      any={[
                        'planning:view',
                        'sales_planning:view',
                        'marketing_planning:view',
                        'payment_evidence:view',
                        'collections:view',
                        'refunds:view',
                        'procurement_approval:view',
                      ]}
                    >
                      <ActionCenterPage />
                    </PermissionGate>
                  }
                />
                <Route path="/crm/marketing" element={<MarketingPage />} />
                <Route
                  path="/crm/marketing/projections"
                  element={
                    <PermissionGate any={['marketing_planning:view']}>
                      <MarketingProjectionsPage />
                    </PermissionGate>
                  }
                />
                <Route path="/crm/marketing/channels/:sourceId" element={<ChannelDetailPage />} />
                <Route path="/crm/campaign/*" element={<CampaignModule />} />
                <Route path="/crm/bookings/*" element={<BookingsModule />} />
                <Route path="/crm/inventory/*" element={<InventoryModule />} />
                {/* RC5 accounts payable beside Finance; the more specific path wins, Finance itself is unchanged. */}
                <Route path="/crm/finance/ap/*" element={<ApModule />} />
                <Route path="/crm/finance/*" element={<FinanceModule />} />
                <Route path="/crm/owners/*" element={<OwnersModule />} />
                {/* Channel partners promoted to top-level /crm/partners/* with legacy redirect. */}
                <Route path="/crm/partners/*" element={<PartnersModule />} />
                <Route
                  path="/crm/marketing/partners/*"
                  element={<Navigate to="/crm/partners" replace />}
                />
                <Route path="/crm/presales/*" element={<PreSalesModule />} />
                <Route path="/crm/milestones/*" element={<MilestonesModule />} />
                <Route path="/crm/commhub/*" element={<CommHubModule />} />
                <Route path="/crm/reports/*" element={<ReportsModule />} />
                <Route path="/crm/sales/*" element={<SalesModule />} />
              </Route>
            </Route>
            <Route path="/dashboard" element={<RedirectToCrm />} />
            <Route path="/marketing/*" element={<RedirectToCrm />} />
            <Route path="/campaign/*" element={<RedirectToCrm />} />
            <Route path="/presales/*" element={<RedirectToCrm />} />
            <Route path="/bookings/*" element={<RedirectToCrm />} />
            <Route path="/inventory/*" element={<RedirectToCrm />} />
            <Route path="/milestones/*" element={<RedirectToCrm />} />
            <Route path="/finance/*" element={<RedirectToCrm />} />
            <Route path="/owners/*" element={<RedirectToCrm />} />
            <Route path="/partners/*" element={<RedirectToCrm />} />
            <Route path="/commhub/*" element={<RedirectToCrm />} />
            <Route path="/reports/*" element={<RedirectToCrm />} />
            <Route path="/sales/*" element={<RedirectToCrm />} />
            {/* The platform-level control center is outside CRM navigation. */}
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/project-management/*" element={<ProjectManagementModule />} />
            {/* RC5 procurement and site stores; each screen checks its own procurement grants. */}
            <Route path="/procurement/*" element={<ProcurementModule />} />
            <Route path="/overview" element={<OverviewRoute />} />
            <Route path="/overview/configure/:moduleId" element={<ModuleConfigPage />} />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route element={<ModuleGate module="hrms" />}>
              <Route path="/hrms/*" element={<HrmsModule />} />
            </Route>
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
        {/* Public job application form for an open HRMS position. */}
        <Route path="/apply/:token" element={<PublicApplyPage />} />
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
