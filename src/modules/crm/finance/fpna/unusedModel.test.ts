import { describe, expect, it } from 'vitest'
import type { rc4 } from '@shared/api/planning'
import { unusedByLine } from './unusedModel'

const row = (month: string, over: Partial<rc4.Rc4Use>): rc4.Rc4Use => ({
  plan_id: 'p',
  line_key: 'l',
  dimensions: {
    department_id: 'd1',
    cost_center_id: 'c',
    category_id: 'k1',
  } as rc4.Rc4Use['dimensions'],
  month,
  baseline: '1000000.00',
  adjustment: '0.00',
  revised: '1000000.00',
  consumed: '700000.00',
  open_commitments: '100000.00',
  unpaid_in_consumed: '100000.00',
  cleared_cash: '600000.00',
  available: '200000.00',
  transferable: '200000.00',
  sources: [],
  ...over,
})
const name = (id?: string | null) => (id === 'd1' ? 'Marketing' : 'Campaigns')

describe('unused budget by line', () => {
  it('shows the ₹10 lakh month with ₹6 lakh paid, ₹1 lakh unpaid and ₹1 lakh committed as ₹2 lakh unused', () => {
    const [r] = unusedByLine([row('2027-04-01', {})], name)
    expect(r).toMatchObject({
      department: 'Marketing',
      revised: '1000000.00',
      paid: '600000.00',
      unpaid: '100000.00',
      commitments: '100000.00',
      eligible: '200000.00',
      overrunMonths: 0,
      reconciles: true,
    })
  })

  it('sums only months above zero, counts an overrun apart and still reconciles with the server', () => {
    const [r] = unusedByLine(
      [
        row('2027-04-01', {}),
        row('2027-05-01', {
          consumed: '1100000.00',
          open_commitments: '0.00',
          available: '-100000.00',
          transferable: '0.00',
        }),
      ],
      name,
    )
    expect(r.eligible).toBe('200000.00')
    expect(r.overrunMonths).toBe(1)
    expect(r.months).toBe(2)
    expect(r.reconciles).toBe(true)
  })

  it('flags a line whose figures do not add up instead of hiding it', () => {
    const [r] = unusedByLine([row('2027-04-01', { available: '250000.00' })], name)
    expect(r.reconciles).toBe(false)
  })

  it('keeps departments and categories apart', () => {
    const rows = unusedByLine(
      [
        row('2027-04-01', {}),
        row('2027-04-01', {
          dimensions: {
            department_id: 'd2',
            cost_center_id: 'c',
            category_id: 'k1',
          } as rc4.Rc4Use['dimensions'],
        }),
      ],
      name,
    )
    expect(rows).toHaveLength(2)
  })
})
