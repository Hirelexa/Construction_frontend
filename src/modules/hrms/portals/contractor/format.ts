import type { BadgeTone } from '@shared/components'

/** Number and status helpers the contractor screens share. */

/** Rupees with paise, from the server's decimal strings. */
export const money = (value: string | number | null | undefined): string => {
  if (value === null || value === undefined) return '—'
  return Number(value).toLocaleString('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
  })
}

/** Whole paise, so sums of decimal strings never drift. */
export const toPaise = (value: string | number): number => Math.round(Number(value) * 100)
export const fromPaise = (paise: number): string => (paise / 100).toFixed(2)

export const label = (value: string): string => value.replaceAll('_', ' ')

const MUSTER_TONES: Record<string, BadgeTone> = {
  submitted: 'info',
  hr_verified: 'warning',
  locked: 'success',
  returned: 'danger',
}
export const musterTone = (status: string): BadgeTone => MUSTER_TONES[status] ?? 'neutral'

const INVOICE_TONES: Record<string, BadgeTone> = {
  submitted: 'info',
  manpower_verified: 'info',
  records_verified: 'warning',
  approved: 'success',
  paid: 'success',
  rejected: 'danger',
}
export const invoiceTone = (status: string): BadgeTone => INVOICE_TONES[status] ?? 'neutral'

const REPLACEMENT_TONES: Record<string, BadgeTone> = {
  requested: 'warning',
  approved: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
}
export const replacementTone = (status: string): BadgeTone => REPLACEMENT_TONES[status] ?? 'neutral'
