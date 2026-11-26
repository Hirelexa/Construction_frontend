/**
 * Lead scoring of a project (`/projects/{id}/lead-scoring`).
 *
 * Every lead gets a score from 0 to 100: points for each thing that holds for it (a Hot rating, a
 * site visit done, a budget given, ...). The server works the score out whenever leads are read, so
 * it is always current. A project uses the default points until someone saves its own; Lost and
 * Junk/Invalid leads always score 0. The score falls in a band: High, Medium or Low.
 */
import { authedFetch } from '../auth/authedFetch'

// --- factors ------------------------------------------------------------------------------------

export const FACTOR_GROUPS = [
  'Rating',
  'Qualification',
  'Budget',
  'Timeline',
  'Property',
  'Site visit',
  'Status',
  'Activity',
  'Engagement',
] as const
export type FactorGroup = (typeof FACTOR_GROUPS)[number]

/**
 * Every factor, in the server's order: its key, its group on the scoring page, the server's label
 * (used in a lead's breakdown), a shorter one for its group, and its default points.
 */
export const FACTORS = [
  { key: 'rating_hot', group: 'Rating', label: 'Rated Hot', short: 'Hot', points: 30 },
  { key: 'rating_warm', group: 'Rating', label: 'Rated Warm', short: 'Warm', points: 15 },
  { key: 'rating_cold', group: 'Rating', label: 'Rated Cold', short: 'Cold', points: 0 },
  { key: 'qualified', group: 'Qualification', label: 'Qualified', short: 'Qualified', points: 20 },
  {
    key: 'budget_1cr_plus',
    group: 'Budget',
    label: 'Budget ₹1 Cr or more',
    short: '₹1 Cr or more',
    points: 15,
  },
  {
    key: 'budget_50l_to_1cr',
    group: 'Budget',
    label: 'Budget ₹50 L to ₹1 Cr',
    short: '₹50 L to ₹1 Cr',
    points: 10,
  },
  {
    key: 'budget_below_50l',
    group: 'Budget',
    label: 'Budget under ₹50 L',
    short: 'Under ₹50 L',
    points: 5,
  },
  {
    key: 'timeline_immediate',
    group: 'Timeline',
    label: 'Buying immediately',
    short: 'Immediately',
    points: 20,
  },
  {
    key: 'timeline_30_days',
    group: 'Timeline',
    label: 'Buying within 30 days',
    short: 'Within 30 days',
    points: 15,
  },
  {
    key: 'timeline_90_days',
    group: 'Timeline',
    label: 'Buying within 90 days',
    short: 'Within 90 days',
    points: 10,
  },
  {
    key: 'timeline_6_months',
    group: 'Timeline',
    label: 'Buying within 6 months',
    short: 'Within 6 months',
    points: 5,
  },
  {
    key: 'property_type_known',
    group: 'Property',
    label: 'Property type known',
    short: 'Property type known',
    points: 5,
  },
  {
    key: 'site_visit_done',
    group: 'Site visit',
    label: 'Site visit done',
    short: 'At least one visit done',
    points: 20,
  },
  {
    key: 'status_interested',
    group: 'Status',
    label: 'Interested or asked for a callback',
    short: 'Interested or asked for a callback',
    points: 10,
  },
  { key: 'status_active', group: 'Status', label: 'Active', short: 'Active', points: 5 },
  {
    key: 'active_7_days',
    group: 'Activity',
    label: 'Activity in the last 7 days',
    short: 'Activity in the last 7 days',
    points: 10,
  },
  {
    key: 'inactive_30_days',
    group: 'Activity',
    label: 'No activity for 30 days or more',
    short: 'No activity for 30 days or more',
    points: -10,
  },
  {
    key: 'email_replied',
    group: 'Engagement',
    label: 'Replied to an email',
    short: 'Replied to an email',
    points: 5,
  },
] as const satisfies readonly {
  key: string
  group: FactorGroup
  label: string
  short: string
  points: number
}[]

export type Factor = (typeof FACTORS)[number]
export type FactorKey = Factor['key']
/** Points per factor. The server wants every factor when saving. */
export type Weights = Record<FactorKey, number>

export const DEFAULT_WEIGHTS = Object.fromEntries(FACTORS.map((f) => [f.key, f.points])) as Weights
export const DEFAULT_HIGH_FROM = 70
export const DEFAULT_MEDIUM_FROM = 40
/** The points one factor can give or take. */
export const MIN_POINTS = -50
export const MAX_POINTS = 50

// --- bands --------------------------------------------------------------------------------------

export const SCORE_BANDS = ['High', 'Medium', 'Low'] as const
export type ScoreBand = (typeof SCORE_BANDS)[number]

/** The badge colour of a band. */
export const bandTone = (band: ScoreBand): 'success' | 'warning' | 'neutral' =>
  band === 'High' ? 'success' : band === 'Medium' ? 'warning' : 'neutral'

/** How many leads fall in each band. */
export type Distribution = { high: number; medium: number; low: number }

/** One line of a lead's breakdown: a factor that applied and its points (or a note). */
export type ScoreFactor = { factor: string; label: string; points: number }

// --- the model ----------------------------------------------------------------------------------

type ApiScoring = {
  weights: Partial<Record<string, number>>
  high_from: number
  medium_from: number
  is_default: boolean
  version: number
  updated_at: string | null
  updated_by_name: string | null
  distribution: Distribution
}

export type ScoringModel = {
  weights: Weights
  highFrom: number
  mediumFrom: number
  /** The project uses the default points (nothing saved). */
  isDefault: boolean
  /** 0 while the defaults are in use; sent back when saving. */
  version: number
  updatedAt: string | null
  updatedByName: string | null
  /** How the project's current leads score with this model. */
  distribution: Distribution
}

export type ScoringInput = { weights: Weights; highFrom: number; mediumFrom: number }

/** Every factor the screens know, from what the server sent (a missing one gets its default). */
const knownWeights = (sent: Partial<Record<string, number>>): Weights =>
  Object.fromEntries(FACTORS.map((f) => [f.key, sent[f.key] ?? f.points])) as Weights

const mapScoring = (s: ApiScoring): ScoringModel => ({
  weights: knownWeights(s.weights),
  highFrom: s.high_from,
  mediumFrom: s.medium_from,
  isDefault: s.is_default,
  version: s.version,
  updatedAt: s.updated_at,
  updatedByName: s.updated_by_name,
  distribution: s.distribution,
})

const body = (input: ScoringInput) => ({
  weights: input.weights,
  high_from: input.highFrom,
  medium_from: input.mediumFrom,
})

const path = (projectId: string) => `/projects/${projectId}/lead-scoring`

export async function getScoring(projectId: string): Promise<ScoringModel> {
  return mapScoring(await authedFetch<ApiScoring>(path(projectId)))
}

/** Save the project's points. A stale `version` gets a 409: someone else saved meanwhile. */
export async function saveScoring(
  projectId: string,
  version: number,
  input: ScoringInput,
): Promise<ScoringModel> {
  return mapScoring(
    await authedFetch<ApiScoring>(path(projectId), {
      method: 'PUT',
      body: { ...body(input), version },
    }),
  )
}

/** How the project's leads would score with these points. Nothing is saved. */
export function previewScoring(
  projectId: string,
  input: ScoringInput,
  signal?: AbortSignal,
): Promise<Distribution> {
  return authedFetch<Distribution>(`${path(projectId)}/preview`, {
    method: 'POST',
    body: body(input),
    signal,
  })
}

/** Back to the default points. Answers with the defaults. */
export async function resetScoring(projectId: string): Promise<ScoringModel> {
  return mapScoring(await authedFetch<ApiScoring>(path(projectId), { method: 'DELETE' }))
}
