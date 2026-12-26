import { createElement, lazy, type ComponentType } from 'react'

type Page = ComponentType & { preload: () => Promise<unknown> }

/**
 * A page whose code is its own chunk, fetched the first time it is opened, so a refresh downloads
 * the shell and the one page on screen instead of the whole app. Once its code has arrived the page
 * renders straight away, without passing through the loading fallback again.
 */
function page<K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K): Page {
  let loaded: ComponentType | null = null
  const fetchPage = () =>
    load().then((m) => {
      loaded = m[name]
      return { default: loaded }
    })
  const Lazy = lazy(fetchPage)
  const Component = (props: object) => createElement(loaded ?? Lazy, props)
  Component.displayName = name
  return Object.assign(Component, { preload: fetchPage })
}

// Pages load from their feature folder's index rather than the module barrels (`@modules/crm`),
// which would pull every page into one chunk.
export const AdminModule = page(() => import('@modules/admin'), 'AdminModule')
export const ProjectManagementModule = page(
  () => import('@modules/project-management'),
  'ProjectManagementModule',
)
export const SetupPage = page(() => import('@modules/onboarding'), 'SetupPage')
export const BookingsModule = page(() => import('@modules/crm/bookings'), 'BookingsModule')
export const CampaignModule = page(() => import('@modules/crm/campaign'), 'CampaignModule')
export const DashboardPage = page(() => import('@modules/crm/dashboard'), 'DashboardPage')
export const FinanceModule = page(() => import('@modules/crm/finance'), 'FinanceModule')
export const InventoryModule = page(() => import('@modules/crm/inventory'), 'InventoryModule')
export const MarketingPage = page(() => import('@modules/crm/marketing'), 'MarketingPage')
export const ChannelDetailPage = page(() => import('@modules/crm/marketing'), 'ChannelDetailPage')
export const ExecutivePage = page(() => import('@modules/crm/executive'), 'ExecutivePage')
export const ActionCenterPage = page(() => import('@modules/crm/executive'), 'ActionCenterPage')
export const MarketingProjectionsPage = page(
  () => import('@modules/crm/marketing'),
  'MarketingProjectionsPage',
)
export const OwnersModule = page(() => import('@modules/crm/owners'), 'OwnersModule')
export const SalesModule = page(() => import('@modules/crm/sales'), 'SalesModule')
export const SignInPage = page(() => import('@modules/auth/SignInPage'), 'default')
export const AcceptInvitePage = page(() => import('@modules/auth/AcceptInvitePage'), 'default')
export const ForgotPasswordPage = page(() => import('@modules/auth/ForgotPasswordPage'), 'default')
export const ResetPasswordPage = page(() => import('@modules/auth/ResetPasswordPage'), 'default')
export const RequestAccessPage = page(() => import('@modules/auth/RequestAccessPage'), 'default')
export const ProfilePage = page(() => import('@modules/profile'), 'ProfilePage')
export const OverviewPage = page(() => import('@modules/overview'), 'OverviewPage')
export const ModuleConfigPage = page(() => import('@modules/overview'), 'ModuleConfigPage')
export const NotificationsPage = page(() => import('@modules/overview'), 'NotificationsPage')
export const PartnersModule = page(() => import('@modules/crm/marketing'), 'PartnersModule')
export const ChannelPartnerPortal = page(
  () => import('@modules/crm/portals/ChannelPartnerPortal'),
  'default',
)
export const HrmsModule = page(() => import('@modules/hrms'), 'HrmsModule')
// RC5 procurement (/procurement/*) and accounts payable (/crm/finance/ap/*): one workspace, two address roots.
export const ProcurementModule = page(() => import('@modules/procurement'), 'ProcurementModule')
export const ApModule = page(() => import('@modules/procurement'), 'ApModule')
export const LinkRedirectPage = page(() => import('@modules/links'), 'LinkRedirectPage')
export const UnsubscribePage = page(() => import('@modules/unsubscribe'), 'UnsubscribePage')
export const CaptureFormPage = page(() => import('@modules/capture'), 'CaptureFormPage')
export const PreSalesModule = page(() => import('@modules/crm/presales'), 'default')
export const MilestonesModule = page(() => import('@modules/crm/milestones'), 'default')
export const CommHubModule = page(() => import('@modules/crm/commhub'), 'default')
export const ReportsModule = page(() => import('@modules/crm/reports'), 'default')
export const PublicApplyPage = page(() => import('@modules/hrms/PublicApplyPage'), 'default')

const ALL: readonly Page[] = [
  AdminModule,
  ProjectManagementModule,
  SetupPage,
  BookingsModule,
  CampaignModule,
  DashboardPage,
  FinanceModule,
  InventoryModule,
  MarketingPage,
  MarketingProjectionsPage,
  ExecutivePage,
  ActionCenterPage,
  ChannelDetailPage,
  OwnersModule,
  SalesModule,
  SignInPage,
  AcceptInvitePage,
  ForgotPasswordPage,
  ResetPasswordPage,
  RequestAccessPage,
  ProfilePage,
  OverviewPage,
  ModuleConfigPage,
  NotificationsPage,
  PartnersModule,
  HrmsModule,
  LinkRedirectPage,
  UnsubscribePage,
  CaptureFormPage,
  PreSalesModule,
  MilestonesModule,
  CommHubModule,
  ReportsModule,
  PublicApplyPage,
]

/** Fetch every page's code now. The tests use it so pages render at once, as before splitting. */
export const preloadAllPages = (): Promise<unknown> => Promise.all(ALL.map((p) => p.preload()))

/** The page each address opens, by its first path segment. */
const BY_SECTION: Record<string, Page> = {
  admin: AdminModule,
  'project-management': ProjectManagementModule,
  setup: SetupPage,
  bookings: BookingsModule,
  campaign: CampaignModule,
  dashboard: DashboardPage,
  executive: ExecutivePage,
  'action-center': ActionCenterPage,
  finance: FinanceModule,
  inventory: InventoryModule,
  marketing: MarketingPage,
  owners: OwnersModule,
  sales: SalesModule,
  'sign-in': SignInPage,
  'accept-invite': AcceptInvitePage,
  'forgot-password': ForgotPasswordPage,
  'reset-password': ResetPasswordPage,
  'request-access': RequestAccessPage,
  profile: ProfilePage,
  overview: OverviewPage,
  notifications: NotificationsPage,
  partners: PartnersModule,
  presales: PreSalesModule,
  milestones: MilestonesModule,
  commhub: CommHubModule,
  reports: ReportsModule,
  hrms: HrmsModule,
  l: LinkRedirectPage,
  unsubscribe: UnsubscribePage,
  capture: CaptureFormPage,
}

/**
 * Start fetching the code of the page at `pathname` straight away, alongside the sign-in check,
 * instead of after it. CRM pages sit under `/crm/...`; "/" and "/crm" open the dashboard; a
 * channel's page and the channel partners are part of Marketing.
 */
export function preloadPageFor(pathname: string): void {
  const parts = pathname.split('/').slice(1)
  if (parts[0] === 'crm') parts.shift()
  const section = parts[0] || 'dashboard'
  const target =
    section === 'marketing' && parts[1] === 'channels'
      ? ChannelDetailPage
      : section === 'marketing' && parts[1] === 'projections'
        ? MarketingProjectionsPage
        : section === 'marketing' && parts[1] === 'partners'
          ? PartnersModule
          : BY_SECTION[section]
  target?.preload().catch(() => undefined) // a failed preload is retried when the page renders
}
