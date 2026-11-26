import { useEffect } from 'react'
import { useParams } from 'react-router-dom'
import { linkTarget } from './linkTarget'

/**
 * A tracked link in a campaign message (`/l/:token`). Public: no sign-in. It hands over to the
 * server, which counts the click and sends the person on to the real page.
 */
export default function LinkRedirectPage() {
  const { token = '' } = useParams()
  useEffect(() => {
    if (token) window.location.replace(linkTarget(token))
  }, [token])
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 font-sans">
      <p role="status" aria-label="Opening link" className="text-body text-foreground-muted">
        Opening the link…
      </p>
    </div>
  )
}
