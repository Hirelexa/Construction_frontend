export type Piece = { text: string; match: boolean }

const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Cut `text` into pieces, marking where it contains `query` (ignoring case). The query is matched
 * literally, so characters such as `(` or `*` are safe. An empty query gives one unmarked piece.
 */
export function splitMatches(text: string, query: string): Piece[] {
  const needle = query.trim()
  if (!needle || !text) return [{ text, match: false }]
  const pattern = new RegExp(escapeRegExp(needle), 'gi')
  const pieces: Piece[] = []
  let last = 0
  for (const m of text.matchAll(pattern)) {
    const at = m.index ?? 0
    if (at > last) pieces.push({ text: text.slice(last, at), match: false })
    pieces.push({ text: m[0], match: true })
    last = at + m[0].length
  }
  if (last < text.length) pieces.push({ text: text.slice(last), match: false })
  return pieces.length > 0 ? pieces : [{ text, match: false }]
}
