import { describe, expect, it } from 'vitest'
import { parkingSummary, soldParking } from './parkingSummary'

describe('what a flat was sold for parking', () => {
  it('says nothing when no parking was sold', () => {
    expect(soldParking({})).toBe('')
    expect(parkingSummary({})).toEqual({ state: 'none', headline: '—', detail: '' })
  })

  it('describes a package by its levels and bays', () => {
    expect(soldParking({ type: 'package', level: 'B1+B2', bays: 2 })).toBe(
      'B1 + B2 package · 2 bays',
    )
  })

  it('describes a bay type with its level, count and size', () => {
    expect(soldParking({ type: 'covered', level: 'B1', bays: 1, size: '9 x 18 ft' })).toBe(
      'Covered · B1 · 1 bay · 9 x 18 ft',
    )
    expect(soldParking({ type: 'side_by_side', bays: 2 })).toBe('Side by side · 2 bays')
  })
})

describe('the parking of a booked flat', () => {
  it('shows the bays when they are allotted', () => {
    const s = parkingSummary({
      type: 'package',
      level: 'B1',
      bays: 2,
      allotted: ['Basement B1 #12', 'Basement B1 #13'],
    })
    expect(s.state).toBe('allotted')
    expect(s.headline).toBe('Basement B1 #12, Basement B1 #13')
    expect(s.detail).toBe('B1 package · 2 bays')
  })

  it('does not call it "no parking" when it is sold but no bay is allotted yet', () => {
    const s = parkingSummary({ type: 'covered', level: 'B1', bays: 2 })
    expect(s.state).toBe('pending')
    expect(s.headline).toBe('Bays not allotted yet')
    expect(s.detail).toBe('Covered · B1 · 2 bays')
  })

  it('says how many of the bays sold are allotted', () => {
    const s = parkingSummary({ type: 'open', bays: 2, allotted: ['Basement B1 #4'] })
    expect(s.state).toBe('partial')
    expect(s.detail).toBe('Open · 2 bays · 1 of 2 allotted')
  })

  it('shows bays picked one by one, which have no entitlement on the booking', () => {
    const s = parkingSummary({ allotted: ['Basement B2 #7'] })
    expect(s).toEqual({ state: 'allotted', headline: 'Basement B2 #7', detail: '' })
  })
})
