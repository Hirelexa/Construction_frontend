import { useEffect } from 'react'
import { Building2, Check } from 'lucide-react'
import { loadOrganizations, myOrganizations } from '../auth/organizations'
import { useSession } from '../auth/session'
import { useSwitchOrganization } from '../auth/useSwitchOrganization'
import { MenuItem } from '../components'

/**
 * "Organizations" rows for the account menu: the one you are in (ticked) and every other one the
 * account belongs to. Picking another starts a new session there and reloads the app. Someone who
 * belongs to a single organization sees just that one, so it is clear which one they are in.
 */
export default function OrganizationSwitcher({ onDone }: { onDone: () => void }) {
  const session = useSession()
  const organizations = myOrganizations.use()
  const { pick, busy, problem, currentId } = useSwitchOrganization(onDone)

  useEffect(() => {
    loadOrganizations().catch(() => undefined)
  }, [])

  // Until the list arrives (or if it cannot be loaded) the organization of the session stands alone.
  const rows =
    organizations.length > 0
      ? organizations
      : session
        ? [{ id: session.organizationId ?? 'current', name: session.organization }]
        : []

  return (
    <div role="group" aria-label="Switch organization">
      <div className="my-1 h-px bg-line" />
      <div className="px-[10px] pt-1 pb-1 text-label uppercase text-foreground-muted">
        {rows.length > 1 ? 'Switch organization' : 'Organization'}
      </div>
      {rows.map((o) => {
        const current = o.id === currentId || rows.length === 1
        return (
          <MenuItem key={o.id} onClick={() => void pick(o.id)}>
            <Building2 size={15} />
            <span className="min-w-0 flex-1 truncate">{o.name}</span>
            {current && <Check size={14} aria-label="Current organization" />}
            {busy === o.id && (
              <span className="text-caption text-foreground-muted">Switching…</span>
            )}
          </MenuItem>
        )
      })}
      {problem && (
        <p role="alert" className="px-[10px] py-1 text-caption text-danger">
          {problem}
        </p>
      )}
    </div>
  )
}
