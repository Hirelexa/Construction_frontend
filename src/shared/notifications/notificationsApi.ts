/**
 * The notifications API: what the bell shows, one person's own notifications. Paths are relative to
 * the API base. When a project is selected its id is sent on every call, so the server answers with
 * that project's notifications and the organization-wide ones.
 */
import { authedFetch } from '../auth/authedFetch'

export type NotificationItem = {
  id: string
  kind: string
  title: string
  body: string | null
  /** An in-app path such as `/sales/leads`, or null when the notification leads nowhere. */
  link: string | null
  project_id: string | null
  created_at: string
  read_at: string | null
}

export type NotificationPage = {
  items: NotificationItem[]
  /** Opaque; pass it back as `cursor` for the next page. Null on the last page. */
  next_cursor: string | null
  /** All unread notifications under the same project filter, not just the ones on this page. */
  unread_count: number
}

export const PAGE_SIZE = 20

/** `?a=1&b=2`, leaving out empty values; an empty string when nothing is left. */
function queryString(params: Record<string, string | undefined>): string {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) if (value) query.set(key, value)
  const text = query.toString()
  return text ? `?${text}` : ''
}

const project = (projectId: string) => ({ project_id: projectId || undefined })

export async function listNotifications(
  projectId: string,
  options: { cursor?: string | null; limit?: number; unreadOnly?: boolean } = {},
): Promise<NotificationPage> {
  const { cursor, limit = PAGE_SIZE, unreadOnly = false } = options
  const page = await authedFetch<Partial<NotificationPage> | null>(
    `/notifications${queryString({
      limit: String(limit),
      cursor: cursor ?? undefined,
      unread_only: String(unreadOnly),
      ...project(projectId),
    })}`,
  )
  return {
    items: Array.isArray(page?.items) ? page.items : [],
    next_cursor: page?.next_cursor ?? null,
    unread_count: typeof page?.unread_count === 'number' ? page.unread_count : 0,
  }
}

/** The light call the bell polls. */
export async function getUnreadCount(projectId: string): Promise<number> {
  const reply = await authedFetch<{ unread_count?: number } | null>(
    `/notifications/unread-count${queryString(project(projectId))}`,
  )
  return typeof reply?.unread_count === 'number' ? reply.unread_count : 0
}

export const markRead = (id: string): Promise<NotificationItem> =>
  authedFetch<NotificationItem>(`/notifications/${encodeURIComponent(id)}/read`, {
    method: 'POST',
    quiet: true,
  })

export const markAllRead = (projectId: string): Promise<{ updated: number }> =>
  authedFetch<{ updated: number }>(`/notifications/read-all${queryString(project(projectId))}`, {
    method: 'POST',
    quiet: true,
  })

/** Clears one notification for good (answered 204 with no body). */
export const clearOne = (id: string): Promise<void> =>
  authedFetch<void>(`/notifications/${encodeURIComponent(id)}`, { method: 'DELETE', quiet: true })

export const clearAll = (projectId: string): Promise<{ cleared: number }> =>
  authedFetch<{ cleared: number }>(`/notifications/clear-all${queryString(project(projectId))}`, {
    method: 'POST',
    quiet: true,
  })
