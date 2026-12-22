import { describe, expect, it } from 'vitest'
import { buildMove, net, type Cell } from './moveModel'

const MONTHS = [
  '2027-04-01',
  '2027-05-01',
  '2027-06-01',
  '2027-07-01',
  '2027-08-01',
  '2027-09-01',
  '2027-10-01',
  '2027-11-01',
  '2027-12-01',
  '2028-01-01',
  '2028-02-01',
  '2028-03-01',
]
const apr: Cell = { plan_id: 'p', line_key: 'mkt', month: MONTHS[0], transferable: '200000.00' }
const mar: Cell = { plan_id: 'p', line_key: 'mkt', month: MONTHS[11], transferable: '200000.00' }

describe('movement legs', () => {
  it('F04: ₹2 lakh carried from April to May is -2,00,000 and +2,00,000, net zero', () => {
    const b = buildMove('carry_next', apr, '200000', [], MONTHS, 4)
    expect(b.problems).toEqual([])
    expect(b.legs.map((l) => [l.month, l.delta])).toEqual([
      [MONTHS[0], '-200000.00'],
      [MONTHS[1], '200000.00'],
    ])
    expect(b.legs.every((l) => l.expected_version === 4)).toBe(true)
    expect(net(b)).toBe('0.00')
  })
  it('F05: ₹2 lakh spread over the 11 later months is ten ₹18,181.82 and a last ₹18,181.80', () => {
    const b = buildMove('spread', apr, '200000.00', [], MONTHS, 1)
    const gives = b.legs.slice(1).map((l) => l.delta)
    expect(gives).toHaveLength(11)
    expect(gives.slice(0, 10).every((x) => x === '18181.82')).toBe(true)
    expect(gives[10]).toBe('18181.80')
    expect(net(b)).toBe('0.00')
  })
  it('F06: ₹1.5 lakh to construction and ₹0.5 lakh to sales balance; a wrong split is refused', () => {
    const c: Cell = {
      plan_id: 'p',
      line_key: 'construction',
      month: MONTHS[0],
      transferable: '0.00',
    }
    const s: Cell = { plan_id: 'p', line_key: 'sales', month: MONTHS[0], transferable: '0.00' }
    const ok = buildMove(
      'transfer',
      apr,
      '200000',
      [
        { cell: c, amount: '150000' },
        { cell: s, amount: '50000' },
      ],
      MONTHS,
      2,
    )
    expect(ok.problems).toEqual([])
    expect(net(ok)).toBe('0.00')
    const bad = buildMove(
      'transfer',
      apr,
      '200000',
      [
        { cell: c, amount: '150000' },
        { cell: s, amount: '40000' },
      ],
      MONTHS,
      2,
    )
    expect(bad.problems[0]).toMatch(/add up to exactly/)
    expect(bad.legs).toEqual([])
  })
  it('F07: a March carry has no next month and is not silently moved into next year; reserve and lapse keep the books', () => {
    expect(buildMove('carry_next', mar, '1000', [], MONTHS, 1).problems[0]).toMatch(
      /next fiscal year|next month/,
    )
    const r = buildMove('reserve', apr, '100000', [], MONTHS, 1)
    expect(r.reserve_delta).toBe('100000.00')
    expect(net(r)).toBe('0.00')
    const l = buildMove('lapse', apr, '100000', [], MONTHS, 1)
    expect(l.authority_delta).toBe('-100000.00')
    expect(net(l)).toBe('0.00')
  })
  it('only a supplement adds authority, and nothing can leave more than is transferable', () => {
    const sup = buildMove('supplement', null, '50000', [{ cell: apr, amount: '' }], MONTHS, 1)
    expect(sup.authority_delta).toBe('50000.00')
    expect(net(sup)).toBe('0.00')
    expect(buildMove('carry_next', apr, '300000', [], MONTHS, 1).problems[0]).toMatch(
      /Only 200000.00 is transferable/,
    )
  })
})
