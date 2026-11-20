import { useState, type FormEvent } from 'react'
import { AlertCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button, FormField, Input } from '@shared/components'
import AuthCard from './AuthCard'
import { flowErrorMessage, forgotPassword } from './flows'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Ask for a reset link. The answer is the same whether or not the email has an account. */
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!EMAIL_PATTERN.test(email.trim())) return setError('Enter a valid email address.')
    setError(null)
    setBusy(true)
    try {
      await forgotPassword(email)
      setSent(true)
    } catch (err) {
      setError(flowErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  if (sent) {
    return (
      <AuthCard title="Check your email">
        <p role="status" className="mt-3 text-body text-foreground-muted">
          If that address has an account, a link to reset the password is on its way. It works once
          and expires in 30 minutes.
        </p>
        <Link to="/sign-in" className="mt-6 inline-block text-body font-semibold text-brand">
          Back to sign in
        </Link>
      </AuthCard>
    )
  }

  return (
    <AuthCard
      title="Forgot your password?"
      subtitle="Enter your email and we will send a reset link."
    >
      <form onSubmit={onSubmit} noValidate className="mt-6 flex flex-col gap-4">
        <FormField label="Email">
          <Input
            type="email"
            autoComplete="username"
            autoFocus
            placeholder="you@company.com"
            value={email}
            aria-invalid={error ? true : undefined}
            onChange={(e) => setEmail(e.target.value)}
          />
        </FormField>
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
          {busy ? 'Sending…' : 'Send reset link'}
        </Button>
      </form>
      <Link to="/sign-in" className="mt-6 inline-block text-body font-semibold text-brand">
        Back to sign in
      </Link>
    </AuthCard>
  )
}
