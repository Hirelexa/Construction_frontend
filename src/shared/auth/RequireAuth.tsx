import type { PropsWithChildren } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import AppLoading from '../layout/AppLoading'
import { useAuthStatus } from './session'

/**
 * Route guard: waits while the session is being restored, then sends signed-out visitors to
 * /sign-in and remembers where they were going. This only controls what the UI shows. Real
 * authorisation is enforced by the backend on every request.
 */
export default function RequireAuth({ children }: PropsWithChildren) {
  const status = useAuthStatus()
  const location = useLocation()
  if (status === 'loading') return <AppLoading />
  if (status === 'signed-out') {
    return <Navigate to="/sign-in" replace state={{ from: location.pathname + location.search }} />
  }
  return <>{children}</>
}
