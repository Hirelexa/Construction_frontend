/**
 * Worker mobiles are a country code and exactly 10 digits, stored as `+<code><number>`. The forms
 * enter Indian numbers (+91); a number saved with another code keeps it when edited. Keep
 * COUNTRY_CODES in step with the backend's (app/modules/hrms/workforce_schemas.py).
 */
export const COUNTRY_CODES = [
  { code: '91', label: '+91 IN', name: 'India' },
  { code: '977', label: '+977 NP', name: 'Nepal' },
  { code: '880', label: '+880 BD', name: 'Bangladesh' },
  { code: '94', label: '+94 LK', name: 'Sri Lanka' },
  { code: '971', label: '+971 AE', name: 'UAE' },
  { code: '966', label: '+966 SA', name: 'Saudi Arabia' },
  { code: '974', label: '+974 QA', name: 'Qatar' },
  { code: '968', label: '+968 OM', name: 'Oman' },
  { code: '965', label: '+965 KW', name: 'Kuwait' },
  { code: '973', label: '+973 BH', name: 'Bahrain' },
  { code: '1', label: '+1 US', name: 'USA / Canada' },
  { code: '44', label: '+44 GB', name: 'UK' },
  { code: '61', label: '+61 AU', name: 'Australia' },
  { code: '65', label: '+65 SG', name: 'Singapore' },
] as const

export type Mobile = { code: string; number: string }

export const EMPTY_MOBILE: Mobile = { code: '91', number: '' }

export const digitsOnly = (text: string, max: number) => text.replace(/\D/g, '').slice(0, max)

/** Split a stored mobile back into its code and number (a bare 10 digit number is Indian). */
export function splitMobile(stored: string | null | undefined): Mobile {
  if (!stored) return EMPTY_MOBILE
  const digits = stored.replace(/\D/g, '')
  if (!stored.startsWith('+')) return { code: '91', number: digits.slice(-10) }
  const match = COUNTRY_CODES.find(
    (c) => digits.startsWith(c.code) && digits.length === c.code.length + 10,
  )
  return match
    ? { code: match.code, number: digits.slice(match.code.length) }
    : { code: '91', number: digits.slice(-10) }
}

/** What the API receives: `null` for no number, otherwise `+<code><10 digits>`. */
export const joinMobile = (mobile: Mobile): string | null =>
  mobile.number ? `+${mobile.code}${mobile.number}` : null

/** Empty is fine (the mobile is optional); otherwise it must be exactly 10 digits. */
export const mobileError = (mobile: Mobile): string | undefined =>
  mobile.number && mobile.number.length !== 10 ? 'Enter all 10 digits.' : undefined

/** `+91 98765 43210` for showing a stored number. */
export function formatMobile(stored: string | null | undefined): string {
  if (!stored) return '—'
  const { code, number } = splitMobile(stored)
  return number.length === 10 ? `+${code} ${number.slice(0, 5)} ${number.slice(5)}` : stored
}

/** An Aadhaar number is exactly 12 digits; other ID types keep their own format. */
export const idNumberError = (idType: string, idNumber: string): string | undefined =>
  idType === 'aadhaar' && idNumber && !/^\d{12}$/.test(idNumber)
    ? 'An Aadhaar number has exactly 12 digits.'
    : undefined
