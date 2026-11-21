import { ApiError, apiFetch, type RequestOptions } from '../api/client'
import { getAccessToken, refreshSession } from './session'

type Options = Omit<RequestOptions, 'token'>

/**
 * `apiFetch` with the current access token. If the server says the token is no longer good, it
 * refreshes the session once and retries, so a token that expired while the page sat open is
 * invisible to the user. Use this for every authenticated request.
 */
export async function authedFetch<T>(path: string, options: Options = {}): Promise<T> {
  try {
    return await apiFetch<T>(path, { ...options, token: getAccessToken() })
  } catch (error) {
    const expired =
      error instanceof ApiError && error.status === 401 && error.code === 'invalid_token'
    if (expired && (await refreshSession())) {
      return apiFetch<T>(path, { ...options, token: getAccessToken() })
    }
    throw error
  }
}
