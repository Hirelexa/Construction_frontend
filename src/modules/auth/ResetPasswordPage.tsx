import { useState, type FormEvent } from 'react'
import { AlertCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@shared/components'
import AuthCard from './AuthCard'
import PasswordInput from './PasswordInput'
import { flowErrorMessage, resetPassword, useFragmentToken } from './flows'

/** Where an emailed reset link lands (`/reset-password#token=...`). */
export default function ResetPasswordPage() {
  const token = useFragmentToken()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  if (!token) {
    return (
      <AuthCard title="This reset link can't be used">
        <p className="mt-3 text-body text-foreground-muted">
          The link is incomplete. Open it again from your email, or ask for a new one.
        </p>
        <Link
          to="/forgot-password"
          className="mt-6 inline-block text-body font-semibold text-brand"
        >
          Send a new link
        </Link>
      </AuthCard>
    )
  }

  if (done) {
    return (
      <AuthCard title="Password changed">
        <p role="status" className="mt-3 text-body text-foreground-muted">
          Your password has been changed and you were signed out everywhere. Sign in with the new
          password.
        </p>
        <Link to="/sign-in" className="mt-6 inline-block text-body font-semibold text-brand">
          Go to sign in
        </Link>
      </AuthCard>
    )
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (busy || !token) return
    if (!password) return setError('Choose a new password.')
    setError(null)
    setBusy(true)
    try {
      await resetPassword(token, password)
      setDone(true)
    } catch (err) {
      setError(flowErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthCard title="Choose a new password">
      <form onSubmit={onSubmit} noValidate className="mt-6 flex flex-col gap-4">
        <PasswordInput
          label="New password"
          value={password}
          onChange={setPassword}
          hint="At least 12 characters. A few random words work well."
        />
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
          {busy ? 'Saving…' : 'Change password'}
        </Button>
      </form>
    </AuthCard>
  )
}
