import { useEffect, useState, type FormEvent } from 'react'
import { AlertCircle } from 'lucide-react'
import { Link, Navigate } from 'react-router-dom'
import { resolveLandingPath } from '@shared/auth/access'
import { useAuthStatus, useSession } from '@shared/auth/session'
import { Button, FormField, Input } from '@shared/components'
import AppLoading from '@shared/layout/AppLoading'
import AuthCard from './AuthCard'
import PasswordInput from './PasswordInput'
import {
  acceptInvite,
  flowErrorMessage,
  inviteInfo,
  useFragmentToken,
  type InviteInfo,
} from './flows'

const HINT = 'At least 12 characters. A few random words work well.'

/** Where an emailed invitation lands (`/accept-invite#token=...`): set a password and join. */
export default function AcceptInvitePage() {
  const token = useFragmentToken()
  const status = useAuthStatus()
  const user = useSession()
  const [info, setInfo] = useState<InviteInfo | null>(null)
  const [loadError, setLoadError] = useState<string | null>(token ? null : 'missing')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!token) return
    let live = true
    inviteInfo(token)
      .then((found) => {
        if (!live) return
        setInfo(found)
        setName(found.name ?? '')
      })
      .catch((e: unknown) => live && setLoadError(flowErrorMessage(e)))
    return () => {
      live = false
    }
  }, [token])

  if (status === 'loading') return <AppLoading />
  // Send the new member to a module they can open (an HRMS-only role lands in HRMS, not CRM).
  if (status === 'signed-in') return <Navigate to={resolveLandingPath(user)} replace />

  if (loadError !== null || !token) {
    return (
      <AuthCard title="This invitation can't be used">
        <p className="mt-3 text-body text-foreground-muted">
          {loadError === 'missing' || !loadError
            ? 'The link is incomplete. Open it again from your email.'
            : loadError}{' '}
          Ask your administrator to send a new invitation.
        </p>
        <Link to="/sign-in" className="mt-6 inline-block text-body font-semibold text-brand">
          Go to sign in
        </Link>
      </AuthCard>
    )
  }
  if (!info) return <AppLoading />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (busy || !token) return
    if (!name.trim()) return setError('Enter your name.')
    if (!password) return setError('Choose a password.')
    setError(null)
    setBusy(true)
    try {
      await acceptInvite(token, name, password) // signs in; this page then redirects
    } catch (err) {
      setError(flowErrorMessage(err))
      setBusy(false)
    }
  }

  return (
    <AuthCard
      title={`Join ${info.organization}`}
      subtitle={`You were invited as ${info.role}. Choose a password to finish.`}
    >
      <form onSubmit={onSubmit} noValidate className="mt-6 flex flex-col gap-4">
        <FormField label="Email">
          <Input type="email" value={info.email} readOnly aria-readonly="true" />
        </FormField>
        <FormField label="Your name">
          <Input
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full name"
          />
        </FormField>
        <PasswordInput label="Password" value={password} onChange={setPassword} hint={HINT} />
        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-control bg-danger-soft px-3 py-[9px] text-body text-danger"
          >
            <AlertCircle size={15} className="shrink-0" aria-hidden="true" />
            {error}
          </div>
        )}
        <Button type="submit" variant="primary" size="xl" aria-busy={busy} className="w-full">
          {busy ? 'Creating your account…' : 'Create account and sign in'}
        </Button>
      </form>
    </AuthCard>
  )
}
