import { describe, expect, it } from 'vitest'
import type { rc4 } from '@shared/api/planning'
import { alignForecasts, financingTotal } from './compareForecasts'

const p = (
  start: string,
  end: string,
  collected: string,
  closing: string | null,
  fin = '0.00',
): rc4.Rc4Period => ({
  start,
  end,
  opening: '0.00',
  collected,
  other_in: '0.00',
  financing_in: fin,
  operating_out: '0.00',
  investing_out: '0.00',
  principal: '0.00',
  interest: '0.00',
  fees: '0.00',
  closing,
  restricted: '0.00',
  available: closing,
  gap: '0.00',
})
const f = (periods: rc4.Rc4Period[]) => ({ periods }) as unknown as rc4.Rc4Forecast

describe('forecast comparison', () => {
  it('F16: a delayed collection shifts receipts between matched months and changes only the alternative', () => {
    const base = f([
      p('2027-04-01', '2027-05-01', '100.00', '100.00'),
      p('2027-05-01', '2027-06-01', '0.00', '100.00'),
    ])
    const alt = f([
      p('2027-04-01', '2027-05-01', '0.00', '0.00'),
      p('2027-05-01', '2027-06-01', '100.00', '100.00'),
    ])
    const { aligned, unmatched } = alignForecasts(base, alt)
    expect(unmatched).toEqual([])
    expect(aligned.map((a) => a.collected)).toEqual(['-100.00', '100.00'])
    expect(aligned.map((a) => a.closing)).toEqual(['-100.00', '0.00'])
    expect(base.periods[0].collected).toBe('100.00') // base untouched
  })
  it('compares only matching periods and reports the rest, never padding with zero', () => {
    const { aligned, unmatched } = alignForecasts(
      f([p('2027-04-01', '2027-05-01', '1.00', '1.00')]),
      f([p('2027-04-01', '2027-04-08', '1.00', '1.00')]),
    )
    expect(aligned).toEqual([])
    expect(unmatched).toEqual(['2027-04-01'])
  })
  it('an unknown closing makes the delta unknown', () => {
    const { aligned } = alignForecasts(
      f([p('2027-04-01', '2027-05-01', '1.00', null)]),
      f([p('2027-04-01', '2027-05-01', '1.00', '5.00')]),
    )
    expect(aligned[0].closing).toBeNull()
  })
  it('totals new funding', () => {
    expect(
      financingTotal(
        f([p('a', 'b', '0.00', '0.00', '50.00'), p('c', 'd', '0.00', '0.00', '25.50')]),
      ),
    ).toBe('75.50')
  })
})
