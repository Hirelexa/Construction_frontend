import type { PropsWithChildren } from 'react'
import { Navigate } from 'react-router-dom'
import AppLoading from '../layout/AppLoading'
import { useAuthStatus } from './session'

/**
 * Route guard: waits while the session is being restored, then sends signed-out visitors to
 * /sign-in. This only controls what the UI shows. Real authorisation is enforced by the backend on
 * every request.
 */
export default function RequireAuth({ children }: PropsWithChildren) {
  const status = useAuthStatus()
  if (status === 'loading') return <AppLoading />
  if (status === 'signed-out') return <Navigate to="/sign-in" replace />
  return <>{children}</>
}
