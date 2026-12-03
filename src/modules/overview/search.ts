/**
 * Matching and ranking for the overview search. Plain functions with no screen in them, so the
 * rules can be tested on their own.
 */

/** Lower case, accents removed, runs of spaces made one: what both sides are compared as. */
export function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

/** The words of a query. Every one of them has to match for a result to count. */
export function tokenize(query: string): string[] {
  const n = normalize(query)
  return n === '' ? [] : n.split(' ')
}

export type Searchable = {
  /** What the thing is called; matching here counts most. */
  title: string
  /** A short description. */
  subtitle?: string
  /** Other words people look it up by, such as a project's code or city. */
  keywords?: readonly string[]
}

/** How well one word matches one thing: 0 for not at all. */
function wordScore(item: Searchable, token: string): number {
  const title = normalize(item.title)
  if (title.startsWith(token)) return 100
  if (title.includes(` ${token}`)) return 80
  if (title.includes(token)) return 60
  const keywords = (item.keywords ?? []).map(normalize)
  if (keywords.some((k) => k.startsWith(token))) return 45
  if (keywords.some((k) => k.includes(token))) return 35
  if (item.subtitle && normalize(item.subtitle).includes(token)) return 20
  return 0
}

/** 0 when any word of the query finds nothing; otherwise higher is a better match. */
export function scoreItem(item: Searchable, tokens: readonly string[]): number {
  if (tokens.length === 0) return 0
  let total = 0
  for (const token of tokens) {
    const s = wordScore(item, token)
    if (s === 0) return 0
    total += s
  }
  return total
}

/**
 * The things that match, best first. Things that match equally keep the order they were given in,
 * so the page's own order still counts for something.
 */
export function rank<T extends Searchable>(items: readonly T[], query: string): T[] {
  const tokens = tokenize(query)
  return items
    .map((item, index) => ({ item, index, score: scoreItem(item, tokens) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((r) => r.item)
}

export type Segment = { text: string; match: boolean }

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Cuts text into the pieces that match a query word and the pieces that do not. */
export function highlight(text: string, tokens: readonly string[]): Segment[] {
  const words = tokens.filter(Boolean)
  if (words.length === 0 || text === '') return [{ text, match: false }]
  const pattern = new RegExp(`(${words.map(escapeRegExp).join('|')})`, 'gi')
  return text
    .split(pattern)
    .filter((part) => part !== '')
    .map((part) => ({
      text: part,
      match: words.some((w) => w.toLowerCase() === part.toLowerCase()),
    }))
}
