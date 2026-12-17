import { ApiError } from '@shared/api/client'
import { authedFetch } from '@shared/auth/authedFetch'
import { flowErrorMessage } from '../auth/flows'

/** One place the signed-in person is signed in (the backend calls it a session). */
export type DeviceSession = {
  id: string
  startedAt: string
  lastUsedAt: string
  device: string
  ip: string | null
  current: boolean
}

type ApiDeviceSession = {
  id: string
  started_at: string
  last_used_at: string
  user_agent: string | null
  ip: string | null
  current: boolean
}

/** "Chrome on Windows" from a User-Agent string; the raw string is too long and too noisy to show. */
export function describeDevice(userAgent: string | null): string {
  if (!userAgent) return 'Unknown device'
  const browser = /Edg\//.test(userAgent)
    ? 'Edge'
    : /OPR\/|Opera/.test(userAgent)
      ? 'Opera'
      : /Firefox\//.test(userAgent)
        ? 'Firefox'
        : /Chrome\//.test(userAgent)
          ? 'Chrome'
          : /Safari\//.test(userAgent)
            ? 'Safari'
            : 'Browser'
  const system = /Windows/.test(userAgent)
    ? 'Windows'
    : /Android/.test(userAgent)
      ? 'Android'
      : /iPhone|iPad|iOS/.test(userAgent)
        ? 'iOS'
        : /Mac OS X|Macintosh/.test(userAgent)
          ? 'macOS'
          : /Linux/.test(userAgent)
            ? 'Linux'
            : null
  return system ? `${browser} on ${system}` : browser
}

export type DeviceSessionPage = {
  items: DeviceSession[]
  total: number
  limit: number
  offset: number
}

const mapSession = (r: ApiDeviceSession): DeviceSession => ({
  id: r.id,
  startedAt: r.started_at,
  lastUsedAt: r.last_used_at,
  device: describeDevice(r.user_agent),
  ip: r.ip,
  current: r.current,
})

export async function loadSessions(
  params: { limit?: number; offset?: number } = {},
): Promise<DeviceSessionPage> {
  const limit = params.limit ?? 5
  const offset = params.offset ?? 0
  const query = new URLSearchParams()
  if (limit !== 5 || offset !== 0) {
    query.set('limit', String(limit))
    query.set('offset', String(offset))
  }
  const qs = query.toString()
  const raw = await authedFetch<
    { items: ApiDeviceSession[]; total: number; limit: number; offset: number } | ApiDeviceSession[]
  >(qs ? `/auth/sessions?${qs}` : '/auth/sessions')
  if (Array.isArray(raw)) {
    return { items: raw.map(mapSession), total: raw.length, limit, offset }
  }
  return {
    items: raw.items.map(mapSession),
    total: raw.total,
    limit: raw.limit,
    offset: raw.offset,
  }
}

export const revokeSession = (id: string) =>
  authedFetch<void>(`/auth/sessions/${id}`, { method: 'DELETE' })

/** Changes the password and signs every other device out; this one stays signed in. */
export const changePassword = (currentPassword: string, newPassword: string) =>
  authedFetch<void>('/auth/change-password', {
    method: 'POST',
    body: { current_password: currentPassword, new_password: newPassword },
  })

/** The server's own wording for a refused change ("The current password is not correct."). */
export function passwordChangeError(error: unknown): string {
  if (error instanceof ApiError && error.status === 422) {
    return error.details.length > 0 ? error.details.join(' ') : error.message
  }
  return flowErrorMessage(error)
}
