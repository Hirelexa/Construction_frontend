import { ADDED_OPERATIONS } from './additions'
import { RC2_OPERATIONS } from './rc2.generated'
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

/**
 * RC2 operations the backend serves. Verified against the runtime export published in the backend's
 * docs/sales-planning/openapi.json (sha256 6c3d4666…fd86; the 68 RC2 operations plus supplement 1's 11): all 68 match RC2 on method, path,
 * parameters, bodies and success schemas (see scripts/diff-rc2-runtime.mjs and the tracker). Live
 * behaviour is not claimed: a server that lacks an operation answers 404, which screens show as
 * "not available", and VITE_SPCF_DISABLED_OPS=a,b switches individual operations off again. ADDED_OPERATIONS came after that export and are not part
 * of its check.
 */
export const VERIFIED_OPERATIONS: ReadonlySet<PlanningOperationId> = new Set<PlanningOperationId>(
  [...RC2_OPERATIONS, ...RC3_OPERATIONS, ...RC3_1_OPERATIONS, ...ADDED_OPERATIONS].map(
    (o) => o.operationId,
  ),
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
/**
 * RC4 (FP&A) and RC4.1 (setup) operations are a design target until the backend publishes its runtime export, so none
 * is enabled by default and each screen says it is waiting for the server. For local integration,
 * VITE_RC4_OPERATIONS=all (or a comma-separated list of operationIds) enables them against a backend
 * that implements the RC4 contract.
 */
const rc4Enabled = (id: string): boolean => {
  const raw = (import.meta.env.VITE_RC4_OPERATIONS as string | undefined)?.trim()
  if (!raw) return false
  return (
    raw === 'all' ||
    raw
      .split(',')
      .map((s) => s.trim())
      .includes(id)
  )
}
const RC4_IDS: ReadonlySet<string> = new Set(
  [
    ...RC4_OPERATIONS,
    ...RC4_1_OPERATIONS,
    ...RC4_2_OPERATIONS,
    ...RC4_3_OPERATIONS,
    ...RC4_3_1_OPERATIONS,
    ...RC4_3_2_OPERATIONS,
    // RC4 final: its FP&A operations; the payment-rule operations it documents keep their RC2 gating.
    ...RC4_FINAL_OPERATIONS.filter((o) => o.operationId.startsWith('rc4')),
    ...RC4_FINAL_1_OPERATIONS,
    ...RC4_FINAL_2_OPERATIONS,
  ].map((o) => o.operationId),
)
/**
 * RC5 (procurement and AP) is built from the shared 1.0.0-rc.5.1 contract while the backend implements it, so it is on by default:
 * a server without the routes answers 404, which the procurement screens show as "not available on this server", never as an
 * empty register. VITE_RC5_OPERATIONS=off switches them all off (each screen then says it is waiting), and
 * VITE_SPCF_DISABLED_OPS still switches off single operations.
 */
const RC5_IDS: ReadonlySet<string> = new Set(RC5_OPERATIONS.map((o) => o.operationId))
const rc5Enabled = (): boolean => {
  const raw = (import.meta.env.VITE_RC5_OPERATIONS as string | undefined)?.trim().toLowerCase()
  return raw !== 'off' && raw !== 'none'
}
let override: Set<string> | null = null
/** Tests only: pretend these operations are verified. */
export function setVerifiedOperationsForTests(ids: readonly string[] | null): void {
  override = ids ? new Set(ids) : null
}

export function isOperationVerified(id: PlanningOperationId): boolean {
  if (override) return override.has(id)
  if (RC5_IDS.has(id)) return rc5Enabled() && !disabledFromEnv().has(id)
  if (RC4_IDS.has(id)) return rc4Enabled(id) && !disabledFromEnv().has(id)
  return VERIFIED_OPERATIONS.has(id) && !disabledFromEnv().has(id)
}
export const allVerified = (ids: readonly PlanningOperationId[]): boolean =>
  ids.every(isOperationVerified)
