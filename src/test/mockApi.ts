import { vi } from 'vitest'

export const API = 'http://localhost:8000/api/v1'

export const API_USER = {
  id: 'u1',
  name: 'Praveena K',
  email: 'praveena@example.com',
  role: { name: 'Administrator', is_system: true },
  organization: { id: 'o1', name: 'Demo Constructions', slug: 'demo', logo_version: null },
  permissions: ['dashboard:view', 'finance:record'],
  modules: ['crm', 'hrms'],
  module_permissions: { crm: ['dashboard:view'], hrms: ['hrms:view'] },
  module_role_names: {},
}

export const apiSession = (accessToken = 'access-1', user: Partial<typeof API_USER> = {}) => ({
  access_token: accessToken,
  token_type: 'bearer',
  expires_in: 900,
  user: {
    ...API_USER,
    ...user,
    role: { ...API_USER.role, ...user.role },
    organization: { ...API_USER.organization, ...user.organization },
  },
})

export const apiError = (code: string, message: string) => ({
  error: { code, message, details: null, request_id: 'req-1' },
})

export type Reply = { status?: number; body?: unknown; headers?: Record<string, string> }
type Handler = Reply | ((init: RequestInit) => Reply | Promise<Reply>)

export type Call = { url: string; init: RequestInit }

/** Replace `fetch` with routes keyed by the end of the URL. Unexpected requests fail loudly. */
export function mockApi(routes: Record<string, Handler> = {}) {
  const calls: Call[] = []
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(input)
    calls.push({ url, init })
    const match = Object.entries(routes).find(([path]) => url.endsWith(path))
    if (!match) throw new Error(`Unexpected request: ${init.method ?? 'GET'} ${url}`)
    const handler = match[1]
    const reply = typeof handler === 'function' ? await handler(init) : handler
    const status = reply.status ?? 200
    return new Response(
      status === 204 ? null : JSON.stringify(reply.body === undefined ? {} : reply.body),
      {
        status,
        headers: { 'Content-Type': 'application/json', ...reply.headers },
      },
    )
  })
  vi.stubGlobal('fetch', fetchMock)
  return { calls, fetchMock }
}

/** A promise you resolve by hand, to hold a request open. */
export function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => {
    resolve = r
  })
  return { promise, resolve }
}

export const bodyOf = (call: Call): unknown => JSON.parse(String(call.init.body))
export const headerOf = (call: Call, name: string): string | undefined =>
  (call.init.headers as Record<string, string> | undefined)?.[name]
