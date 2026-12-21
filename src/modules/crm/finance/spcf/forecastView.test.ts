import { describe, expect, it } from 'vitest'
import type { Period } from '@shared/api/planning'
import { cellOf, firstBreach, hasMissing, peakGap, readFilters, writeFilters } from './forecastView'

const p = (over: Partial<Period>): Period =>
  ({
    start: '2026-11-01',
    end: '2026-12-01',
    opening: '0.00',
    booking: '0.00',
    aos: '0.00',
    clp: '0.00',
    other_receipts: '0.00',
    financing_in: '0.00',
    total_in: '0.00',
    total_out: '0.00',
    net: '0.00',
    closing: '0.00',
    restricted: '0.00',
    available: '0.00',
    reserve: '0.00',
    gap: '0.00',
    issues: [],
    ...over,
  }) as Period

describe('forecast view helpers', () => {
  it('keeps missing, zero and negative distinct', () => {
    expect(cellOf(null).kind).toBe('missing')
    expect(cellOf('0.00').kind).toBe('zero')
    expect(cellOf('-5.00').kind).toBe('negative')
    expect(cellOf('5.00').kind).toBe('value')
  })
  it('finds the first breach and the peak gap', () => {
    const periods = [
      p({ start: 'a' }),
      p({ start: 'b', gap: '20.00' }),
      p({ start: 'c', gap: '50.00' }),
      p({ start: 'd', gap: '10.00' }),
    ]
    expect(firstBreach(periods)?.start).toBe('b')
    expect(peakGap(periods)).toMatchObject({ gap: '50.00' })
    expect(peakGap([p({})])).toBeNull()
  })
  it('does not treat an unknown gap as a breach, and reports missing figures', () => {
    expect(firstBreach([p({ gap: null, available: null })])).toBeNull()
    expect(hasMissing([p({ closing: null })])).toBe(true)
    expect(hasMissing([p({})])).toBe(false)
  })
  it('round-trips nonsensitive URL filters', () => {
    const next = writeFilters(new URLSearchParams('x=1'), {
      scenario: 's1',
      grain: 'week',
      from: '',
      to: '2027-01-01',
    })
    expect(next.get('x')).toBe('1')
    expect(readFilters(next)).toMatchObject({
      scenario: 's1',
      grain: 'week',
      to: '2027-01-01',
      from: '',
    })
  })
})
