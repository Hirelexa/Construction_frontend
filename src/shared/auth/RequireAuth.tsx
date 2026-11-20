import type { PropsWithChildren } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useSession } from './session'

/**
 * Route guard: sends signed-out visitors to /sign-in and remembers where they were going.
 * This only controls what the UI shows. Real authorisation is enforced by the backend.
 */
export default function RequireAuth({ children }: PropsWithChildren) {
  const session = useSession()
  const location = useLocation()
  if (!session) {
    return <Navigate to="/sign-in" replace state={{ from: location.pathname + location.search }} />
  }
  return <>{children}</>
}
