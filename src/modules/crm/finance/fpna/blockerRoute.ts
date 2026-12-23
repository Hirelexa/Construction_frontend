import { route } from './screens'

/** Where to fix a blocker, from its wording; anything else goes to the exceptions list. */
export function blockerRoute(text: string): string {
  const t = text.toLowerCase()
  if (t.includes('bank')) return route('matching')
  if (t.includes('forecast')) return route('forecast')
  if (t.includes('budget') || t.includes('carry')) return route('reconciliation')
  if (t.includes('loan') || t.includes('debt') || t.includes('facility')) return route('facilities')
  return route('reconciliation')
}
