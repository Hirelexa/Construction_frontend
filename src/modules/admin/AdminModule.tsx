import { ArrowLeft, ClipboardList, CreditCard, Settings2, Users } from 'lucide-react'
import { Link, NavLink, Navigate, Route, Routes } from 'react-router-dom'
import logo from '../../assets/bonsai-logo.png'
import { Avatar, Badge, ToastProvider } from '@shared/components'
import { cn } from '@shared/utils/cn'
import AuditLogPage from './AuditLogPage'
import SiteConfigurationPage from './SiteConfigurationPage'
import UsersPage from './UsersPage'

const NAV = [
  ['Site configuration', '/admin/site-configuration', Settings2],
  ['Users', '/admin/users', Users],
  ['Audit log', '/admin/audit-log', ClipboardList],
] as const

/** Admin portal, mounted at /admin/*. It has its own frame, separate from the project app. */
export default function AdminModule() {
  return (
    <ToastProvider>
      <div className="min-h-screen bg-canvas font-sans">
        <header className="sticky top-0 z-30 flex h-[58px] items-center gap-3 border-b border-line bg-surface px-3 sm:px-4">
          <img src={logo} alt="Bonsai housing" className="h-[34px] w-auto" />
          <Badge tone="dark">Admin portal</Badge>
          <Link
            to="/dashboard"
            className="ml-auto flex items-center gap-1 text-caption font-medium text-foreground-body"
          >
            <ArrowLeft size={14} /> Back to app
          </Link>
          <Avatar name="Praveena K" size={34} className="bg-pale text-brand" />
        </header>

        <div className="flex flex-col lg:flex-row">
          <nav
            aria-label="Admin sections"
            className="flex shrink-0 gap-1 overflow-x-auto border-b border-line bg-surface p-3 lg:min-h-[calc(100vh-58px)] lg:w-[220px] lg:flex-col lg:border-r lg:border-b-0"
          >
            {NAV.map(([label, to, Icon]) => (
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
            {([['Billing', CreditCard]] as const).map(([label, Icon]) => (
              <span
                key={label}
                aria-disabled="true"
                className="flex items-center gap-2 rounded-control px-3 py-2 text-body whitespace-nowrap text-foreground-off"
              >
                <Icon size={16} /> {label}
                <Badge className="ml-auto">Soon</Badge>
              </span>
            ))}
          </nav>

          <main className="min-w-0 flex-1 p-4 sm:p-6">
            <div className="mx-auto max-w-[1180px]">
              <Routes>
                <Route index element={<Navigate to="site-configuration" replace />} />
                <Route path="site-configuration" element={<SiteConfigurationPage />} />
                <Route path="users" element={<UsersPage />} />
                <Route path="audit-log" element={<AuditLogPage />} />
                <Route path="*" element={<Navigate to="site-configuration" replace />} />
              </Routes>
            </div>
          </main>
        </div>
      </div>
    </ToastProvider>
  )
}
