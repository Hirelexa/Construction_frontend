import { ChevronRight, Settings2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Avatar, Card, PageHeader } from '@shared/components'

const DETAILS = [
  ['Name', 'Praveena K'],
  ['Email', 'praveena@example.com'],
  ['Role', 'Administrator'],
  ['Projects', 'All projects'],
] as const

/** Signed-in user's profile. Sample data until sign-in is wired to the backend. */
export default function ProfilePage() {
  return (
    <div className="flex max-w-[640px] flex-col gap-4">
      <PageHeader eyebrow="Account" title="Profile" subtitle="Your account details." />
      <Card>
        <div className="flex items-center gap-4">
          <Avatar name="Praveena K" size={56} className="bg-info-soft text-info" />
          <div>
            <div className="text-subheading">Praveena K</div>
            <div className="text-caption text-foreground-muted">Administrator</div>
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-[120px_1fr] gap-y-3 text-body">
          {DETAILS.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-foreground-muted">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <Link
        to="/admin/site-configuration"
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
    </div>
  )
}
