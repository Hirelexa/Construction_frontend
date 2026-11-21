import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { signOutEverywhere } from './session'

/**
 * Returns a function that signs out and goes to the sign-in page. The local session ends at once;
 * the server is told in the background so the refresh cookie is revoked and cleared.
 */
export function useSignOut(): () => void {
  const navigate = useNavigate()
  return useCallback(() => {
    navigate('/sign-in', { replace: true })
    void signOutEverywhere()
  }, [navigate])
}
