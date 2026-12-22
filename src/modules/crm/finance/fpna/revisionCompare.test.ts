import { describe, expect, it } from 'vitest'
import type { rc4 } from '@shared/api/planning'
import { compare } from './revisionCompare'

const line = (key: string, amounts: string[]): rc4.Rc4Line => ({
  key,
  dimensions: { department_id: 'd', cost_center_id: 'c', category_id: 'k' },
  annual: amounts.reduce((a, x) => (Number(a) + Number(x)).toFixed(2), '0.00'),
  method: 'manual',
  months: amounts.map((amount, i) => ({
    month: `2027-${String(i + 4).padStart(2, '0')}-01`,
    amount,
  })),
})
const plan = (lines: rc4.Rc4Line[]) => ({ data: { lines } }) as unknown as rc4.Rc4Plan

describe('revision comparison', () => {
  it('marks only the months that changed and totals the change exactly', () => {
    const a = plan([line('L1', ['10.00', '10.00', '10.00'])])
    const b = plan([line('L1', ['8.00', '12.00', '10.00'])])
    const [r] = compare(a, b)
    expect(r.changed).toEqual(['2027-04-01', '2027-05-01'])
    expect(r.delta).toBe('0.00')
  })
  it('treats a line present in one version only as zero in the other', () => {
    const rows = compare(plan([]), plan([line('L9', ['5.00'])]))
    expect(rows[0]).toMatchObject({ before: '0.00', after: '5.00', delta: '5.00' })
  })
})
