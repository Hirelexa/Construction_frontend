/** Shared column max-lengths and live field-level validators matching backend schemas. */
export const FIELD_MAX = {
  name: 100,
  email: 254,
  phone: 15,
  city: 80,
  reference: 120,
  reason: 200,
  notes: 1000,
  campaign: 120,
} as const

export function maxLenError(value: string, max: number, label = 'Value'): string | undefined {
  if (value.length > max) return `${label} must be at most ${max} characters`
  return undefined
}

export function requiredTextError(
  value: string,
  tried: boolean,
  max = FIELD_MAX.name,
  label = 'This field',
): string | undefined {
  const lenErr = maxLenError(value, max, label)
  if (lenErr) return lenErr
  if (value.trim() === '') return tried ? 'Required' : undefined
  return undefined
}

export function optionalTextError(value: string, max: number, label = 'Value'): string | undefined {
  return maxLenError(value, max, label)
}

export function sanitizeCountryCodeInput(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 3)
  return digits ? `+${digits}` : '+'
}

export function countryCodeError(
  value: string,
  { required = true, tried = false }: { required?: boolean; tried?: boolean } = {},
): string | undefined {
  const raw = value.trim()
  if (!raw || raw === '+') return required && tried ? 'Required' : undefined
  if (!/^\+\d{1,3}$/.test(raw)) return 'Enter code like +91'
  return undefined
}

export function sanitizePhoneInput(value: string): string {
  return value.replace(/\D/g, '').slice(0, 10)
}

export function phoneError(
  value: string,
  { required = false, tried = false }: { required?: boolean; tried?: boolean } = {},
): string | undefined {
  const raw = value.trim()
  if (!raw) return required && tried ? 'Required' : undefined
  if (!/^\d{10}$/.test(raw)) {
    return 'Enter a valid 10-digit mobile number'
  }
  return undefined
}

export function emailError(
  value: string,
  { required = false, tried = false }: { required?: boolean; tried?: boolean } = {},
): string | undefined {
  const raw = value.trim()
  if (!raw) return required && tried ? 'Required' : undefined
  if (raw.length > FIELD_MAX.email) return `Email must be at most ${FIELD_MAX.email} characters`
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(raw)) return 'Enter a valid email address'
  return undefined
}

export function positiveAmountError(
  value: string,
  { required = false, tried = false }: { required?: boolean; tried?: boolean } = {},
): string | undefined {
  const raw = value.trim()
  if (!raw) return required && tried ? 'Required' : undefined
  if (!/^\d+(\.\d{1,2})?$/.test(raw) || Number(raw) <= 0) {
    return 'Enter a positive amount (up to 2 decimals)'
  }
  return undefined
}

export function nonNegativeNumberError(
  value: string,
  { required = false, tried = false }: { required?: boolean; tried?: boolean } = {},
): string | undefined {
  const raw = value.trim()
  if (!raw) return required && tried ? 'Required' : undefined
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 0) return 'Enter 0 or a positive number'
  return undefined
}

export function percentError(
  value: string,
  { required = false, tried = false }: { required?: boolean; tried?: boolean } = {},
): string | undefined {
  const raw = value.trim()
  if (!raw) return required && tried ? 'Required' : undefined
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 0 || n > 100) return 'Enter a percentage between 0 and 100'
  return undefined
}

export function dateRangeError(start: string, end: string): string | undefined {
  if (start && end && end < start) return 'End date cannot be before start date'
  return undefined
}
