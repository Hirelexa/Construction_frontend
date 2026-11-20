import { useState, type FormEvent } from 'react'
import { AlertCircle, Eye, EyeOff } from 'lucide-react'
import { markSignedInBefore } from '@shared/auth/returning'
import { startSession } from '@shared/auth/session'
import { Button, Checkbox, FormField, Input } from '@shared/components'
import { cn } from '@shared/utils/cn'
import { AuthError, authenticate, DEMO_CREDENTIALS } from './authService'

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
 * The sign-in form, shared by the first-visit welcome screen and the quiet returning-user screen.
 * On success it starts the session; the page then redirects.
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
      const user = await authenticate(email, password)
      markSignedInBefore()
      startSession(user, remember)
    } catch (err) {
      setFormError(err instanceof AuthError ? err.message : 'Something went wrong. Try again.')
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

        <Checkbox
          label="Keep me signed in on this device"
          checked={remember}
          onChange={(e) => setRemember(e.target.checked)}
        />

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

      <div className="mt-6 rounded-control bg-pale p-3 text-caption text-foreground-body">
        <div className="font-semibold text-foreground-ink">Prototype sign-in</div>
        <div className="mt-[2px] break-all">
          {DEMO_CREDENTIALS.email} · {DEMO_CREDENTIALS.password}
        </div>
        <button
          type="button"
          onClick={() => {
            setEmail(DEMO_CREDENTIALS.email)
            setPassword(DEMO_CREDENTIALS.password)
            setErrors({})
            setFormError(null)
          }}
          className="mt-2 font-semibold text-brand hover:underline"
        >
          Fill in these details
        </button>
      </div>

      <p className="mt-6 text-caption text-foreground-muted">
        Need access? Ask your administrator to invite you.
      </p>
    </>
  )
}
