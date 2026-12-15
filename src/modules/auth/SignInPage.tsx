import { Navigate } from 'react-router-dom'
import { resolveLandingPath } from '@shared/auth/access'
import { useAuthStatus, useSession } from '@shared/auth/session'
import AppLoading from '@shared/layout/AppLoading'
import BrandMark, { PRODUCT_NAME } from '@shared/layout/BrandMark'
import SignInForm from './SignInForm'
import WelcomePanel from './WelcomePanel'

/**
 * Public sign-in page, mounted at /sign-in outside the app shell. Every visit shows the animated
 * welcome panel (3D scene, motion) beside the form.
 */
export default function SignInPage() {
  const status = useAuthStatus()
  const user = useSession()

  // Still finding out whether a refresh cookie is good: do not flash the form at a signed-in user.
  if (status === 'loading') return <AppLoading />

  // Every new session starts at the landing page for the account that just signed in.
  if (status === 'signed-in') {
    return <Navigate to={resolveLandingPath(user)} replace />
  }

  return (
    <div className="grid min-h-screen bg-surface font-sans lg:h-dvh lg:grid-cols-[1.15fr_1fr] lg:overflow-hidden">
      <WelcomePanel />
      <main className="flex items-center justify-center px-6 py-10 lg:overflow-y-auto">
        <div
          className="w-full max-w-[380px] motion-safe:animate-rise"
          style={{ animationDelay: '200ms' }}
        >
          <BrandMark size="lg" />
          <h1 className="mt-10 text-title text-foreground-ink">Sign in</h1>
          <p className="mt-1 text-body text-foreground-muted">
            Welcome back. Sign in to continue to {PRODUCT_NAME}.
          </p>
          <SignInForm />
        </div>
      </main>
    </div>
  )
}
