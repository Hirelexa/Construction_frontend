import { ChevronRight, LogOut, Settings2 } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { displayRole, useSession } from '@shared/auth/session'
import { useSignOut } from '@shared/auth/useSignOut'
import { Avatar, Card, PageHeader } from '@shared/components'
// import ThemePicker from '@shared/theme/ThemePicker'
import OrganizationsCard from './OrganizationsCard'
import { ChangePasswordCard, SessionsCard } from './SecuritySection'

/** Signed-in user's profile, with the way to sign out. */
export default function ProfilePage() {
  const session = useSession()
  const signOut = useSignOut()
  const { pathname } = useLocation()
  if (!session) return null
  const role = displayRole(session, pathname)

  const details = [
    ['Name', session.name],
    ['Email', session.email],
    ['Role', role],
    ['Organization', session.organization],
    ['Projects', session.projects],
  ] as const

  return (
    <div className="flex flex-col gap-4">
      <PageHeader eyebrow="Account" title="Profile" subtitle="Your account details." />
      {/* Two columns on a wide screen, so the page does not leave its right half empty. */}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <Card>
            <div className="flex items-center gap-4">
              <Avatar name={session.name} size={56} className="bg-info-soft text-info" />
              <div>
                <div className="text-subheading">{session.name}</div>
                <div className="text-caption text-foreground-muted">{role}</div>
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-[120px_1fr] gap-y-3 text-body">
              {details.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-foreground-muted">{k}</dt>
                  <dd className="min-w-0 break-words">{v}</dd>
                </div>
              ))}
            </dl>
          </Card>
          <OrganizationsCard />
          <ChangePasswordCard />
        </div>
        <div className="flex flex-col gap-4">
          <SessionsCard />
          {/* <Card>
            <h2 className="text-heading">Appearance</h2>
            <p className="mb-3 text-caption text-foreground-muted">The colour theme of this app.</p>
            <ThemePicker />
          </Card> */}
          {session.permissions.some((p) =>
            ['roles:manage', 'users:manage', 'users:invite', 'audit:view'].includes(p),
          ) && (
            <Link
              to="/admin"
              className="flex items-center gap-3 rounded-card border border-line bg-surface p-card hover:bg-hover"
            >
              <Settings2 size={18} className="text-brand" />
              <span className="flex-1">
                <span className="block text-subheading">Site configuration</span>
                <span className="block text-caption text-foreground-muted">
                  Roles, permissions, users and audit log
                </span>
              </span>
              <ChevronRight size={16} className="text-foreground-muted" />
            </Link>
          )}
          <button
            type="button"
            onClick={signOut}
            className="flex items-center gap-3 rounded-card border border-line bg-surface p-card text-left hover:bg-danger-soft"
          >
            <LogOut size={18} className="text-danger" />
            <span className="flex-1">
              <span className="block text-subheading text-danger">Sign out</span>
              <span className="block text-caption text-foreground-muted">
                End your session on this device
              </span>
            </span>
          </button>
        </div>
      </div>
    </div>
  )
}
