import { authedFetch } from '@shared/auth/authedFetch'
import { ApiError } from '../client'
import { ADDED_OPERATIONS } from './additions'
import { isOperationVerified } from './capabilities'
import { RC2_OPERATIONS, type Rc2Operation } from './rc2.generated'
import { RC3_OPERATIONS } from './rc3.generated'
import { RC3_1_OPERATIONS } from './rc3_1.generated'
import { RC4_OPERATIONS } from './rc4.generated'
import { RC4_1_OPERATIONS } from './rc4_1.generated'
import { RC4_2_OPERATIONS } from './rc4_2.generated'
import { RC4_3_OPERATIONS } from './rc4_3.generated'
import { RC4_3_1_OPERATIONS } from './rc4_3_1.generated'
import { RC4_3_2_OPERATIONS } from './rc4_3_2.generated'
import { RC4_FINAL_OPERATIONS } from './rc4_final.generated'
import { RC4_FINAL_1_OPERATIONS } from './rc4_final_1.generated'
import { RC4_FINAL_2_OPERATIONS } from './rc4_final_2.generated'
import { RC5_OPERATIONS } from './rc5.generated'
import type { PlanningOperationId } from './operations'

/** Raised when a screen calls an RC2 operation the backend has not been verified to implement. */
export class PendingCapabilityError extends Error {
  readonly operationId: string
  constructor(operationId: string) {
    super(`${operationId} is pending backend verification.`)
    this.name = 'PendingCapabilityError'
    this.operationId = operationId
  }
}

export const newIdempotencyKey = (): string => crypto.randomUUID()

const BY_ID = new Map<string, Rc2Operation>(
  [
    ...RC2_OPERATIONS,
    ...RC3_OPERATIONS,
    ...RC3_1_OPERATIONS,
    ...RC4_OPERATIONS,
    ...RC4_1_OPERATIONS,
    ...RC4_2_OPERATIONS,
    ...RC4_3_OPERATIONS,
    ...RC4_3_1_OPERATIONS,
    ...RC4_3_2_OPERATIONS,
    ...ADDED_OPERATIONS,
    // RC4 final last: each of its operations replaces the same operationId of the earlier files.
    ...RC4_FINAL_OPERATIONS,
    // RC4 final.1 replaces the two unused-budget previews (pool_release label).
    ...RC4_FINAL_1_OPERATIONS,
    // RC4 final.2 replaces 17 operations (exports, automation, budget policies, release rules, transfers, forecast versions).
    ...RC4_FINAL_2_OPERATIONS,
    // RC5 (procurement and AP): every id is rc5*, so none of them replaces an earlier one.
    ...RC5_OPERATIONS,
  ].map((o) => [o.operationId, o]),
)
export const operationOf = (id: PlanningOperationId): Rc2Operation => {
  const op = BY_ID.get(id)
  if (!op) throw new Error(`Unknown RC2 operation ${id}`)
  return op
}

export type CallArgs = {
  projectId: string
  /** Path parameters other than project_id, e.g. { plan_id }. */
  path?: Record<string, string>
  /** An array value is sent as repeated parameters (`ids=a&ids=b`). */
  query?: Record<string, string | number | boolean | readonly string[] | null | undefined>
  /** JSON body, or FormData for multipart. Money stays a string. */
  body?: unknown
  /** Reuse the same key for an identical retry; never mint a new one for a financial retry. */
  idempotencyKey?: string
  signal?: AbortSignal
  responseAs?: 'json' | 'blob'
}

/** Builds `/projects/{id}/…` — authedFetch adds `/api/v1` itself, so it must not appear here. */
export function buildPath(op: Rc2Operation, args: CallArgs): string {
  let path = `/projects/${encodeURIComponent(args.projectId)}${op.path}`
  for (const name of op.pathParams) {
    const v = args.path?.[name]
    if (!v) throw new Error(`${op.operationId}: missing path parameter ${name}`)
    path = path.replace(`{${name}}`, encodeURIComponent(v))
  }
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(args.query ?? {})) {
    if (v === undefined || v === null || v === '') continue
    if (!op.query.includes(k)) throw new Error(`${op.operationId}: unknown query parameter ${k}`)
    if (Array.isArray(v)) for (const x of v) q.append(k, String(x))
    else q.set(k, String(v))
  }
  for (const k of op.requiredQuery)
    if (!q.has(k)) throw new Error(`${op.operationId}: missing required query parameter ${k}`)
  const qs = q.toString()
  return qs ? `${path}?${qs}` : path
}

/**
 * One RC2 call through the shared authed client (token refresh, 403 access reload, request IDs on
 * `ApiError.requestId`). Throws PendingCapabilityError before any network I/O for unverified ops.
 */
export function call<T>(id: PlanningOperationId, args: CallArgs): Promise<T> {
  if (!isOperationVerified(id)) return Promise.reject(new PendingCapabilityError(id))
  const op = operationOf(id)
  const headers: Record<string, string> = {}
  if (op.idempotent) {
    if (!args.idempotencyKey) {
      return Promise.reject(new Error(`${id} needs an Idempotency-Key (one per command intent).`))
    }
    headers['Idempotency-Key'] = args.idempotencyKey
  }
  return authedFetch<T>(buildPath(op, args), {
    method: op.method as 'GET' | 'POST' | 'PATCH' | 'PUT',
    body: args.body,
    headers,
    signal: args.signal,
    responseAs: args.responseAs,
    // Uploads and recalculations may be slow; reads keep the default.
    timeoutMs: args.body instanceof FormData ? 60_000 : undefined,
  })
}

/** Stale-version conflicts (409 stale_version) the UI offers to reload from. */
export const isStaleVersion = (e: unknown): boolean =>
  e instanceof ApiError && e.status === 409 && /stale|version/i.test(e.code)

export const isPending = (e: unknown): boolean => e instanceof PendingCapabilityError

/** Keeps one key per command intent, surviving timeouts/retries of the identical body. */
export class IntentKeys {
  private entries = new Map<string, { body: string; key: string }>()
  keyFor(intent: string, body: unknown): string {
    const text = JSON.stringify(body ?? null)
    const cur = this.entries.get(intent)
    if (cur && cur.body === text) return cur.key
    const key = newIdempotencyKey()
    this.entries.set(intent, { body: text, key })
    return key
  }
  /** Call after a definitive success so the next, different command gets a fresh key. */
  settle(intent: string): void {
    this.entries.delete(intent)
  }
  clear(): void {
    this.entries.clear()
  }
}

/** Cursor pagination adapter: pulls pages until exhausted or `max` items. */
export async function collectPages<T>(
  fetchPage: (cursor: string | null) => Promise<{ items: T[]; next_cursor: string | null }>,
  max = 1000,
): Promise<T[]> {
  const out: T[] = []
  let cursor: string | null = null
  do {
    const page = await fetchPage(cursor)
    out.push(...page.items)
    cursor = page.next_cursor
  } while (cursor && out.length < max)
  return out
}

export { everyPage } from '../pagination'
