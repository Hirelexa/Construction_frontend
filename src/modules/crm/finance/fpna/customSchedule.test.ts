import { describe, expect, it } from 'vitest'
import { blankRow, problemsWith, toInstalments, type CustomRow } from './customSchedule'

const row = (
  due_on: string,
  principal: string,
  interest = '0.00',
  extra: Partial<CustomRow> = {},
): CustomRow => ({
  ...blankRow(),
  due_on,
  principal,
  interest,
  ...extra,
})

describe('custom repayment schedule', () => {
  it('chains opening to the previous closing and derives closing and total due in paise', () => {
    const r = toInstalments(
      [
        row('2027-05-01', '30000.00', '1000.00'),
        row('2027-08-01', '90000.00', '800.00', { fees: '10.50' }),
      ],
      '120000.00',
    )!
    expect(r[0]).toMatchObject({
      sequence: 1,
      opening: '120000.00',
      closing: '90000.00',
      due: '31000.00',
    })
    expect(r[1]).toMatchObject({ opening: '90000.00', closing: '0.00', due: '90810.50' })
  })
  it('adds capitalized interest to the principal during a moratorium row', () => {
    const r = toInstalments(
      [
        row('2027-05-01', '0.00', '0.00', { capitalized: '1200.00' }),
        row('2027-06-01', '121200.00'),
      ],
      '120000.00',
    )!
    expect(r[0].closing).toBe('121200.00')
    expect(r[1].closing).toBe('0.00')
  })
  it('accepts a schedule that ends at zero and says nothing is wrong', () => {
    expect(problemsWith([row('2027-05-01', '120000.00')], '120000.00')).toEqual([])
  })
  it('says when it ends with principal outstanding, repays too much, or dates go backwards', () => {
    expect(problemsWith([row('2027-05-01', '100000.00')], '120000.00').join()).toMatch(
      /20000\.00 still outstanding/,
    )
    expect(problemsWith([row('2027-05-01', '130000.00')], '120000.00').join()).toMatch(
      /repays more than is outstanding/,
    )
    expect(
      problemsWith(
        [row('2027-06-01', '60000.00'), row('2027-05-01', '60000.00')],
        '120000.00',
      ).join(),
    ).toMatch(/must fall after row 1/)
  })
  it('does not build rows from an unusable amount', () => {
    expect(toInstalments([row('2027-05-01', '12.345')], '100.00')).toBeNull()
    expect(problemsWith([], '100.00')).toEqual(['Add at least one instalment.'])
  })
})
