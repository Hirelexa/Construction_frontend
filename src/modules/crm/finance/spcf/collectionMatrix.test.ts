import { describe, expect, it } from 'vitest'
import type { Entry } from '@shared/api/planning'
import { buildMatrix } from './collectionMatrix'

const e = (o: Partial<Entry>): Entry =>
  ({
    id: 'x',
    obligation_id: 'o1',
    source_type: 'invoice',
    source_id: 's',
    source_version: 1,
    stage: 'clp',
    direction: 'in',
    amount: '100.00',
    currency: 'INR',
    contract_due_on: '2027-01-10',
    expected_on: '2027-01-10',
    actual_on: null,
    remaining: '100.00',
    explanation: '',
    basis: 'expected',
    ...o,
  }) as Entry

describe('collection matrix', () => {
  it('counts one obligation once across invoice, letter and milestone', () => {
    const m = buildMatrix([
      e({ id: '1', source_type: 'invoice' }),
      e({ id: '2', source_type: 'letter' }),
      e({ id: '3', source_type: 'milestone' }),
    ])
    expect(m.rows.get('2027-01-01')?.get('clp')).toMatchObject({ amount: '100.00', count: 1 })
  })
  it('splits cleared 40 actual from 60 expected on the same obligation', () => {
    const m = buildMatrix([
      e({
        id: 'a',
        obligation_id: 'o',
        amount: '40.00',
        remaining: '0.00',
        basis: 'actual',
        actual_on: '2027-01-12',
      }),
      e({ id: 'b', obligation_id: 'o2', stage: 'clp', amount: '60.00', remaining: '60.00' }),
    ])
    const c = m.rows.get('2027-01-01')!.get('clp')!
    expect([c.actual, c.expected]).toEqual(['40.00', '60.00'])
  })
  it('keeps unscheduled and out-of-range apart and ignores outflows', () => {
    const m = buildMatrix([
      e({
        id: 'u',
        obligation_id: 'u',
        basis: 'unscheduled',
        expected_on: null,
        contract_due_on: null,
      }),
      e({ id: 'r', obligation_id: 'r', basis: 'outside_range' }),
      e({ id: 'o', obligation_id: 'p', direction: 'out' }),
    ])
    expect(m.months).toEqual([])
    expect(m.rows.get('unscheduled')?.get('clp')?.unscheduled).toBe('100.00')
    expect(m.rows.get('outside')?.get('clp')?.outside).toBe('100.00')
  })
  it('newer source versions replace older ones', () => {
    const m = buildMatrix([
      e({ source_version: 1, amount: '80.00', remaining: '80.00' }),
      e({ source_version: 2, amount: '100.00' }),
    ])
    expect(m.rows.get('2027-01-01')?.get('clp')?.amount).toBe('100.00')
  })
})
