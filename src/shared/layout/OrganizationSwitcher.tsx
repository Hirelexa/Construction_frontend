import { useEffect, useState } from 'react'
import { Building2, Check } from 'lucide-react'
import { errorMessage } from '../api/client'
import {
  loadOrganizations,
  myOrganizations,
  reloadApp,
  switchOrganization,
} from '../auth/organizations'
import { useSession } from '../auth/session'
import { MenuItem } from '../components'

/**
 * "Switch organization" rows for the account menu. Shown only when the account belongs to more
 * than one organization; picking one starts a new session there and reloads the app.
 */
export default function OrganizationSwitcher({ onDone }: { onDone: () => void }) {
  const session = useSession()
  const organizations = myOrganizations.use()
  const [busy, setBusy] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    loadOrganizations().catch(() => undefined)
  }, [])

  if (organizations.length < 2) return null

  const pick = async (id: string) => {
    if (busy || id === session?.organizationId) return
    setBusy(id)
    setProblem(null)
    try {
      await switchOrganization(id)
      onDone()
      reloadApp('/overview')
    } catch (error) {
      setBusy(null)
      setProblem(errorMessage(error))
    }
  }

  return (
    <div role="group" aria-label="Switch organization">
      <div className="my-1 h-px bg-line" />
      <div className="px-[10px] pt-1 pb-1 text-label uppercase text-foreground-muted">
        Organizations
      </div>
      {organizations.map((o) => {
        const current = o.id === session?.organizationId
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
