import { useState } from 'react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { Button, Card, Select, useToast } from '@shared/components'
import { listPortalCandidates, setPortalUser, type Partner } from './api'

/**
 * Which login uses the partner portal as this partner. Giving someone the Channel Partner role
 * (Users page) lets them in; this link says whose business they see. The server refuses a login
 * that lacks the role or is already linked to another partner, and says why.
 */
export default function PortalAccessCard({
  partner,
  onSaved,
}: {
  partner: Partner
  onSaved: (p: Partner) => void
}) {
  const canManage = useCan('partners:manage') && partner.status !== 'terminated'
  const toast = useToast()
  const people = useAsync('partners:portal-candidates', listPortalCandidates, {
    enabled: canManage,
  })
  const [choice, setChoice] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const labelOf = (p: { name: string; email: string }) => `${p.name} (${p.email})`
  const options = (people.data ?? []).filter((p) => p.id !== partner.portalUser?.id)

  async function save(userId: string | null) {
    setBusy(true)
    setError(null)
    try {
      onSaved(await setPortalUser(partner.id, userId))
      setChoice('')
      toast(userId ? 'Portal login linked' : 'Portal login removed')
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-heading">Portal login</h2>
      {partner.portalUser ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-body">
            <span className="font-medium">{partner.portalUser.name}</span> signs in to the partner
            portal as this partner.
          </p>
          {canManage && (
            <Button size="md" disabled={busy} onClick={() => save(null)}>
              Remove login
            </Button>
          )}
        </div>
      ) : (
        <p className="text-body text-foreground-muted">
          No login is linked, so this partner cannot use the portal yet.
        </p>
      )}
      {canManage && (
        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label="Portal login"
            className="min-w-[220px] flex-1"
            placeholder={partner.portalUser ? 'Change login…' : 'Choose a login…'}
            options={options.map(labelOf)}
            value={
              options.find((p) => p.id === choice)
                ? labelOf(options.find((p) => p.id === choice)!)
                : ''
            }
            onChange={(e) =>
              setChoice(options.find((p) => labelOf(p) === e.target.value)?.id ?? '')
            }
          />
          <Button size="md" disabled={busy || !choice} onClick={() => save(choice)}>
            Link login
          </Button>
        </div>
      )}
      {canManage && (
        <p className="text-caption text-foreground-muted">
          The person needs the Channel Partner role in CRM module access first (invite them from the
          Users page).
        </p>
      )}
      {error && (
        <p role="alert" className="text-body text-danger">
          {error}
        </p>
      )}
    </Card>
  )
}
