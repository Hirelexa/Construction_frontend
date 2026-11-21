/**
 * Labels, tones and input checks for the Partners screens. The checks mirror the backend's request
 * schemas so a person sees the problem next to the field; the server still checks everything.
 */
import type { BadgeTone } from '@shared/components'
import type { Basis, BulkActionName, PartnerStatus, StatusAction, Trigger } from './api'

export const STATUSES: readonly PartnerStatus[] = ['pending', 'active', 'suspended', 'terminated']

export const STATUS_LABEL: Record<PartnerStatus, string> = {
  pending: 'Pending',
  active: 'Active',
  suspended: 'Suspended',
  terminated: 'Terminated',
}

export const STATUS_TONE: Record<PartnerStatus, BadgeTone> = {
  pending: 'info',
  active: 'success',
  suspended: 'warning',
  terminated: 'danger',
}

/** The status actions each status allows, in the order they are offered. */
export const NEXT_ACTIONS: Record<PartnerStatus, StatusAction[]> = {
  pending: ['approve', 'terminate'],
  active: ['suspend', 'terminate'],
  suspended: ['reactivate', 'terminate'],
  terminated: [],
}

export const ACTION_LABEL: Record<StatusAction, string> = {
  approve: 'Approve',
  suspend: 'Suspend',
  reactivate: 'Reactivate',
  terminate: 'Terminate',
}

export const BULK_LABEL: Record<BulkActionName, string> = {
  add_label: 'Add label',
  remove_label: 'Remove label',
  assign_source_manager: 'Assign source manager',
  suspend: 'Suspend',
  reactivate: 'Reactivate',
}

export const NEEDS_REASON: ReadonlySet<StatusAction> = new Set(['suspend', 'terminate'])

export const BASIS_LABEL: Record<Basis, string> = {
  agreement_value: 'Agreement value',
  base_price: 'Base price',
}

export const TRIGGER_LABEL: Record<Trigger, string> = {
  booking: 'On booking',
  agreement: 'On agreement',
  registration: 'On registration',
  collection_percent: 'On collection',
}

/** Triggers a rule can use today. `collection_percent` waits for payment data from Finance. */
export const USABLE_TRIGGERS: readonly Trigger[] = ['booking', 'agreement', 'registration']

/** "2.50" -> "2.5%", "100.00" -> "100%". */
export const pctText = (value: string): string => `${Number(value).toString()}%`

/** A percentage as whole hundredths, so sums are exact ("33.33" -> 3333). */
export const hundredths = (value: string): number => Math.round(Number(value) * 100)

// --- input checks -----------------------------------------------------------------------------

export const PATTERNS = {
  email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  phone: /^\+[1-9][0-9]{6,14}$/,
  pincode: /^[1-9][0-9]{5}$/,
  pan: /^[A-Za-z]{5}[0-9]{4}[A-Za-z]$/,
  gst: /^[0-9]{2}[A-Za-z]{5}[0-9]{4}[A-Za-z][1-9A-Za-z][Zz][0-9A-Za-z]$/,
  ifsc: /^[A-Za-z]{4}0[A-Za-z0-9]{6}$/,
  account: /^[0-9]{6,18}$/,
  /** 0 to 100 with at most two decimals. */
  percent: /^(100(\.0{1,2})?|[0-9]{1,2}(\.[0-9]{1,2})?)$/,
}

/**
 * A mobile number as the API stores it (E.164). Spaces, dashes and brackets are dropped, and a
 * ten-digit Indian number gets +91. Anything else is returned as typed, for the check to report.
 */
export function toE164(raw: string): string {
  const s = raw.replace(/[\s\-().]/g, '')
  if (/^[6-9][0-9]{9}$/.test(s)) return `+91${s}`
  if (/^0[6-9][0-9]{9}$/.test(s)) return `+91${s.slice(1)}`
  if (/^91[6-9][0-9]{9}$/.test(s)) return `+${s}`
  return s
}

/** +919876543210 -> +91 98765 43210, for reading. Other numbers are shown as stored. */
export function phoneText(e164: string | null): string {
  if (!e164) return ''
  const m = /^\+91([0-9]{5})([0-9]{5})$/.exec(e164)
  return m ? `+91 ${m[1]} ${m[2]}` : e164
}

export const percentError = (value: string, { positive = false } = {}): string | undefined => {
  const v = value.trim()
  if (!v) return 'Enter a percentage'
  if (!PATTERNS.percent.test(v)) return 'A number from 0 to 100, at most two decimals'
  if (positive && Number(v) === 0) return 'Must be more than 0'
  return undefined
}
