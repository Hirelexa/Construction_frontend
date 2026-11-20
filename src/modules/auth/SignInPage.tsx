import { useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { hasSignedInBefore } from '@shared/auth/returning'
import { useSession } from '@shared/auth/session'
import { Card } from '@shared/components'
import BrandMark, { PRODUCT_NAME } from '@shared/layout/BrandMark'
import SignInForm from './SignInForm'
import WelcomePanel from './WelcomePanel'

/** Only follow in-app paths, never another site. */
function safeRedirect(from: unknown): string {
  const ok =
    typeof from === 'string' &&
    from.startsWith('/') &&
    !from.startsWith('//') &&
    !from.startsWith('/sign-in')
  return ok ? from : '/dashboard'
}

/**
 * Public sign-in page, mounted at /sign-in outside the app shell.
 *
 * A first visit on a device gets the rich welcome screen (3D scene, motion). Once someone has signed in
 * there, every later visit is a quiet, fast sign-in card. `?welcome=1` / `?welcome=0` force either
 * layout, for design review and testing.
 */
export default function SignInPage() {
  const session = useSession()
  const location = useLocation()
  // Decided once per visit so the layout never flips while a sign-in is in flight.
  const [welcome] = useState(() => {
    const forced = new URLSearchParams(location.search).get('welcome')
    if (forced === '1') return true
    if (forced === '0') return false
    return !hasSignedInBefore()
  })

  // Signed in (including right after a successful submit): go where the visitor was heading.
  if (session) {
    return (
      <Navigate to={safeRedirect((location.state as { from?: unknown } | null)?.from)} replace />
    )
  }

  if (!welcome) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10 font-sans">
        <Card padded={false} className="w-full max-w-[400px] p-7 sm:p-8">
          <BrandMark size="lg" />
          <h1 className="mt-8 text-title text-foreground-ink">Sign in</h1>
          <p className="mt-1 text-body text-foreground-muted">Welcome back.</p>
          <SignInForm />
        </Card>
      </div>
    )
  }

  return (
    <div className="grid min-h-screen bg-surface font-sans lg:grid-cols-[1.15fr_1fr]">
      <WelcomePanel />
      <main className="flex items-center justify-center px-6 py-10">
        <div
          className="w-full max-w-[380px] motion-safe:animate-rise"
          style={{ animationDelay: '200ms' }}
        >
          <BrandMark size="lg" />
          <h1 className="mt-10 text-title text-foreground-ink">Sign in</h1>
          <p className="mt-1 text-body text-foreground-muted">
            Welcome to {PRODUCT_NAME}. Sign in to get started.
          </p>
          <SignInForm />
        </div>
      </main>
    </div>
  )
}
