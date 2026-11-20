import { useState, type FormEvent } from 'react'
import { AlertCircle, Building2, Eye, EyeOff, Home, Megaphone, Wallet } from 'lucide-react'
import { Navigate, useLocation } from 'react-router-dom'
import { startSession, useSession } from '@shared/auth/session'
import { Button, Checkbox, FormField, Input } from '@shared/components'
import BrandMark, { PRODUCT_NAME } from '@shared/layout/BrandMark'
import { cn } from '@shared/utils/cn'
import { AuthError, authenticate, DEMO_CREDENTIALS } from './authService'

const FEATURES = [
  [Megaphone, 'Marketing and sales', 'Lead sources, spend and the sales pipeline'],
  [Building2, 'Inventory', 'Flats and parking, open for booking'],
  [Wallet, 'Finance', 'Invoices, payments and bank reconciliation'],
  [Home, 'Owners', 'Bookings and the owner directory'],
] as const

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type FieldErrors = { email?: string; password?: string }

function validate(email: string, password: string): FieldErrors {
  const errors: FieldErrors = {}
  if (!email.trim()) errors.email = 'Enter your email address.'
  else if (!EMAIL_PATTERN.test(email.trim())) errors.email = 'Enter a valid email address.'
  if (!password) errors.password = 'Enter your password.'
  return errors
}

/** Only follow in-app paths, never another site. */
function safeRedirect(from: unknown): string {
  const ok =
    typeof from === 'string' &&
    from.startsWith('/') &&
    !from.startsWith('//') &&
    !from.startsWith('/sign-in')
  return ok ? from : '/dashboard'
}

/** Public sign-in page, mounted at /sign-in outside the app shell. */
export default function SignInPage() {
  const session = useSession()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // Signed in (including right after a successful submit): go where the visitor was heading.
  if (session) {
    return (
      <Navigate to={safeRedirect((location.state as { from?: unknown } | null)?.from)} replace />
    )
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const found = validate(email, password)
    setErrors(found)
    setFormError(null)
    if (found.email || found.password) return
    setBusy(true)
    try {
      startSession(await authenticate(email, password), remember)
    } catch (err) {
      setFormError(err instanceof AuthError ? err.message : 'Something went wrong. Try again.')
      setPassword('')
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-screen bg-surface font-sans lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-navy p-12 text-white lg:flex lg:flex-col">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -right-24 h-[380px] w-[380px] rounded-full bg-white/5"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-56 -left-32 h-[440px] w-[440px] rounded-full bg-brand/25"
        />
        <BrandMark tone="light" className="relative" />
        <div className="relative my-auto max-w-[470px]">
          <h2 className="text-[34px] leading-[42px] font-semibold tracking-[-0.01em]">
            Every project, one clear picture.
          </h2>
          <p className="mt-3 text-input text-sidebar-text">
            {PRODUCT_NAME} follows leads, flats, collections and owners for each development, so
            your team never has to switch tools.
          </p>
          <ul className="mt-9 flex flex-col gap-5">
            {FEATURES.map(([Icon, title, hint]) => (
              <li key={title} className="flex items-center gap-3">
                <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-control bg-white/10">
                  <Icon size={18} aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-subheading">{title}</span>
                  <span className="block text-caption text-sidebar-text">{hint}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </aside>

      <main className="flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-[380px]">
          <BrandMark size="lg" />
          <h1 className="mt-10 text-title text-foreground-ink">Sign in</h1>
          <p className="mt-1 text-body text-foreground-muted">
            Welcome back. Sign in to continue to {PRODUCT_NAME}.
          </p>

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
        </div>
      </main>
    </div>
  )
}
