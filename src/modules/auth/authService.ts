import { ApiError, apiFetch } from '@shared/api/client'
import { startSession, toSessionUser, type ApiSession } from '@shared/auth/session'

/** Sign in against the backend and start the session. Throws `ApiError` on any failure. */
export async function signIn(email: string, password: string, remember: boolean): Promise<void> {
  const session = await apiFetch<ApiSession>('/auth/login', {
    method: 'POST',
    body: { email: email.trim(), password, remember_me: remember },
  })
  startSession(toSessionUser(session.user), session.access_token, session.expires_in)
}

/** A message the person can act on. The server's reason for a failed sign-in is never shown. */
export function signInErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 429) {
      const seconds = error.retryAfter
      if (seconds === undefined) return 'Too many attempts. Wait a little and try again.'
      return seconds > 90
        ? `Too many attempts. Try again in about ${Math.ceil(seconds / 60)} minutes.`
        : `Too many attempts. Try again in ${seconds} seconds.`
    }
    if (error.status === 401) return error.message // "Incorrect email or password."
    if (error.status === 0) return error.message // cannot reach the server
  }
  return 'Something went wrong. Try again.'
}
