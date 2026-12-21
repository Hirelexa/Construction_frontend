/**
 * The one place the app talks to the backend.
 *
 * - Cookies are sent (`credentials: 'include'`): the refresh token lives in an HttpOnly cookie that
 *   JavaScript can never read.
 * - `X-Requested-With` is a fixed custom header the backend requires on the cookie endpoints
 *   (refresh and logout). A cross-site form or image request cannot send it, which is the CSRF guard.
 * - Errors arrive as `{ error: { code, message, details, request_id } }` and become an `ApiError`.
 * - A `FormData` body is sent as multipart and a `Blob`/`File` body as it is (file uploads); anything
 *   else is sent as JSON.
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
  /**
   * The `details` entries exactly as the server sent them, for errors that carry data rather than
   * messages (for example the possible duplicates of a new customer).
   */
  readonly rawDetails: Record<string, unknown>[]
  /** The server's request ID (`error.request_id`, else the `X-Request-ID` header), for support. */
  requestId: string | undefined

  constructor(
    status: number,
    code: string,
    message: string,
    retryAfter?: number,
    details: string[] = [],
    rawDetails: Record<string, unknown>[] = [],
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.retryAfter = retryAfter
    this.details = details
    this.rawDetails = rawDetails
  }
}

export type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  /**
   * A JSON value; a `FormData`, sent as multipart; or a `Blob`/`File`, sent as it is (set its
   * `Content-Type` in `headers`).
   */
  body?: unknown
  /** Bearer access token for authenticated endpoints. */
  token?: string | null
  /** Extra request headers, for example `Idempotency-Key`. */
  headers?: Record<string, string>
  /** `blob` for file downloads (CSV, XLSX, PDF, documents). Errors are still read as JSON. */
  responseAs?: 'json' | 'blob'
  /** Defaults to 15 seconds. File uploads need longer. */
  timeoutMs?: number
  /** Cancels the request when it aborts (for example a search the person has typed past). */
  signal?: AbortSignal
}

type ErrorEnvelope = {
  error?: {
    code?: string
    message?: string
    details?: Record<string, unknown>[] | null
    request_id?: string
  }
}

function retryAfterSeconds(response: Response): number | undefined {
  const raw = response.headers.get('Retry-After')
  const seconds = raw === null ? NaN : Number(raw)
  return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined
}

export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const {
    method = 'GET',
    body,
    token,
    responseAs = 'json',
    timeoutMs = REQUEST_TIMEOUT_MS,
  } = options
  const multipart = typeof FormData !== 'undefined' && body instanceof FormData
  const raw = typeof Blob !== 'undefined' && body instanceof Blob
  const headers: Record<string, string> = {}
  // The browser sets the multipart Content-Type itself, with the boundary; a raw file's type comes
  // from the caller's headers.
  if (body !== undefined && !multipart && !raw) headers['Content-Type'] = 'application/json'
  Object.assign(headers, options.headers)
  headers['X-Requested-With'] = 'construction-web' // fixed: the CSRF guard, never overridden
  if (token) headers.Authorization = `Bearer ${token}`

  // A request that never answers must not hang the app (or block every later token refresh).
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  const { signal } = options
  if (signal?.aborted) controller.abort()
  else signal?.addEventListener('abort', () => controller.abort(), { once: true })
  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      credentials: 'include',
      body: body === undefined ? undefined : multipart || raw ? body : JSON.stringify(body),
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
    const details = Array.isArray(error?.details) ? error.details : []
    const failure = new ApiError(
      response.status,
      error?.code ?? 'http_error',
      error?.message ?? 'Something went wrong. Try again.',
      retryAfterSeconds(response),
      details.flatMap((d) => (typeof d.message === 'string' ? [d.message] : [])),
      details,
    )
    failure.requestId = error?.request_id ?? response.headers.get('X-Request-ID') ?? undefined
    throw failure
  }
  return data as T
}

/** The server's message when it sent one, otherwise a plain fallback. A request the server
 * could not validate says why, rather than only that it failed. */
export function errorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Something went wrong. Try again.'
  if (error.code === 'validation_error' && error.rawDetails.length > 0) {
    const reasons = error.rawDetails.flatMap((d) => {
      if (typeof d.message !== 'string') return []
      // A rule of ours reads as a sentence; a built-in check needs to say which field it means.
      if (d.message.startsWith('Value error, ')) return [d.message.slice('Value error, '.length)]
      const field = typeof d.field === 'string' ? d.field.split('.').pop() : ''
      return [field && field !== 'body' ? `${field.replace(/_/g, ' ')}: ${d.message}` : d.message]
    })
    if (reasons.length > 0) return [...new Set(reasons)].join(' ')
  }
  return error.message
}
