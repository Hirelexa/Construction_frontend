/**
 * `BK-000007`, the way Sales shows a booking. Sales gets this text from the server (`number()` in
 * the backend's sales/repository.py); the finance endpoints send the plain number. A number that
 * already reads `BK-…` is returned as it is.
 */
export function bookingCode(n: number | string): string {
  const text = String(n).trim()
  return /^\d+$/.test(text) ? `BK-${text.padStart(6, '0')}` : text
}
