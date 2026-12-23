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
