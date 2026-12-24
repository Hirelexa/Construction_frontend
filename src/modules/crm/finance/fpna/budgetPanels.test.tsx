import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { rc4, rc4_3_2 } from '@shared/api/planning'

const h = vi.hoisted(() => ({
  preview: vi.fn(),
  retain: vi.fn(),
  pool: vi.fn(),
  carry: vi.fn(),
  request: vi.fn(),
  decide: vi.fn(),
}))
vi.mock('@shared/api/planning', async (orig) => {
  const m = await orig<typeof import('@shared/api/planning')>()
  return {
    ...m,
    fpna: {
      ...m.fpna,
      unused: { preview: h.preview, retain: h.retain },
      budgetPool: { get: h.pool, releasePreview: vi.fn() },
      carryBalances: { list: h.carry },
      carryExtensions: { request: h.request, decide: h.decide },
      adjustments: { preview: vi.fn(), create: vi.fn(), act: vi.fn() },
    },
  }
})
vi.mock('./fpnaState', () => ({
  useFpna: () => ({ projectId: 'pid', can: () => true }),
}))
vi.mock('./lookupApi', () => ({ useLabels: () => (id: string | null | undefined) => id ?? '—' }))
vi.mock('@shared/auth/session', async (orig) => ({
  ...(await orig<typeof import('@shared/auth/session')>()),
  getSessionUser: () => ({ id: 'maker' }),
}))
import UnusedActions from './UnusedActions'
import BudgetPool from './BudgetPool'
import CarryBalances from './CarryBalances'
import { effectiveStatus } from './unusedModel'

const row = {
  plan_id: 'plan',
  line_key: 'L1',
  month: '2026-04',
  transferable: '200000.00',
  dimensions: { department_id: 'Ops', category_id: 'Site' },
} as unknown as rc4.Rc4Use
const preview = (over: Partial<rc4_3_2.Rc432UnusedPreview>): rc4_3_2.Rc432UnusedPreview => ({
  valid: true,
  blockers: [],
  data: null,
  available_before: '200000.00',
  available_after: '200000.00',
  transferable: '200000.00',
  no_cash_effect: true,
  policy_id: null,
  ...over,
})
beforeEach(() => vi.clearAllMocks())

describe('UnusedActions', () => {
  it('describes each action by its own financial effect and never mixes them up', () => {
    render(<UnusedActions plan={{ id: 'plan' } as rc4.Rc4Plan} rows={[row]} />)
    const text = document.body.textContent ?? ''
    expect(text).toMatch(/Retain records that the unused amount is\s+kept/)
    expect(text).toMatch(/Reserve holds it in a reserve inside this budget/)
    expect(text).toMatch(/Surrender gives it to the central budget pool/)
    expect(text).toMatch(
      /Lapse lets it\s+expire out of the budget[^.]*nothing is credited to the pool/,
    )
    expect(text).toMatch(/No money moves/)
  })

  it('previews a retain as a record only with cash effect none and records it without a movement', async () => {
    h.preview.mockResolvedValue(preview({ effect: 'record_only', label: 'retain' }))
    h.retain.mockResolvedValue({ amount: '50000.00', entry: 'retain' })
    render(<UnusedActions plan={{ id: 'plan' } as rc4.Rc4Plan} rows={[row]} />)
    fireEvent.change(screen.getByRole('combobox', { name: /line and month/i }), {
      target: { value: 'L1:2026-04' },
    })
    fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: '50000' } })
    fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: 'Keep for phase 2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }))
    await screen.findByText(/Record only: no movement/)
    expect(screen.getByText(/Cash effect: none/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Record the retain' }))
    await screen.findByLabelText('Recorded retain')
    expect(h.retain).toHaveBeenCalledTimes(1)
  })

  it('shows the authority and reserve change and the pool after for a surrender', async () => {
    h.preview.mockResolvedValue(
      preview({
        effect: 'movement',
        label: 'surrender',
        available_after: '50000.00',
        pool_after: '150000.00',
        data: { authority_delta: '-150000.00', reserve_delta: '0.00' } as never,
      }),
    )
    render(<UnusedActions plan={{ id: 'plan' } as rc4.Rc4Plan} rows={[row]} />)
    fireEvent.change(screen.getByRole('combobox', { name: /line and month/i }), {
      target: { value: 'L1:2026-04' },
    })
    fireEvent.change(screen.getByRole('combobox', { name: /action/i }), {
      target: { value: 'surrender' },
    })
    fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: '150000' } })
    fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: 'Return unused' } })
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }))
    await screen.findByText(/Surrender: annual budget authority/)
    expect(screen.getByText(/central pool after/)).toBeTruthy()
    expect(screen.getByText(/Cash effect: none/)).toBeTruthy()
  })
})

describe('BudgetPool', () => {
  it('shows the server pool balance and every ledger entry kind in plain words', async () => {
    h.pool.mockResolvedValue({
      asked_for: 'all',
      balance: '200000.00',
      available: '200000.00',
      next_cursor: null,
      entries: [
        {
          id: 'e1',
          entry: 'surrender',
          on: '2026-12-24',
          amount: '150000.00',
          pool_effect: '150000.00',
          reason: 'r',
          department_id: null,
          month: '2026-04',
        },
        {
          id: 'e2',
          entry: 'lapse',
          on: '2026-12-24',
          amount: '50000.00',
          pool_effect: '0.00',
          reason: 'r',
          department_id: null,
          month: '2026-04',
        },
      ],
    })
    render(<BudgetPool plan={{ id: 'plan' } as rc4.Rc4Plan} rows={[row]} />)
    await screen.findByText('Surrender to the pool')
    expect(screen.getByText('Lapse')).toBeTruthy()
    expect(screen.getByText(/The pool is authority only; it is not cash/)).toBeTruthy()
  })
})

const bal = (over: Partial<rc4_3_2.Rc432CarryBalance>): rc4_3_2.Rc432CarryBalance =>
  ({
    id: 'b1',
    plan_id: 'plan',
    line_key: 'L1',
    department_id: 'Ops',
    source_month: '2026-04',
    destination_month: '2026-05',
    original_allocation: '1000000.00',
    carried_amount: '10000.00',
    consumed_amount: '0.00',
    reserved_amount: '0.00',
    remaining_carried_balance: '10000.00',
    frozen_amount: '0.00',
    expiry_date: '2999-12-31',
    original_expiry_date: '2999-12-31',
    expiry_status: 'active',
    extensions: [],
    events: [],
    ...over,
  }) as rc4_3_2.Rc432CarryBalance

describe('CarryBalances', () => {
  it('treats a passed expiry date as expired even before the server freezes it', () => {
    const today = new Date(2026, 11, 24)
    expect(
      effectiveStatus(bal({ expiry_date: '2026-05-31', expiry_status: 'expiring_soon' }), today),
    ).toBe('expired')
    expect(
      effectiveStatus(bal({ expiry_date: '2026-12-31', expiry_status: 'expiring_soon' }), today),
    ).toBe('expiring_soon')
    expect(
      effectiveStatus(bal({ expiry_date: '2026-05-31', expiry_status: 'closed' }), today),
    ).toBe('closed')
  })

  it('offers only surrender for an expired balance and no extension request', async () => {
    h.carry.mockResolvedValue({
      items: [
        bal({
          expiry_date: '2026-05-31',
          original_expiry_date: '2026-05-31',
          expiry_status: 'expiring_soon',
        }),
      ],
      next_cursor: null,
    })
    render(<CarryBalances planId="plan" />)
    await screen.findByText('Surrender only')
    expect(screen.queryByRole('button', { name: 'Ask for a later expiry' })).toBeNull()
  })

  it('shows the original and the extended expiry and lets a different person decide a pending request', async () => {
    h.carry.mockResolvedValue({
      items: [
        bal({
          expiry_date: '2999-12-31',
          original_expiry_date: '2999-11-30',
          extensions: [
            {
              id: 'x1',
              status: 'pending',
              requested_by: 'someone-else',
              from_expires_on: '2999-11-30',
              to_expires_on: '2999-12-31',
              reason: 'Phase slip',
            },
          ] as never,
        }),
      ],
      next_cursor: null,
    })
    render(<CarryBalances planId="plan" />)
    await screen.findByText(/originally 2999-11-30/)
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Approve extension' })).toBeTruthy(),
    )
  })

  it('does not let the requester decide their own extension', async () => {
    h.carry.mockResolvedValue({
      items: [
        bal({
          extensions: [
            {
              id: 'x1',
              status: 'pending',
              requested_by: 'maker',
              from_expires_on: '2999-11-30',
              to_expires_on: '2999-12-31',
              reason: 'Phase slip',
            },
          ] as never,
        }),
      ],
      next_cursor: null,
    })
    render(<CarryBalances planId="plan" />)
    await screen.findByText(/Phase slip/)
    expect(screen.queryByRole('button', { name: 'Approve extension' })).toBeNull()
  })
})
