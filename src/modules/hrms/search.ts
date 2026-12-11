/**
 * True when every word of `query` appears in one of `fields` (case and spacing ignored), so
 * "ravi wo-001" finds Ravi's row on work order WO-001. An empty query matches everything.
 */
export function matchesQuery(
  query: string,
  ...fields: readonly (string | number | null | undefined)[]
): boolean {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  const text = fields
    .filter((f) => f !== null && f !== undefined && f !== '')
    .join(' ')
    .toLowerCase()
  const digits = text.replace(/\D/g, '')
  return words.every((word) => {
    if (text.includes(word)) return true
    // A phone typed in pieces ("98765 43210") still matches the stored number.
    const wordDigits = word.replace(/\D/g, '')
    return (
      wordDigits.length >= 4 &&
      wordDigits === word.replace(/[\s+\-()]/g, '') &&
      digits.includes(wordDigits)
    )
  })
}
