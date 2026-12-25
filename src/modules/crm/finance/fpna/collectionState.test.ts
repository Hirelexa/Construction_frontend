import { describe, expect, it } from 'vitest'
import type { rc4 } from '@shared/api/planning'
import { collectionLabel, collectionState } from './collectionState'

const entry = (over: Partial<rc4.Rc4Cash>): rc4.Rc4Cash =>
  ({
    id: 'c',
    source: {
      module: 'finance',
      entity_type: 'invoice',
      entity_id: 'i',
      project_id: 'p',
      version: 1,
      reference: 'INV/1: unpaid',
    },
    obligation_key: 'k',
    direction: 'in',
    class: 'operating',
    stage: 'invoiced',
    amount: '1000000.00',
    currency: 'INR',
    due_on: '2026-12-01',
    cleared_on: null,
    remaining: '1000000.00',
    forecast_on: null,
    ...over,
  }) as rc4.Rc4Cash

describe('customer receipt states', () => {
  it('calls a raised demand past its due date overdue, with the days', () => {
    const s = collectionState(entry({}), '2026-12-23')
    expect(s).toEqual({ kind: 'overdue', days: 22 })
    expect(collectionLabel(s)).toBe('Overdue by 22 days')
  })
  it('keeps a demand that is not yet due as outstanding', () => {
    expect(collectionState(entry({ due_on: '2027-01-22' }), '2026-12-23')).toEqual({
      kind: 'outstanding',
    })
  })
  it('never calls an unbilled projection overdue, even when its date has passed', () => {
    const e = entry({
      stage: 'invoiced',
      due_on: '2026-06-01',
      source: {
        ...entry({}).source,
        entity_type: 'booking_milestone',
        reference: 'scheduled stage not yet billed',
      },
    })
    expect(collectionState(e, '2026-12-23')).toEqual({ kind: 'unbilled' })
  })
  it('separates a receipt recorded but not yet seen by the bank from a cleared one', () => {
    expect(collectionState(entry({ stage: 'recorded' }), '2026-12-23')).toEqual({
      kind: 'pending-bank',
    })
    expect(collectionState(entry({ stage: 'cleared', remaining: '0.00' }), '2026-12-23')).toEqual({
      kind: 'cleared',
    })
  })
})
