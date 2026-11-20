/**
 * Remembers, per device, that someone has signed in before. The sign-in page uses it to show the rich
 * welcome screen once and a quiet, fast sign-in afterwards. It holds no personal data.
 */
const KEY = 'auth:returning'

export function hasSignedInBefore(): boolean {
  try {
    return window.localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export function markSignedInBefore(): void {
  try {
    window.localStorage.setItem(KEY, '1')
  } catch {
    /* storage unavailable: the welcome screen simply shows again next time */
  }
}

export function forgetSignedInBefore(): void {
  try {
    window.localStorage.removeItem(KEY)
  } catch {
    /* storage unavailable */
  }
}
