import { ApiError, apiFetch, type RequestOptions } from '../api/client'
import { noteWrite } from '../api/useAsync'
import { reloadAccess } from './access'
import { getAccessToken, refreshSession } from './session'

type Request = Omit<RequestOptions, 'token'>
type Options = Request & {
  /**
   * For a POST that changes nothing a page shows (a preview, a calculation, a read receipt): it does
   * not end the freshness of what pages have cached, so typing into a form or reading a
   * notification does not make every page ask again.
   */
  quiet?: boolean
}

/**
 * `apiFetch` with the current access token. If the server says the token is no longer good, it
 * refreshes the session once and retries, so a token that expired while the page sat open is
 * invisible to the user. Use this for every authenticated request.
 */
export async function authedFetch<T>(path: string, options: Options = {}): Promise<T> {
  const { quiet = false, ...request } = options
  const write = !quiet && (request.method ?? 'GET').toUpperCase() !== 'GET'
  try {
    return await send<T>(path, request)
  } finally {
    // A write that failed may still have changed something, so it counts too.
    if (write) noteWrite(path)
  }
}

async function send<T>(path: string, options: Request): Promise<T> {
  try {
    return await apiFetch<T>(path, { ...options, token: getAccessToken() })
  } catch (error) {
    const expired =
      error instanceof ApiError && error.status === 401 && error.code === 'invalid_token'
    if (expired && (await refreshSession())) {
      return apiFetch<T>(path, { ...options, token: getAccessToken() })
    }
    // A 403 can mean the person's access to a module or project was just taken away. Check what
    // they can still open, so the screens follow; the caller still gets the error to show.
    if (error instanceof ApiError && error.status === 403 && path !== '/auth/me') {
      void reloadAccess()
    }
    throw error
  }
}
