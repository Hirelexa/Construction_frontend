import { API_URL } from '@shared/api/client'

/** Where a tracked link goes: the server counts the click and redirects to the real page. */
export const linkTarget = (token: string): string =>
  `${API_URL}/api/v1/links/${encodeURIComponent(token)}`
