import { useEffect } from 'react'
import { Building2 } from 'lucide-react'
import { loadOrganizations, myOrganizations } from '@shared/auth/organizations'
import { useSession } from '@shared/auth/session'
import { useSwitchOrganization } from '@shared/auth/useSwitchOrganization'
import { Badge, Button, Card } from '@shared/components'

/**
 * Every organization this account belongs to, with the one in use marked and a button to switch.
 * Switching starts a new session in that organization (its own projects, modules and role).
 */
export default function OrganizationsCard() {
  const session = useSession()
  const organizations = myOrganizations.use()
  const { pick, busy, problem, currentId } = useSwitchOrganization()

  useEffect(() => {
    loadOrganizations().catch(() => undefined)
  }, [])

  const rows =
    organizations.length > 0
      ? organizations
      : session
        ? [{ id: session.organizationId ?? 'current', name: session.organization }]
        : []

  return (
    <Card>
      <h2 className="text-heading">Organizations</h2>
      <p className="mb-3 text-caption text-foreground-muted">
        {rows.length > 1
          ? 'Your account belongs to more than one organization. Switch to work in another.'
          : 'Your account belongs to one organization.'}
      </p>
      <ul aria-label="Your organizations" className="flex flex-col gap-2">
        {rows.map((o) => {
          const current = o.id === currentId || rows.length === 1
          return (
            <li
              key={o.id}
              className="flex items-center gap-3 rounded-control border border-line px-3 py-2"
            >
              <Building2 size={16} className="text-foreground-muted" />
              <span className="min-w-0 flex-1 truncate text-body">{o.name}</span>
              {current ? (
                <Badge tone="success">Current</Badge>
              ) : (
                <Button
                  disabled={busy !== null}
                  aria-label={`Switch to ${o.name}`}
                  onClick={() => void pick(o.id)}
                >
                  {busy === o.id ? 'Switching…' : 'Switch'}
                </Button>
              )}
            </li>
          )
        })}
      </ul>
      {problem && (
        <p role="alert" className="mt-2 text-caption text-danger">
          {problem}
        </p>
      )}
    </Card>
  )
}
