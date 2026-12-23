import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../../../../app/App'
import AppProviders from '../../../../app/AppProviders'
import type { rc4, rc4_1 } from '../../../../shared/api/planning'
import { setVerifiedOperationsForTests } from '../../../../shared/api/planning/capabilities'
import { startSession } from '../../../../shared/auth/session'
import { resetProject } from '../../../../shared/project/project'
import { bodyOf, headerOf, mockApi } from '../../../../test/mockApi'

/** RC4 consolidation and RC4.1 setup screens against schema-typed fixtures (no live backend). */
const P = '/projects/pid/fpna'
const OTHER = '22222222-2222-4222-8222-222222222222'
const ALL = [
  'fpna_access:view',
  'fpna_access:organization',
  'fpna_forecast:view',
  'fpna_forecast:run',
  'fpna_cash:view',
  'fpna_budget:view',
  'fpna_setup:view',
  'fpna_setup:manage',
]
const ctx = (permissions: string[]): rc4.Rc4Context => ({
  project_id: 'pid',
  organization_id: 'org',
  fiscal_start_month: 4,
  currency: 'INR',
  timezone: 'Asia/Kolkata',
  permissions,
  feeds: [],
})
const base = (permissions: string[] = ALL) => ({
  '/projects?limit=20&offset=0': {
    body: {
      items: [
        { id: 'pid', name: 'Cedar' },
        { id: OTHER, name: 'Harbour' },
      ],
      total: 2,
      limit: 20,
      offset: 0,
    },
  },
  [`${P}/context`]: { body: ctx(permissions) },
})
function renderAt(path: string, permissions: string[] = ALL) {
  window.history.pushState({}, '', path)
  startSession(
    {
      id: 'u1',
      name: 'P',
      email: 'p@x',
      roleLabel: 'Administrator',
      organization: 'D',
      projects: 'All',
      permissions,
    },
    'tok',
    900,
  )
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}
beforeEach(() => {
  window.localStorage.clear()
  resetProject()
  setVerifiedOperationsForTests([
    'rc4GetContext',
    'rc4ListForecasts',
    'rc4ListEntries',
    'rc4ListUtilization',
    'rc4ListLookups',
    'rc4RunForecast',
    'rc4GetJob',
    'rc41ListLenders',
    'rc41CreateLender',
    'rc41UpdateLender',
    'rc4GetForecast',
    'rc41GetForecastFreshness',
    'rc4ListExceptions',
    'rc41ListSources',
    'rc41CreateMapping',
    'rc41UpdateMapping',
    'rc41DeleteMapping',
    'rc41ListMappings',
  ])
})
afterEach(() => setVerifiedOperationsForTests(null))

const period = (start: string, over: Partial<rc4.Rc4Period> = {}): rc4.Rc4Period => ({
  start,
  end: start,
  opening: null,
  collected: '0.00',
  other_in: '0.00',
  financing_in: '0.00',
  operating_out: '0.00',
  investing_out: '0.00',
  principal: '0.00',
  interest: '0.00',
  fees: '0.00',
  closing: null,
  restricted: '0.00',
  available: null,
  gap: null,
  ...over,
})
const forecast = (over: Partial<rc4.Rc4Forecast> = {}): rc4.Rc4Forecast => ({
  id: 'f1',
  data: {
    scope: 'organization',
    as_of: '2027-04-01',
    start: '2027-04-01',
    months: 1,
    grain: 'month',
    opening_source_id: 'o',
    reserve: '0.00',
    include_financing: true,
  },
  generated_at: '2027-04-01T00:00:00Z',
  coverage: [
    {
      source: 'opening_balance',
      status: 'missing',
      as_of: null,
      reason: 'No bank account is set as the opening source.',
    },
  ],
  complete: false,
  periods: [period('2027-04-01')],
  first_breach: null,
  peak_gap: null,
  unscheduled: '0.00',
  out_of_horizon: '0.00',
  scope_projects: ['pid'],
  ...over,
})

describe('Consolidated forecast', () => {
  const routes = (f: rc4.Rc4Forecast) => ({
    ...base(),
    [`${P}/forecasts?scope=organization&limit=100`]: { body: { items: [f], next_cursor: null } },
    [`${P}/forecasts/f1/entries?start=2027-04-01&end=2027-04-01&limit=100`]: {
      body: { items: [], next_cursor: null },
    },
    [`${P}/utilization?start=2026-04-01&end=2027-03-31&scope=organization&limit=100`]: {
      body: { items: [], next_cursor: null },
    },
  })
  it('names an authorized project the forecast left out and never calls an incomplete result complete', async () => {
    mockApi(routes(forecast()))
    renderAt('/crm/finance/fpna/consolidated?fy=2026')
    expect(
      await screen.findByText(/This consolidation is a subset: Harbour is not included/),
    ).toBeInTheDocument()
    expect(screen.getAllByText(/Incomplete/).length).toBeGreaterThan(0)
    expect(screen.getByText(/a gap cannot be stated/)).toBeInTheDocument()
    expect(screen.queryByText('No month falls below the reserve.')).toBeNull()
  })
  it('hides the screen from a role without the organization grant', async () => {
    mockApi(base(['fpna_access:view', 'fpna_forecast:view', 'fpna_cash:view']))
    renderAt('/crm/finance/fpna/consolidated', [
      'fpna_access:view',
      'fpna_forecast:view',
      'fpna_cash:view',
    ])
    expect(await screen.findByText('You do not have access to this screen')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Consolidated forecast' })).toBeNull()
  })
})

describe('Lenders (RC4.1)', () => {
  const lender: rc4_1.Rc41Lender = {
    id: 'l1',
    version: 3,
    name: 'Synthetic State Bank',
    active: true,
  }
  it('adds a lender with an idempotency key and shows it only to a role that may manage', async () => {
    const { calls } = mockApi({
      ...base(),
      [`${P}/lenders?limit=50`]: { body: { items: [lender], next_cursor: null } },
      [`${P}/lenders`]: {
        status: 201,
        body: { ...lender, id: 'l2', name: 'Harbour Finance', version: 1 },
      },
    })
    renderAt('/crm/finance/fpna/lenders')
    expect(await screen.findByText('Synthetic State Bank')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /New lender/ }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Harbour Finance' } })
    fireEvent.click(within(dialog).getByRole('button', { name: /Confirm/ }))
    await waitFor(() =>
      expect(calls.some((c) => c.url.endsWith(`${P}/lenders`) && c.init.method === 'POST')).toBe(
        true,
      ),
    )
    const post = calls.find((c) => c.url.endsWith(`${P}/lenders`) && c.init.method === 'POST')!
    expect(bodyOf(post)).toEqual({ name: 'Harbour Finance' })
    expect(headerOf(post, 'Idempotency-Key')).toBeTruthy()
  })
  it('sends the expected version when deactivating, and a viewer gets no buttons', async () => {
    const { calls } = mockApi({
      ...base(),
      [`${P}/lenders?limit=50`]: { body: { items: [lender], next_cursor: null } },
      [`${P}/lenders/l1`]: { body: { ...lender, active: false, version: 4 } },
    })
    renderAt('/crm/finance/fpna/lenders')
    fireEvent.click(await screen.findByRole('button', { name: 'Deactivate' }))
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Deactivate' }),
    )
    await waitFor(() => expect(calls.some((c) => c.init.method === 'PATCH')).toBe(true))
    expect(bodyOf(calls.find((c) => c.init.method === 'PATCH')!)).toEqual({
      expected_version: 3,
      active: false,
    })
  })
  it('lets a viewer read lenders but not change them', async () => {
    const viewer = ['fpna_access:view', 'fpna_setup:view']
    mockApi({
      ...base(viewer),
      [`${P}/lenders?limit=50`]: { body: { items: [lender], next_cursor: null } },
    })
    renderAt('/crm/finance/fpna/lenders', viewer)
    expect(await screen.findByText('Synthetic State Bank')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /New lender/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Deactivate' })).toBeNull()
  })
})

describe('Financial sources (RC4.1)', () => {
  it('says which sources are incomplete and what an unavailable one is missing', async () => {
    const sources: rc4_1.Rc41FinancialSource[] = [
      {
        source: 'expenses',
        label: 'Project expenses',
        status: 'complete',
        records: 2,
        last_changed_at: null,
        feeds: ['expenses'],
        reason: null,
        dependency: null,
      },
      {
        source: 'procurement',
        label: 'Purchase orders',
        status: 'unavailable',
        records: 0,
        last_changed_at: null,
        feeds: [],
        reason: 'No such connector exists in this ERP.',
        dependency: {
          missing_entities: ['purchase_order'],
          missing_apis: [],
          missing_workflow: 'Purchase approval',
          recommendation: 'Add a procurement module.',
        },
      },
    ]
    mockApi({
      ...base(),
      [`${P}/sources`]: { body: { items: sources } },
      [`${P}/source-mappings?limit=50`]: { body: { items: [], next_cursor: null } },
    })
    renderAt('/crm/finance/fpna/sources')
    expect(await screen.findByText(/1 of 2 sources are not complete/)).toBeInTheDocument()
    expect(screen.getByText(/Missing workflow: Purchase approval/)).toBeInTheDocument()
    expect(screen.getByText('No mappings yet')).toBeInTheDocument()
  })

  it('removes a mapping with the version being removed as a query parameter', async () => {
    const mapping: rc4_1.Rc41Mapping = {
      id: 'm1',
      version: 2,
      module: 'refund_request',
      department_id: 'd1',
      cost_center_id: 'c1',
      category_id: 'k1',
      campaign_id: null,
    }
    const { calls } = mockApi({
      ...base(),
      [`${P}/sources`]: { body: { items: [] } },
      [`${P}/source-mappings?limit=50`]: { body: { items: [mapping], next_cursor: null } },
      [`${P}/source-mappings/m1?expected_version=2`]: { body: null },
    })
    renderAt('/crm/finance/fpna/sources')
    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }))
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove' }),
    )
    await waitFor(() => expect(calls.some((c) => c.init.method === 'DELETE')).toBe(true))
    const del = calls.find((c) => c.init.method === 'DELETE')!
    expect(del.url).toContain('/source-mappings/m1?expected_version=2')
    expect(headerOf(del, 'Idempotency-Key')).toBeTruthy()
  })
})

describe('Forecast freshness', () => {
  it('says a recalculation is pending when a source changed after the forecast, and what is incomplete', async () => {
    const f = forecast({ id: 'f9', generated_at: '2026-12-22T10:00:00Z' })
    mockApi({
      ...base(),
      [`${P}/forecasts?scope=project&limit=100`]: { body: { items: [f], next_cursor: null } },
      [`${P}/forecasts/f9`]: { body: f },
      [`${P}/exceptions?start=2026-04-01&end=2027-03-31&kind=forecast`]: {
        body: { items: [], next_cursor: null },
      },
      [`${P}/sources`]: {
        body: {
          items: [
            {
              source: 'payments',
              label: 'Customer receipts',
              status: 'complete',
              records: 3,
              last_changed_at: '2026-12-22T11:30:00Z',
              feeds: [],
              reason: null,
              dependency: null,
            },
          ],
        },
      },
    })
    renderAt('/crm/finance/fpna/forecast?fy=2026')
    const bar = await screen.findByRole('region', { name: 'Forecast freshness' })
    expect(await within(bar).findByText('Recalculation pending')).toBeInTheDocument()
    expect(within(bar).getByText(/Customer receipts/)).toBeInTheDocument()
    expect(within(bar).getByText(/Incomplete projection/)).toBeInTheDocument()
    expect(within(bar).getByText(/Missing: opening balance/)).toBeInTheDocument()
    expect(
      within(bar).getByText(/whether a forecast was started by a person or by the server/),
    ).toBeInTheDocument()
  })

  it('follows the server: a recalculation that is running is shown as running, with the attempt', async () => {
    const f = forecast({
      id: 'f8',
      generated_at: '2026-12-22T10:00:00Z',
      complete: true,
      coverage: [],
    })
    mockApi({
      ...base(),
      [`${P}/forecasts?scope=project&limit=100`]: { body: { items: [f], next_cursor: null } },
      [`${P}/forecasts/f8`]: { body: f },
      [`${P}/forecasts/f8/freshness`]: {
        body: {
          forecast_id: 'f8',
          generated_at: f.generated_at,
          stale: true,
          stale_projects: ['pid'],
          reason: 'A payment was recorded.',
          refresh: { id: 'j1', state: 'running', attempts: 2, error: null },
          source_versions: {},
        },
      },
      [`${P}/exceptions?start=2026-04-01&end=2027-03-31&kind=forecast`]: {
        body: { items: [], next_cursor: null },
      },
      [`${P}/sources`]: { body: { items: [] } },
    })
    renderAt('/crm/finance/fpna/forecast?fy=2026')
    const bar = await screen.findByRole('region', { name: 'Forecast freshness' })
    expect(await within(bar).findByText('Recalculation in progress')).toBeInTheDocument()
    expect(within(bar).getByText(/recalculating \(attempt 2\)/)).toBeInTheDocument()
  })
})
