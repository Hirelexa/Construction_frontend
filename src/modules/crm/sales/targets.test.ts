import { describe, expect, it } from 'vitest'
import { cellKey, changes, draftFrom, draftProblems, monthLabel, thisMonth } from './targets'

describe('sales target grid', () => {
  const saved = draftFrom([
    { tower_id: 'a', month: '2026-12', target_units: 3, avg_price: '8000.00' },
  ])

  it('sends only changed cells, and an emptied cell clears its target', () => {
    const now = { ...saved, [cellKey('b', '2027-01')]: { units: '5', price: '' } }
    expect(changes(saved, now)).toEqual([
      { tower_id: 'b', month: '2027-01', target_units: 5, avg_price: null },
    ])
    const cleared = { [cellKey('a', '2026-12')]: { units: '', price: '' } }
    expect(changes(saved, cleared)).toEqual([
      { tower_id: 'a', month: '2026-12', target_units: 0, avg_price: null },
    ])
    expect(changes(saved, saved)).toEqual([])
  })

  it('flags what the server would refuse, and names months', () => {
    expect(draftProblems({ [cellKey('a', '2026-12')]: { units: '-1', price: 'x' } })).toEqual([
      'a|2026-12',
    ])
    expect(monthLabel('2026-12')).toMatch(/Dec/)
    expect(thisMonth(new Date(2026, 0, 15))).toBe('2026-01')
  })
})
