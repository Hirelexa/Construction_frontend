import { useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { endSession } from './session'

/** Returns a function that ends the session and goes to the sign-in page. */
export function useSignOut(): () => void {
  const navigate = useNavigate()
  return useCallback(() => {
    navigate('/sign-in', { replace: true })
    endSession()
  }, [navigate])
}
