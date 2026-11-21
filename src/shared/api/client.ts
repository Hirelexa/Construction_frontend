/**
 * The one place the app talks to the backend.
 *
 * - Cookies are sent (`credentials: 'include'`): the refresh token lives in an HttpOnly cookie that
 *   JavaScript can never read.
 * - `X-Requested-With` is a fixed custom header the backend requires on the cookie endpoints
 *   (refresh and logout). A cross-site form or image request cannot send it, which is the CSRF guard.
 * - Errors arrive as `{ error: { code, message, request_id } }` and become an `ApiError`.
 */

export const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:8000').replace(/\/$/, '')
const API_BASE = `${API_URL}/api/v1`
const REQUEST_TIMEOUT_MS = 15_000

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  /** Seconds to wait before retrying, when the server rate-limited the request. */
  readonly retryAfter: number | undefined
  /** Field-level messages from a 422, for example the password policy. */
  readonly details: string[]

  constructor(
    status: number,
    code: string,
    message: string,
    retryAfter?: number,
    details: string[] = [],
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.retryAfter = retryAfter
    this.details = details
  }
}

export type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  /** A JSON value, or a `Blob`/`File` sent as it is (set its `Content-Type` in `headers`). */
  body?: unknown
  /** Bearer access token for authenticated endpoints. */
  token?: string | null
  /** Extra request headers, for example `Idempotency-Key`. */
  headers?: Record<string, string>
  /** `blob` returns the response body as a `Blob`, for downloads. Errors are still JSON. */
  responseAs?: 'json' | 'blob'
}

type ErrorEnvelope = {
  error?: { code?: string; message?: string; details?: { message?: string }[] | null }
}

function retryAfterSeconds(response: Response): number | undefined {
  const raw = response.headers.get('Retry-After')
  const seconds = raw === null ? NaN : Number(raw)
  return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined
}

export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, token, responseAs = 'json' } = options
  const raw = body instanceof Blob
  const headers: Record<string, string> = { 'X-Requested-With': 'construction-web' }
  if (body !== undefined && !raw) headers['Content-Type'] = 'application/json'
  Object.assign(headers, options.headers)
  if (token) headers.Authorization = `Bearer ${token}`

  // A request that never answers must not hang the app (or block every later token refresh).
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      credentials: 'include',
      body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
      signal: controller.signal,
    })
  } catch {
    throw controller.signal.aborted
      ? new ApiError(0, 'timeout', 'The server took too long to answer. Try again.')
      : new ApiError(
          0,
          'network_error',
          'Cannot reach the server. Check your connection and try again.',
        )
  } finally {
    clearTimeout(timeout)
  }

  if (response.status === 204) return undefined as T
  if (response.ok && responseAs === 'blob') return (await response.blob()) as T
  const data: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const error = (data as ErrorEnvelope | null)?.error
    throw new ApiError(
      response.status,
      error?.code ?? 'http_error',
      error?.message ?? 'Something went wrong. Try again.',
      retryAfterSeconds(response),
      (error?.details ?? []).flatMap((d) => (d.message ? [d.message] : [])),
    )
  }
  return data as T
}

/** The server's message when it sent one, otherwise a plain fallback. */
export const errorMessage = (error: unknown): string =>
  error instanceof ApiError ? error.message : 'Something went wrong. Try again.'
