import { RC2_OPERATIONS } from './rc2.generated'
import { RC3_OPERATIONS } from './rc3.generated'
import { RC3_1_OPERATIONS } from './rc3_1.generated'
import type { PlanningOperationId } from './operations'

/**
 * RC2 operations the backend serves. Verified against the runtime export published in the backend's
 * docs/sales-planning/openapi.json (sha256 6c3d4666…fd86; the 68 RC2 operations plus supplement 1's 11): all 68 match RC2 on method, path,
 * parameters, bodies and success schemas (see scripts/diff-rc2-runtime.mjs and the tracker). Live
 * behaviour is not claimed: a server that lacks an operation answers 404, which screens show as
 * "not available", and VITE_SPCF_DISABLED_OPS=a,b switches individual operations off again.
 */
export const VERIFIED_OPERATIONS: ReadonlySet<PlanningOperationId> = new Set<PlanningOperationId>(
  [...RC2_OPERATIONS, ...RC3_OPERATIONS, ...RC3_1_OPERATIONS].map((o) => o.operationId),
)

const disabledFromEnv = (): Set<string> => {
  const raw = import.meta.env.VITE_SPCF_DISABLED_OPS as string | undefined
  return new Set(
    raw
      ? raw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [],
  )
}
let override: Set<string> | null = null
/** Tests only: pretend these operations are verified. */
export function setVerifiedOperationsForTests(ids: readonly string[] | null): void {
  override = ids ? new Set(ids) : null
}

export function isOperationVerified(id: PlanningOperationId): boolean {
  if (override) return override.has(id)
  return VERIFIED_OPERATIONS.has(id) && !disabledFromEnv().has(id)
}
export const allVerified = (ids: readonly PlanningOperationId[]): boolean =>
  ids.every(isOperationVerified)
