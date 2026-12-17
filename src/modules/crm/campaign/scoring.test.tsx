import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../../app/App'
import AppProviders from '../../../app/AppProviders'
import { cleanConditions } from '../../../shared/api/audiences'
import { DEFAULT_WEIGHTS } from '../../../shared/api/scoring'
import { startSession } from '../../../shared/auth/session'
import { resetProject } from '../../../shared/project/project'
import { apiError, bodyOf, mockApi, type Call } from '../../../test/mockApi'
import { describeConditions, describeRules } from './rules'

const P = '/projects/pid'
const PROJECTS = '/projects?limit=100&offset=0'
const ALL = '?limit=100&offset=0'
const NO_LOOKUPS = { sources: [], owners: [], lists: [] }

const model = (over: Record<string, unknown> = {}) => ({
  weights: { ...DEFAULT_WEIGHTS },
  high_from: 70,
  medium_from: 40,
  is_default: true,
  version: 0,
  updated_at: null,
  updated_by_name: null,
  distribution: { high: 3, medium: 5, low: 12 },
  ...over,
})

type Reply = { status?: number; body?: unknown }

/** The scoring endpoints; `put` answers a save (by default: saved as sent, version 1). */
function routes(
  over: {
    get?: () => Reply
    put?: (body: Record<string, unknown>) => Reply
  } = {},
) {
  const previews: unknown[] = []
  const table = {
    [PROJECTS]: {
      body: { items: [{ id: 'pid', name: 'Cedar' }], total: 1, limit: 100, offset: 0 },
    },
    [`${P}/lead-scoring/preview`]: (init: RequestInit) => {
      previews.push(JSON.parse(String(init.body)))
      return { body: { high: 5, medium: 4, low: 11 } }
    },
    [`${P}/lead-scoring`]: (init: RequestInit): Reply => {
      const method = init.method ?? 'GET'
      if (method === 'PUT') {
        const sent = JSON.parse(String(init.body)) as Record<string, unknown>
        if (over.put) return over.put(sent)
        return {
          body: model({
            weights: sent.weights,
            high_from: sent.high_from,
            medium_from: sent.medium_from,
            is_default: false,
            version: 1,
            updated_at: '2026-11-25T06:00:00Z',
            updated_by_name: 'Praveena K',
            distribution: { high: 5, medium: 4, low: 11 },
          }),
        }
      }
      if (method === 'DELETE') return { body: model() }
      return over.get ? over.get() : { body: model() }
    },
  }
  return { table, previews }
}

const sent = (all: Call[], suffix: string, method: string) =>
  all.filter((c) => c.url.endsWith(suffix) && (c.init.method ?? 'GET') === method)

function renderAt(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

const signInWith = (permissions: string[]) =>
  startSession(
    {
      id: 'u1',
      name: 'Praveena K',
      email: 'praveena@example.com',
      roleLabel: 'Administrator',
      organization: 'Demo Constructions',
      projects: 'All projects',
      permissions,
    },
    'test-access-token',
    900,
  )

beforeEach(() => {
  window.localStorage.clear()
  resetProject()
  signInWith(['marketing:view', 'marketing:campaign', 'sales:view'])
})

describe('Lead scoring page', () => {
  it('shows the points per factor, the bands and how the leads score now', async () => {
    mockApi(routes().table)
    renderAt('/campaign/scoring')
    // The heading shows while loading too; check it once the loaded page has replaced it.
    expect(await screen.findByLabelText('Rated Hot')).toHaveValue(30)
    expect(screen.getByRole('heading', { level: 1, name: 'Lead scoring' })).toBeVisible()
    expect(screen.getByLabelText('No activity for 30 days or more')).toHaveValue(-10)
    expect(screen.getByLabelText('High from')).toHaveValue(70)
    expect(screen.getByLabelText('Medium from')).toHaveValue(40)
    expect(screen.getByText('Using the default points.')).toBeInTheDocument()
    const now = screen.getByRole('region', { name: 'Now' })
    expect(now).toHaveTextContent('20 leads')
    expect(within(now).getByText('High 3')).toBeInTheDocument()
    expect(within(now).getByText('Low 12')).toBeInTheDocument()
    for (const group of ['Rating', 'Budget', 'Timeline', 'Site visit', 'Engagement'])
      expect(screen.getByRole('list', { name: group })).toBeInTheDocument()
    // Nothing changed yet: nothing to save, and the defaults are already in use.
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Reset to defaults/ })).toBeDisabled()
  })

  it('previews the new points, then saves them with the version it showed', async () => {
    const { table, previews } = routes()
    const { calls } = mockApi(table)
    renderAt('/campaign/scoring')
    fireEvent.change(await screen.findByLabelText('Rated Hot'), { target: { value: '40' } })
    fireEvent.change(screen.getByLabelText('High from'), { target: { value: '60' } })

    const next = await screen.findByRole('region', { name: 'With these points' })
    expect(within(next).getByText('High 5 (+2)')).toBeInTheDocument()
    expect(within(next).getByText('Medium 4 (-1)')).toBeInTheDocument()
    expect(previews.at(-1)).toEqual({
      weights: { ...DEFAULT_WEIGHTS, rating_hot: 40 },
      high_from: 60,
      medium_from: 40,
    })
    expect(sent(calls, `${P}/lead-scoring`, 'PUT')).toHaveLength(0) // a preview saves nothing

    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Scoring saved')).toBeInTheDocument()
    const put = sent(calls, `${P}/lead-scoring`, 'PUT')
    expect(put).toHaveLength(1)
    expect(bodyOf(put[0]!)).toEqual({
      weights: { ...DEFAULT_WEIGHTS, rating_hot: 40 },
      high_from: 60,
      medium_from: 40,
      version: 0,
    })
    expect(screen.getByText('Saved by Praveena K on 25 Nov 2026.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    expect(within(screen.getByRole('region', { name: 'Now' })).getByText('High 5')).toBeVisible()
  })

  it('says someone else changed the scoring, and loads it again', async () => {
    let gets = 0
    const { table } = routes({
      get: () => {
        gets += 1
        return gets === 1
          ? { body: model() }
          : { body: model({ is_default: false, version: 2, weights: { rating_hot: 25 } }) }
      },
      put: () => ({
        status: 409,
        body: apiError(
          'conflict',
          'Someone else changed the scoring meanwhile. Reload it and try again.',
        ),
      }),
    })
    mockApi(table)
    renderAt('/campaign/scoring')
    fireEvent.change(await screen.findByLabelText('Rated Warm'), { target: { value: '20' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Someone else changed the scoring meanwhile. Reload it and try again.',
    )
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }))
    await waitFor(() => expect(screen.getByLabelText('Rated Hot')).toHaveValue(25))
    // A factor the server did not send keeps its default.
    expect(screen.getByLabelText('Rated Warm')).toHaveValue(15)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('refuses points out of range and bands that cross', async () => {
    const { calls } = mockApi(routes().table)
    renderAt('/campaign/scoring')
    fireEvent.change(await screen.findByLabelText('Qualified'), { target: { value: '60' } })
    expect(screen.getByText('From -50 to 50')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Qualified'), { target: { value: '20' } })
    fireEvent.change(screen.getByLabelText('Medium from'), { target: { value: '80' } })
    expect(screen.getByText('Medium has to start below High.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    expect(sent(calls, `${P}/lead-scoring/preview`, 'POST')).toHaveLength(0)
  })

  it('goes back to the defaults after asking', async () => {
    const { table } = routes({
      get: () => ({
        body: model({
          is_default: false,
          version: 3,
          weights: { ...DEFAULT_WEIGHTS, site_visit_done: 40 },
          updated_by_name: 'Ravi Kumar',
          updated_at: '2026-11-24T06:00:00Z',
        }),
      }),
    })
    const { calls } = mockApi(table)
    renderAt('/campaign/scoring')
    expect(await screen.findByLabelText('Site visit done')).toHaveValue(40)
    expect(screen.getByText('Saved by Ravi Kumar on 24 Nov 2026.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Reset to defaults/ }))
    const dialog = screen.getByRole('dialog', { name: 'Reset to defaults' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reset' }))
    expect(await screen.findByText('Scoring is back to the defaults')).toBeInTheDocument()
    expect(sent(calls, `${P}/lead-scoring`, 'DELETE')).toHaveLength(1)
    expect(screen.getByLabelText('Site visit done')).toHaveValue(20)
    expect(screen.getByText('Using the default points.')).toBeInTheDocument()
  })

  it('shows the model without inputs to a role without marketing:campaign', async () => {
    signInWith(['marketing:view', 'sales:view'])
    mockApi(routes().table)
    renderAt('/campaign/scoring')
    expect(await screen.findByLabelText('Rated Hot: +30 points')).toHaveTextContent('+30')
    expect(screen.getByLabelText('No activity for 30 days or more: -10 points')).toBeVisible()
    expect(screen.getByText(/High: 70 and above · Medium: 40 to 69 · Low: below 40/)).toBeVisible()
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Reset to defaults/ })).not.toBeInTheDocument()
  })
})

describe('Score conditions in segments', () => {
  it('reads as "Score at least", "Score at most" or a range', () => {
    expect(describeConditions({ score_min: 70 }, NO_LOOKUPS)).toEqual(['Score at least 70'])
    expect(describeConditions({ score_max: 30 }, NO_LOOKUPS)).toEqual(['Score at most 30'])
    expect(describeConditions({ score_min: 40, score_max: 70 }, NO_LOOKUPS)).toEqual([
      'Score 40 to 70',
    ])
    expect(
      describeRules(
        { match: 'any', rating: ['Hot'], score_min: 70, exclude: { score_max: 10 } },
        NO_LOOKUPS,
      ),
    ).toEqual(['Any of: Rating: Hot · Score at least 70', 'Leaving out: Score at most 10'])
  })

  it('sends whole scores from 0 to 100 and drops the rest', () => {
    expect(cleanConditions({ score_min: 0, score_max: 100 })).toEqual({
      score_min: 0,
      score_max: 100,
    })
    expect(cleanConditions({ score_min: 101, score_max: 2.5 })).toEqual({})
  })

  it('builds a segment on the score and warns when the bounds cross', async () => {
    const previews: unknown[] = []
    mockApi({
      [PROJECTS]: {
        body: { items: [{ id: 'pid', name: 'Cedar' }], total: 1, limit: 100, offset: 0 },
      },
      [`${P}/lead-lists${ALL}`]: { body: { items: [], total: 0, limit: 100, offset: 0 } },
      [`${P}/lead-segments${ALL}`]: { body: { items: [], total: 0, limit: 100, offset: 0 } },
      [`${P}/lead-segments?limit=50&offset=0`]: {
        body: { items: [], total: 0, limit: 50, offset: 0 },
      },
      '/lead-sources': { body: { items: [] } },
      '/admin/users?limit=100': { body: { items: [] } },
      [`${P}/lead-segments/preview`]: (init) => {
        previews.push(JSON.parse(String(init.body)))
        return { body: { count: 9 } }
      },
    })
    renderAt('/campaign/segments')
    fireEvent.click(await screen.findByRole('button', { name: /Create segment/ }))
    const drawer = await screen.findByRole('dialog', { name: 'Create segment' })
    fireEvent.change(within(drawer).getByLabelText('Score at least'), { target: { value: '70' } })
    expect(await within(drawer).findByText('9 leads')).toBeInTheDocument()
    expect(previews.at(-1)).toEqual({ rules: { score_min: 70 } })
    fireEvent.change(within(drawer).getByLabelText('Score at most'), { target: { value: '50' } })
    expect(within(drawer).getByText('The lowest score is above the highest.')).toBeInTheDocument()
  })
})
