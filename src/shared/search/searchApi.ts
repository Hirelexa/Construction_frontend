import { authedFetch } from '../auth/authedFetch'

/** The kinds of record the server searches, in the order it lists them. */
export type SearchKind =
  'leads' | 'opportunities' | 'buyers' | 'bookings' | 'units' | 'partners' | 'invoices'

export type SearchHit = {
  /** The record's id (for a buyer, the customer id). */
  id: string
  title: string
  /** One short line of context, such as a masked phone and a status. */
  detail: string | null
  /** The project the record belongs to; null for partners, which belong to the organization. */
  project_id: string | null
}

export type SearchGroup = {
  /** A string, not `SearchKind`: a newer server may send a kind this app does not know yet. */
  kind: string
  label: string
  items: SearchHit[]
}

export type SearchResponse = { query: string; groups: SearchGroup[] }

/** The server accepts 2 to 100 characters; anything shorter is a 422. */
export const MIN_QUERY = 2
export const MAX_QUERY = 100
export const PER_GROUP = 5

/** Whether the text is long enough to ask the server about. */
export const isSearchable = (query: string): boolean => query.trim().length >= MIN_QUERY

/** Search every kind of record the person may read, in one request. */
export function searchAll(
  query: string,
  projectId: string,
  signal?: AbortSignal,
): Promise<SearchResponse> {
  const q = query.trim().slice(0, MAX_QUERY)
  const project = projectId ? `&project_id=${encodeURIComponent(projectId)}` : ''
  return authedFetch<SearchResponse>(
    `/search?q=${encodeURIComponent(q)}${project}&limit=${PER_GROUP}`,
    { signal },
  )
}
