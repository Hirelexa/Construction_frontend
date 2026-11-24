import { useState, type FormEvent } from 'react'
import { AlertCircle, Eye, EyeOff } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button, Checkbox, FormField, Input } from '@shared/components'
import { cn } from '@shared/utils/cn'
import { signIn, signInErrorMessage } from './authService'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type FieldErrors = { email?: string; password?: string }

function validate(email: string, password: string): FieldErrors {
  const errors: FieldErrors = {}
  if (!email.trim()) errors.email = 'Enter your email address.'
  else if (!EMAIL_PATTERN.test(email.trim())) errors.email = 'Enter a valid email address.'
  if (!password) errors.password = 'Enter your password.'
  return errors
}

/**
 * The sign-in form. On success the session starts and the page redirects; this component does not
 * touch navigation. Failed attempts never reveal why (the backend answers identically).
 */
export default function SignInForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const found = validate(email, password)
    setErrors(found)
    setFormError(null)
    if (found.email || found.password) return
    setBusy(true)
    try {
      await signIn(email, password, remember)
    } catch (error) {
      setFormError(signInErrorMessage(error))
      setPassword('')
      setBusy(false)
    }
  }

  return (
    <>
      <form onSubmit={onSubmit} noValidate className="mt-6 flex flex-col gap-4">
        <FormField label="Email" error={errors.email}>
          <Input
            type="email"
            name="email"
            autoComplete="username"
            autoFocus
            placeholder="you@company.com"
            value={email}
            aria-invalid={errors.email ? true : undefined}
            onChange={(e) => setEmail(e.target.value)}
          />
        </FormField>

        <FormField label="Password" error={errors.password}>
          <span className="relative block">
            <Input
              type={showPassword ? 'text' : 'password'}
              name="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              className="pr-[42px]"
              value={password}
              aria-invalid={errors.password ? true : undefined}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              onClick={() => setShowPassword((v) => !v)}
              className="absolute top-0 right-0 flex h-[38px] w-[40px] items-center justify-center rounded-control text-foreground-muted hover:text-foreground-ink"
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </span>
        </FormField>

        <div className="flex items-center justify-between gap-3">
          <Checkbox
            label="Keep me signed in on this device"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
          />
          <Link
            to="/forgot-password"
            className="text-caption font-semibold text-brand hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        {formError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-control bg-danger-soft px-3 py-[9px] text-body text-danger"
          >
            <AlertCircle size={15} className="shrink-0" aria-hidden="true" />
            {formError}
          </div>
        )}

        <Button
          type="submit"
          variant="primary"
          size="xl"
          aria-busy={busy}
          className={cn('w-full', busy && 'opacity-70')}
        >
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>

      <p className="mt-6 text-caption text-foreground-muted">
        Need access? Ask your administrator to invite you.
      </p>
      <p className="mt-2 text-caption text-foreground-muted">
        New to Construction OS?{' '}
        <Link to="/request-access" className="font-semibold text-brand hover:underline">
          Request access for your organization
        </Link>
      </p>
    </>
  )
}
