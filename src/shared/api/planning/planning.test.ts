import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ApiError } from '../client'
import { endSession, startSession } from '../../auth/session'
import { API, apiSession, bodyOf, headerOf, mockApi } from '../../../test/mockApi'
import { setVerifiedOperationsForTests } from './capabilities'
import {
  addMonths,
  fromPaise,
  moneyInput,
  monthFromRc2,
  monthToRc2,
  monthsBetween,
  normalizeMonth,
  sumMoney,
  toPaise,
} from './dates'
import {
  PAYMENT_MODES,
  submissionToPaymentCreate,
  targetCellFromLegacy,
  targetCellToLegacy,
  validatePlanLines,
  mappingToLegacy,
} from './legacy'
import {
  IntentKeys,
  PendingCapabilityError,
  buildPath,
  call,
  newIdempotencyKey,
  collectPages,
  operationOf,
} from './transport'
import { RC2_CONTRACT_SHA256, RC2_OPERATIONS } from './rc2.generated'
import { FIXTURE_MONTHS, FIXTURE_RECEIPTS, FIXTURE_UNITS } from './fixtures/acceptance'
import { forecasts, planning, salesPlans, submissions } from './api'

const P = 'proj-1'

describe('contract lock', () => {
  it('is pinned to RC2 with 68 operations and unique ids', () => {
    expect(RC2_CONTRACT_SHA256).toBe(
      '63bf2cf1819d8c9eeb619070c99054bb88f59b94b2c88c44d4effc78dcc761c9',
    )
    expect(RC2_OPERATIONS).toHaveLength(68)
    expect(new Set(RC2_OPERATIONS.map((o) => o.operationId)).size).toBe(68)
  })
  it('never repeats /api/v1 in a generated path', () => {
    for (const o of RC2_OPERATIONS) expect(o.path.startsWith('/api/v1')).toBe(false)
  })
})

describe('month and money normalisation', () => {
  it('converts YYYY-MM both ways across year end', () => {
    expect(monthToRc2('2026-12')).toBe('2026-12-01')
    expect(monthFromRc2('2027-01-01')).toBe('2027-01')
    expect(normalizeMonth('2027-01')).toBe('2027-01-01')
    expect(() => monthFromRc2('2027-01-15')).toThrow()
    expect(() => monthToRc2('2027-13')).toThrow()
    expect(addMonths('2026-11', 3)).toBe('2027-02')
    expect(monthsBetween('2026-11-01', '2027-05-01')).toHaveLength(6)
  })
  it('keeps money exact', () => {
    expect(sumMoney(['0.10', '0.20'])).toBe('0.30')
    expect(fromPaise(toPaise('-12.05'))).toBe('-12.05')
    expect(moneyInput('1,50,000')).toBe('150000.00')
    expect(moneyInput('12.345')).toBeNull()
  })
  it('maps legacy target cells', () => {
    const c = { tower_id: 't', month: '2026-11', target_units: 3, avg_price: null }
    expect(targetCellToLegacy(targetCellFromLegacy(c))).toEqual(c)
  })
})

describe('acceptance fixture', () => {
  const sales = FIXTURE_MONTHS.flatMap((m) => FIXTURE_UNITS[m])
  const value = (a: number, r: number) => BigInt(a) * BigInt(r)
  it('has 18 units, 37,800 sq ft and ₹302,628,000', () => {
    expect(sales).toHaveLength(18)
    expect(sales.reduce((s, [a]) => s + a, 0)).toBe(37800)
    expect(sales.reduce((s, [a, r]) => s + value(a, r), 0n)).toBe(302_628_000n)
  })
  it("booking receipts are 10% of each month's sales", () => {
    for (const m of FIXTURE_MONTHS) {
      const v = FIXTURE_UNITS[m].reduce((s, [a, r]) => s + value(a, r), 0n)
      expect(fromPaise(v * 10n)).toBe(FIXTURE_RECEIPTS[m][0]) // 10% of v, in paise = v*100/10
    }
  })
  it('monthly totals add up and through-April / through-June sums match', () => {
    for (const [, [b, a, c, t]] of Object.entries(FIXTURE_RECEIPTS))
      expect(sumMoney([b, a, c])).toBe(t)
    const upTo = (last: string) =>
      sumMoney(
        Object.entries(FIXTURE_RECEIPTS)
          .filter(([m]) => m <= last)
          .map(([, v]) => v[3]),
      )
    expect(upTo('2027-04')).toBe('123738050.00')
    expect(upTo('2027-06')).toBe('163682550.00')
    expect(fromPaise(toPaise('302628000.00') - toPaise('163682550.00'))).toBe('138945450.00')
  })
})

describe('plan line and payment adapters', () => {
  it('validates plan lines', () => {
    const ok = [
      { name: 'A', percent: '10.00', due_in_days: 0 },
      { name: 'B', percent: '90', due_in_days: 30 },
    ]
    expect(validatePlanLines(ok)).toEqual([])
    expect(
      validatePlanLines([{ name: 'A', percent: '50', due_in_days: 0 }]).some((i) =>
        /100/.test(i.message),
      ),
    ).toBe(true)
    expect(
      validatePlanLines([
        { name: 'A', percent: '50', due_in_days: 0 },
        { name: 'a', percent: '50', due_in_days: 366 },
      ]).length,
    ).toBe(2)
  })
  it('maps mapping fields to legacy names and keeps on_* literals', () => {
    const m = mappingToLegacy({
      payment_plan_id: 'x',
      plan_version: 1,
      sequence: 2,
      trigger: 'on_registration',
      scope: { kind: 'project' } as never,
      offset_days: 15,
      certificate_policy: 'contract_only',
      percentage: '20.00',
    })
    expect(m).toEqual({ seq: 2, percent: '20.00', due_in_days: 15, trigger: 'on_registration' })
  })
  it('uses the exact seven payment-mode literals', () => {
    expect(PAYMENT_MODES).toEqual([
      'cash',
      'cheque',
      'bank_transfer',
      'upi',
      'card',
      'demand_draft',
      'home_loan',
    ])
  })
  it('drops proof_id and empty optionals when building a receipt', () => {
    const out = submissionToPaymentCreate({
      booking_id: 'b',
      amount: '1500000.00',
      mode: 'bank_transfer',
      received_on: '2026-11-03',
      reference: ' TEST-001 ',
      proof_id: 'doc',
      note: '',
      allocations: [],
    })
    expect(out).toEqual({
      booking_id: 'b',
      amount: '1500000.00',
      mode: 'bank_transfer',
      received_on: '2026-11-03',
      reference: 'TEST-001',
    })
    expect('proof_id' in out).toBe(false)
  })
  it('rejects allocations together with auto_allocate and more than 50', () => {
    const base = {
      booking_id: 'b',
      amount: '1.00',
      mode: 'cash' as const,
      received_on: '2026-11-03',
      proof_id: 'd',
    }
    expect(() =>
      submissionToPaymentCreate({
        ...base,
        auto_allocate: true,
        allocations: [{ invoice_id: 'i', amount: '1.00' }],
      }),
    ).toThrow()
    expect(() =>
      submissionToPaymentCreate({
        ...base,
        allocations: Array.from({ length: 51 }, () => ({ invoice_id: 'i', amount: '1.00' })),
      }),
    ).toThrow()
  })
})

describe('transport', () => {
  beforeEach(() =>
    startSession(
      {
        id: 'u',
        name: 'U',
        email: 'u@x',
        roleLabel: 'Admin',
        organization: 'O',
        projects: 'All',
        permissions: [],
      },
      'tok-1',
      900,
    ),
  )
  afterEach(() => {
    setVerifiedOperationsForTests(null)
    endSession()
  })

  it('requires an Idempotency-Key on every mutating command and sends it within the runtime range (8–100)', async () => {
    const { calls } = mockApi({ [`/projects/${P}/x`]: { body: {} } })
    expect(calls).toHaveLength(0)
    const mutating = RC2_OPERATIONS.filter((o) => o.method !== 'GET')
    expect(mutating.every((o) => o.idempotent)).toBe(true)
    expect(RC2_OPERATIONS.filter((o) => o.method === 'GET').every((o) => !o.idempotent)).toBe(true)
    for (const o of mutating.slice(0, 5))
      await expect(
        call(o.operationId, {
          projectId: P,
          path: Object.fromEntries(o.pathParams.map((n) => [n, 'x'])),
        }),
      ).rejects.toThrow(/Idempotency-Key/)
    const key = newIdempotencyKey()
    expect(key.length).toBeGreaterThanOrEqual(8)
    expect(key.length).toBeLessThanOrEqual(100)
  })

  it('builds project paths once and encodes parameters', () => {
    expect(buildPath(operationOf('getSalesPlan'), { projectId: P, path: { plan_id: 'a/b' } })).toBe(
      '/projects/proj-1/sales-plans/a%2Fb',
    )
    expect(
      buildPath(operationOf('listSalesPlans'), { projectId: P, query: { limit: 20, status: '' } }),
    ).toBe('/projects/proj-1/sales-plans?limit=20')
    expect(() =>
      buildPath(operationOf('listSalesPlans'), { projectId: P, query: { nope: 1 } }),
    ).toThrow()
  })
  it('does not touch the network while an operation is unverified', async () => {
    setVerifiedOperationsForTests([])
    const { fetchMock } = mockApi()
    await expect(salesPlans.list(P)).rejects.toBeInstanceOf(PendingCapabilityError)
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it('sends the idempotency key and one /api/v1 prefix', async () => {
    setVerifiedOperationsForTests(['previewSalesPlan'])
    const { calls } = mockApi({ '/sales-plans/preview': { body: { totals: {} } } })
    await salesPlans.preview(P, 'key-1', { name: 'n' } as never)
    expect(calls[0].url).toBe(`${API}/projects/proj-1/sales-plans/preview`)
    expect(headerOf(calls[0], 'Idempotency-Key')).toBe('key-1')
    expect(headerOf(calls[0], 'Authorization')).toBe('Bearer tok-1')
    expect(bodyOf(calls[0])).toEqual({ name: 'n' })
  })
  it('refuses a keyed write without a key', async () => {
    setVerifiedOperationsForTests(['createSalesPlan'])
    mockApi()
    await expect(salesPlans.create(P, '', {} as never)).rejects.toThrow(/Idempotency-Key/)
  })
  it('sends multipart without a manual Content-Type', async () => {
    setVerifiedOperationsForTests(['uploadPlanningFile'])
    const { calls } = mockApi({
      '/planning-files': {
        status: 201,
        body: { document_id: 'd', file_name: 'a.xlsx', media_type: 'x' },
      },
    })
    await planning.upload(P, 'k', 'sales_import', new File(['x'], 'a.xlsx'))
    expect(calls[0].init.body).toBeInstanceOf(FormData)
    expect(headerOf(calls[0], 'Content-Type')).toBeUndefined()
    expect((calls[0].init.body as FormData).get('purpose')).toBe('sales_import')
  })
  it('reads binary downloads as a Blob', async () => {
    setVerifiedOperationsForTests(['getEvidence'])
    mockApi({ '/evidence': () => ({ body: 'x' }) })
    const blob = await submissions.evidence(P, 's1')
    expect(blob).toBeInstanceOf(Blob)
  })
  it('refreshes once on invalid_token and replays with the same idempotency key', async () => {
    setVerifiedOperationsForTests(['recalculate'])
    let n = 0
    const { calls } = mockApi({
      '/auth/refresh': { body: apiSession('tok-2') },
      '/cashflow-forecasts/recalculate': () =>
        n++ === 0
          ? {
              status: 401,
              body: {
                error: { code: 'invalid_token', message: 'x', details: null, request_id: 'r' },
              },
            }
          : { status: 202, body: { job_id: 'j', status: 'queued' } },
    })
    const out = await forecasts.recalculate(P, 'same-key', {} as never)
    expect(out).toEqual({ job_id: 'j', status: 'queued' })
    const posts = calls.filter((c) => c.url.endsWith('recalculate'))
    expect(posts.map((c) => headerOf(c, 'Idempotency-Key'))).toEqual(['same-key', 'same-key'])
    expect(headerOf(posts[1], 'Authorization')).toBe('Bearer tok-2')
  })
  it('surfaces request ids and stale-version conflicts', async () => {
    setVerifiedOperationsForTests(['updateSalesPlan'])
    mockApi({
      '/sales-plans/p1': {
        status: 409,
        body: {
          error: { code: 'stale_version', message: 'Reload', details: null, request_id: 'req-409' },
        },
      },
    })
    const err = await salesPlans
      .update(P, 'k', 'p1', { expected_version: 1 } as never)
      .catch((e) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err.requestId).toBe('req-409')
  })
  it('falls back to the X-Request-ID header', async () => {
    setVerifiedOperationsForTests(['getSalesPlan'])
    mockApi({
      '/sales-plans/p1': {
        status: 500,
        body: { error: { code: 'x', message: 'm' } },
        headers: { 'X-Request-ID': 'hdr-1' },
      },
    })
    const err = await salesPlans.get(P, 'p1').catch((e) => e)
    expect(err.requestId).toBe('hdr-1')
  })
})

describe('intent keys and paging', () => {
  it('reuses a key for an identical body and mints a new one when it changes', () => {
    const k = new IntentKeys()
    const a = k.keyFor('issue:b1', { x: 1 })
    expect(k.keyFor('issue:b1', { x: 1 })).toBe(a)
    expect(k.keyFor('issue:b1', { x: 2 })).not.toBe(a)
    const b = k.keyFor('issue:b1', { x: 2 })
    k.settle('issue:b1')
    expect(k.keyFor('issue:b1', { x: 2 })).not.toBe(b)
  })
  it('collects cursor pages', async () => {
    const pages = [
      { items: [1, 2], next_cursor: 'c' },
      { items: [3], next_cursor: null },
    ]
    let i = 0
    expect(await collectPages(async () => pages[i++])).toEqual([1, 2, 3])
  })
})
