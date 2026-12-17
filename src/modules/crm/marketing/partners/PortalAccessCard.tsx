import { useState } from 'react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { Button, Card, FormField, Input, Modal, Select, useToast } from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import { invitePartnerToPortal, listPortalCandidates, setPortalUser, type Partner } from './api'

/**
 * How a partner gets into the portal. The normal way is one step: send them an invitation, they
 * set a password from the email, and their new login is linked to this partner when they accept.
 * A login that already exists can be linked by hand instead. The server refuses a login that lacks
 * the Channel Partner role or belongs to another partner, and says why.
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
    enabled: canManage && !partner.portalUser,
  })
  const [choice, setChoice] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [inviting, setInviting] = useState(false)

  const labelOf = (p: { name: string; email: string }) => `${p.name} (${p.email})`
  const options = people.data ?? []
  const chosen = options.find((p) => p.id === choice)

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
      <h2 className="text-heading">Portal access</h2>
      {partner.portalUser ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-body">
            <span className="font-medium">{partner.portalUser.name}</span> signs in to the partner
            portal as this partner.
          </p>
          {canManage && (
            <Button size="md" disabled={busy} onClick={() => void save(null)}>
              Remove login
            </Button>
          )}
        </div>
      ) : partner.portalInvitation ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-body">
            Invitation sent to <span className="font-medium">{partner.portalInvitation.email}</span>
            . It expires on {fmtDayYear(partner.portalInvitation.expiresAt)}. The partner is linked
            as soon as they set a password.
          </p>
          {canManage && (
            <Button size="md" onClick={() => setInviting(true)}>
              Resend
            </Button>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-body text-foreground-muted">
            This partner cannot use the portal yet. Invite them by email: they set a password and
            see only their own leads, projects and commission.
          </p>
          {canManage && (
            <Button size="md" variant="primary" onClick={() => setInviting(true)}>
              Invite to portal
            </Button>
          )}
        </div>
      )}
      {canManage && !partner.portalUser && (
        <div className="flex flex-col gap-2 border-t border-line pt-3">
          <p className="text-caption text-foreground-muted">
            Or link someone who already has a login (they need the Channel Partner role in CRM
            module access).
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Existing login"
              className="min-w-[220px] flex-1"
              placeholder="Choose a login…"
              options={options.map(labelOf)}
              value={chosen ? labelOf(chosen) : ''}
              onChange={(e) =>
                setChoice(options.find((p) => labelOf(p) === e.target.value)?.id ?? '')
              }
            />
            <Button size="md" disabled={busy || !choice} onClick={() => void save(choice)}>
              Link login
            </Button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="text-body text-danger">
          {error}
        </p>
      )}
      {inviting && (
        <InviteModal
          partner={partner}
          onClose={() => setInviting(false)}
          onSent={(email) => {
            setInviting(false)
            toast(`Invitation sent to ${email}`)
            onSaved({
              ...partner,
              portalInvitation: {
                email,
                expiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
              },
            })
          }}
        />
      )}
    </Card>
  )
}

function InviteModal({
  partner,
  onClose,
  onSent,
}: {
  partner: Partner
  onClose: () => void
  onSent: (email: string) => void
}) {
  const [email, setEmail] = useState(partner.portalInvitation?.email ?? partner.email ?? '')
  const [name, setName] = useState(partner.name)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ready = /^\S+@\S+\.\S+$/.test(email.trim()) && name.trim() !== ''

  async function send() {
    setBusy(true)
    setError(null)
    try {
      await invitePartnerToPortal(partner.id, email.trim(), name.trim())
      onSent(email.trim())
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      title="Invite to the partner portal"
      subtitle={`${partner.name} · ${partner.code}`}
      onClose={onClose}
      closeOnBackdrop={!busy}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!ready || busy} onClick={() => void send()}>
            {busy ? 'Sending…' : 'Send invitation'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-body text-foreground-muted">
          They get an email with a link to set a password. After that they see the partner portal
          only, never HRMS or the company CRM.
        </p>
        <FormField label="Email" required>
          <Input
            type="email"
            value={email}
            maxLength={254}
            onChange={(e) => setEmail(e.target.value)}
          />
        </FormField>
        <FormField label="Name" required>
          <Input value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
        </FormField>
        {error && (
          <p role="alert" className="text-body text-danger">
            {error}
          </p>
        )}
      </div>
    </Modal>
  )
}
