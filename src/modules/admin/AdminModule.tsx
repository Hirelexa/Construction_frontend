import {
  ArrowLeft,
  Building2,
  ClipboardList,
  FolderKanban,
  KeyRound,
  Layers,
  Palette,
  UsersRound,
  Settings2,
  Users,
} from 'lucide-react'
import { Link, NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { useSession } from '@shared/auth/session'
import { ToastProvider } from '@shared/components'
import CompanyMark from '@shared/branding/CompanyMark'
import UserMenu from '@shared/layout/UserMenu'
import { cn } from '@shared/utils/cn'
import ModuleAccessPage from './access/ModuleAccessPage'
import ProjectMembersPage from './access/ProjectMembersPage'
import AppearancePage from './AppearancePage'
import AuditLogPage from './AuditLogPage'
import CompanyPage from './CompanyPage'
import PlanPage from './PlanPage'
import ProjectsPage from './ProjectsPage'
import SiteConfigurationPage from './SiteConfigurationPage'
import SourcesSettingsPage from './SourcesSettingsPage'
import UsersPage from './UsersPage'

/** Each section and the permission(s) that open it; the server enforces the same rules. */
const NAV = [
  ['Site configuration', '/admin/site-configuration', Settings2, ['roles:manage']],
  // Anyone who administers the portal can see the projects; only `roles:manage` can change them.
  [
    'Projects',
    '/admin/projects',
    FolderKanban,
    ['roles:manage', 'users:manage', 'users:invite', 'audit:view'],
  ],
  [
    'Lead sources & keys',
    '/admin/sources',
    KeyRound,
    ['roles:manage', 'sales:sources', 'marketing:connect'],
  ],
  ['Users', '/admin/users', Users, ['users:manage', 'users:invite']],
  ['Module access', '/admin/module-access', Layers, ['users:manage', 'users:invite']],
  ['Project members', '/admin/project-members', UsersRound, ['users:manage', 'users:invite']],
  ['Your plan', '/admin/plan', Layers, ['users:manage', 'users:invite', 'roles:manage']],
  ['Audit log', '/admin/audit-log', ClipboardList, ['audit:view']],
  // A personal preference for this device: anyone who can open Settings can choose a theme.
  [
    'Appearance',
    '/admin/appearance',
    Palette,
    ['roles:manage', 'users:manage', 'users:invite', 'audit:view'],
  ],
  // Anyone who administers the portal can see the logo; only `roles:manage` can change it.
  [
    'Organization',
    '/admin/organization',
    Building2,
    ['roles:manage', 'users:manage', 'users:invite', 'audit:view'],
  ],
] as const

/** Admin portal, mounted at /admin/*. It has its own frame, separate from the project app. */
export default function AdminModule() {
  const held = new Set(useSession()?.permissions ?? [])
  const sections = NAV.filter(([, , , needs]) => needs.some((p) => held.has(p)))
  if (sections.length === 0) {
    return (
      <ToastProvider>
        <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-canvas font-sans">
          <h1 className="text-heading">You do not have access to administration</h1>
          <Link to="/crm/dashboard" className="text-body font-semibold text-brand">
            Back to app
          </Link>
        </div>
      </ToastProvider>
    )
  }
  // /admin opens the first section as before; the Projects list is not the landing page.
  const landing = sections.find(([, to]) => to !== '/admin/projects') ?? sections[0]
  const first = landing[1].replace('/admin/', '')
  return (
    <ToastProvider>
      <div className="min-h-screen bg-canvas font-sans">
        {/* Same frame as the app header (ProjectShell): width, side padding and height, so the
            logo sits in exactly the same place on both. */}
        <header className="sticky top-0 z-30 border-b border-line bg-surface">
          <div className="mx-auto flex min-h-[68px] max-w-[1600px] lg:min-h-[74px] items-center gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <CompanyMark to="/overview" />
            <div className="ml-auto flex items-center gap-4">
              <Link
                to="/overview"
                className="text-caption font-medium text-foreground-body hover:text-foreground-ink"
              >
                Control center
              </Link>
              <Link
                to="/crm/dashboard"
                className="flex items-center gap-1 text-caption font-medium text-foreground-body hover:text-foreground-ink"
              >
                <ArrowLeft size={14} /> Back to app
              </Link>
            </div>
          </div>
        </header>

        <div className="flex flex-col lg:flex-row">
          <nav
            aria-label="Admin sections"
            className="flex shrink-0 gap-1 overflow-x-auto border-b border-line bg-surface p-3 lg:min-h-[calc(100vh-75px)] lg:w-[220px] lg:flex-col lg:border-r lg:border-b-0"
          >
            {sections.map(([label, to, Icon]) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-2 rounded-control px-3 py-2 text-body font-medium whitespace-nowrap',
                    isActive ? 'bg-pale text-brand' : 'text-foreground-body hover:bg-hover',
                  )
                }
              >
                <Icon size={16} /> {label}
              </NavLink>
            ))}
            <div className="ml-auto flex items-center lg:mt-auto lg:ml-0 lg:px-3 lg:pt-3">
              <UserMenu />
            </div>
          </nav>

          <main className="min-w-0 flex-1 p-4 sm:p-6">
            <div className="mx-auto max-w-[1180px]">
              <Routes>
                <Route index element={<Navigate to={first} replace />} />
                {sections.some(([, to]) => to.endsWith('site-configuration')) && (
                  <Route path="site-configuration" element={<SiteConfigurationPage />} />
                )}
                {sections.some(([, to]) => to.endsWith('projects')) && (
                  <Route path="projects" element={<ProjectsPage />} />
                )}
                {sections.some(([, to]) => to.endsWith('sources')) && (
                  <Route path="sources" element={<SourcesSettingsPage />} />
                )}
                {sections.some(([, to]) => to.endsWith('users')) && (
                  <Route path="users" element={<UsersPage />} />
                )}
                {sections.some(([, to]) => to.endsWith('module-access')) && (
                  <Route path="module-access" element={<ModuleAccessPage />} />
                )}
                {sections.some(([, to]) => to.endsWith('plan')) && (
                  <Route path="plan" element={<PlanPage />} />
                )}
                {sections.some(([, to]) => to.endsWith('project-members')) && (
                  <Route path="project-members" element={<ProjectMembersPage />} />
                )}
                {sections.some(([, to]) => to.endsWith('audit-log')) && (
                  <Route path="audit-log" element={<AuditLogPage />} />
                )}
                {sections.some(([, to]) => to.endsWith('appearance')) && (
                  <Route path="appearance" element={<AppearancePage />} />
                )}
                {sections.some(([, to]) => to.endsWith('organization')) && (
                  <>
                    <Route path="organization" element={<CompanyPage />} />
                    {/* The page used to be called Company; keep old links and bookmarks working. */}
                    <Route path="company" element={<Navigate to="/admin/organization" replace />} />
                  </>
                )}
                <Route path="*" element={<Navigate to={first} replace />} />
              </Routes>
            </div>
          </main>
        </div>
      </div>
    </ToastProvider>
  )
}
