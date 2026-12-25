import type { rc4_3 } from '@shared/api/planning'

/** The first eight characters of a reference, as the freshness bar shows it. */
export const shortRef = (id: string): string => id.slice(0, 8)

/** "as_of" to "As of", "source_fingerprint" to "Source fingerprint". */
export const humanKey = (k: string): string => {
  const t = k.replaceAll('_', ' ').replaceAll('.', ' · ')
  return t.charAt(0).toUpperCase() + t.slice(1)
}

/** Where a snapshot opens: cash flow forecasts on Rolling cash flow, collection forecasts on the Collection matrix. */
export const openLink = (v: Pick<rc4_3.Rc43Version, 'kind' | 'forecast_id'>): string =>
  v.kind === 'planning'
    ? `/crm/finance/fpna/forecast?forecast=${v.forecast_id}`
    : `/crm/finance/collections?forecast=${v.forecast_id}`

const AMOUNT = /^-?\d+\.\d{2}$/

/**
 * The change from the earlier to the later figure, with its percentage of the earlier one. Only when both are
 * amounts; the percentage only when the earlier one is not zero (it is not defined then).
 */
export function differenceText(
  left: string,
  right: string,
  toPaise: (s: string) => bigint,
  fromPaise: (p: bigint) => string,
): string {
  if (!AMOUNT.test(left) || !AMOUNT.test(right)) return '—'
  const l = toPaise(left)
  const d = toPaise(right) - l
  const sign = d < 0n ? '−' : d > 0n ? '+' : ''
  const abs = d < 0n ? -d : d
  const base = `${sign}${fromPaise(abs)}`
  if (l === 0n) return base
  const bp = (d * 1000n) / l
  const a = bp < 0n ? -bp : bp
  return `${base} (${bp < 0n ? '−' : bp > 0n ? '+' : ''}${a / 10n}.${a % 10n}%)`
}

/**
 * What a snapshot recorded about new financing (RC4 final.2). `include_financing` is whether financing was requested by its run;
 * `financing_effective` is whether the calculation applied it (a scenario can turn it off), recorded on new snapshots only. New
 * snapshots also keep `assumptions.financing` with the debt-service and fee bases. Nothing is inferred for an older snapshot.
 */
export type FinancingBasis =
  | 'with'
  | 'without'
  | 'requested_not_applied'
  | 'requested_unconfirmed'
  | 'not_requested_unconfirmed'
  | 'unknown'

type WithFinancing = Pick<rc4_3.Rc43Version, 'assumptions'> & {
  include_financing?: boolean | null
  financing_effective?: boolean | null
}

export function financingBasis(v: WithFinancing): FinancingBasis {
  const requested = v.include_financing ?? null
  const applied = v.financing_effective ?? null
  if (applied === true) return 'with'
  if (applied === false) return requested === true ? 'requested_not_applied' : 'without'
  if (requested === true) return 'requested_unconfirmed'
  if (requested === false) return 'not_requested_unconfirmed'
  return 'unknown'
}

export const FINANCING_WORDS: Record<FinancingBasis, string> = {
  with: 'Includes new financing',
  without: 'Excludes new financing',
  requested_not_applied: 'Financing requested but not applied',
  requested_unconfirmed: 'Financing requested; whether it was applied was not recorded',
  not_requested_unconfirmed: 'Financing not requested; what was applied was not recorded',
  unknown: 'Financing basis unavailable',
}

/** The calculation bases a new snapshot stored with its financing (assumptions.financing), in words; null when not stored. */
export function financingBases(v: Pick<rc4_3.Rc43Version, 'assumptions'>): string | null {
  const f = v.assumptions?.financing
  if (!f || typeof f !== 'object') return null
  const x = f as { debt_service_basis?: unknown; fees_basis?: unknown }
  const parts = [
    x.debt_service_basis === 'drawn_share_of_sanction'
      ? 'debt service on the drawn share of the sanction'
      : typeof x.debt_service_basis === 'string'
        ? `debt service: ${x.debt_service_basis.replaceAll('_', ' ')}`
        : null,
    x.fees_basis === 'as_scheduled'
      ? 'fees as scheduled'
      : typeof x.fees_basis === 'string'
        ? `fees: ${x.fees_basis.replaceAll('_', ' ')}`
        : null,
  ].filter(Boolean)
  return parts.length ? parts.join('; ') : null
}
