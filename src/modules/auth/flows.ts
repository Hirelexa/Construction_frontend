import { ApiError, apiFetch } from '@shared/api/client'
import { startSession, toSessionUser, type ApiSession } from '@shared/auth/session'
import { useEffect, useState } from 'react'

/**
 * One-time links carry their token in the URL fragment (`#token=...`), which browsers never send to
 * a server, so it cannot end up in server logs or Referer headers. Read it once and remove it from
 * the address bar so it does not linger in history or a screenshot.
 */
export function useFragmentToken(): string | null {
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token'))
  useEffect(() => {
    if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
    }
  }, [])
  return token
}

export type InviteInfo = { organization: string; email: string; role: string; name: string | null }

export const inviteInfo = (token: string) =>
  apiFetch<InviteInfo>('/auth/invite-info', { method: 'POST', body: { token } })

/** Create the account from an invitation and sign in. */
export async function acceptInvite(token: string, name: string, password: string): Promise<void> {
  const session = await apiFetch<ApiSession>('/auth/accept-invite', {
    method: 'POST',
    body: { token, name: name.trim() || undefined, password },
  })
  startSession(toSessionUser(session.user), session.access_token, session.expires_in)
}

export type AccessRequest = {
  company: string
  name: string
  email: string
  phone: string
  message: string
}

/** Ask the platform team for access. The answer is the same whatever the address already is. */
export const requestAccess = (r: AccessRequest) =>
  apiFetch<{ detail: string }>('/access-requests', {
    method: 'POST',
    body: {
      company_name: r.company.trim(),
      contact_name: r.name.trim(),
      email: r.email.trim(),
      phone: r.phone.trim() || undefined,
      message: r.message.trim() || undefined,
    },
  })

export const forgotPassword = (email: string) =>
  apiFetch<{ detail: string }>('/auth/forgot-password', {
    method: 'POST',
    body: { email: email.trim() },
  })

export const resetPassword = (token: string, password: string) =>
  apiFetch<void>('/auth/reset-password', { method: 'POST', body: { token, password } })

/** What to show for a failed request on these pages. Never the server's internals. */
export function flowErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 422 && error.details.length > 0) return error.details.join(' ')
    if (error.status === 429) {
      return error.retryAfter
        ? `Too many attempts. Try again in ${error.retryAfter > 90 ? `about ${Math.ceil(error.retryAfter / 60)} minutes` : `${error.retryAfter} seconds`}.`
        : 'Too many attempts. Wait a little and try again.'
    }
    if (error.status === 400 || error.status === 0) return error.message
  }
  return 'Something went wrong. Try again.'
}
