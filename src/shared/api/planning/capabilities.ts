import { RC2_OPERATIONS, type Rc2OperationId } from './rc2.generated'

/**
 * RC2 operations the backend serves. Verified against the runtime export published in the backend's
 * docs/sales-planning/openapi.json (sha256 10c09906…cc04a): all 68 match RC2 on method, path,
 * parameters, bodies and success schemas (see scripts/diff-rc2-runtime.mjs and the tracker). Live
 * behaviour is not claimed: a server that lacks an operation answers 404, which screens show as
 * "not available", and VITE_SPCF_DISABLED_OPS=a,b switches individual operations off again.
 */
export const VERIFIED_OPERATIONS: ReadonlySet<Rc2OperationId> = new Set<Rc2OperationId>(
  RC2_OPERATIONS.map((o) => o.operationId),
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

export function isOperationVerified(id: Rc2OperationId): boolean {
  if (override) return override.has(id)
  return VERIFIED_OPERATIONS.has(id) && !disabledFromEnv().has(id)
}
export const allVerified = (ids: readonly Rc2OperationId[]): boolean =>
  ids.every(isOperationVerified)
