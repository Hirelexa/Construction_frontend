import { describe, expect, it } from 'vitest'
import {
  ageOf,
  aosDue,
  costSheet,
  emptyForm,
  firstBadStep,
  normalizeMobile,
  priceInputs,
  validate,
  type BookingForm,
} from './bookingForm'

const base = (over: Partial<BookingForm> = {}): BookingForm => ({
  ...emptyForm('p1'),
  leadId: 'l1',
  unitId: 'u1',
  listPrice: '10000000',
  unitCost: '9500000',
  ...over,
})

describe('cost sheet', () => {
  it('adds parking, then GST on the subtotal, and keeps corpus fund apart', () => {
    const c = costSheet(
      base({
        parking: 'Covered parking',
        parkingAmount: '200000',
        corpusFund: '50000',
        cautionDeposit: '25000',
        amount: '100000',
      }),
    )
    expect(c).toMatchObject({
      unitCost: 9_500_000,
      parking: 200_000,
      subtotal: 9_700_000,
      gst: 485_000,
      grandTotal: 10_185_000,
      corpusFund: 50_000,
      cautionDeposit: 25_000,
      aos: 2_037_000,
      aosBalance: 1_937_000,
    })
  })

  it('ignores a parking amount while there is no parking, and a blank form is all zeros', () => {
    expect(costSheet(base({ parkingAmount: '999' })).parking).toBe(0)
    expect(costSheet(emptyForm('p')).grandTotal).toBe(0)
  })

  it('is sent as a discount and charge lines that add up to the grand total', () => {
    const f = base({ parking: 'Covered parking', parkingAmount: '200000' })
    const { discount, lines } = priceInputs(f)
    expect(discount).toBe('500000.00')
    expect(lines).toEqual([
      { name: 'Car parking (covered parking)', amount: '200000.00' },
      { name: 'GST (5%)', amount: '485000.00' },
    ])
    const server =
      10_000_000 - Number(discount) + lines.reduce((sum, l) => sum + Number(l.amount), 0)
    expect(server).toBe(costSheet(f).grandTotal)
  })

  it('sends no discount or empty charge lines when nothing changed', () => {
    const { discount, lines } = priceInputs(base({ unitCost: '10000000', gstRate: '0' }))
    expect(discount).toBe('0.00')
    expect(lines).toEqual([])
  })
})

describe('rules', () => {
  it('accepts Indian mobiles in common forms and refuses the rest', () => {
    expect(normalizeMobile('+91 98765 43210')).toBe('+919876543210')
    expect(normalizeMobile('09876543210')).toBe('+919876543210')
    expect(normalizeMobile('9876543210')).toBe('+919876543210')
    expect(normalizeMobile('231013858959568')).toBeNull()
    expect(normalizeMobile('1234567890')).toBeNull()
  })

  it('asks for a lead, a unit, a valid applicant and the terms, step by step', () => {
    const blank = validate(emptyForm('p1'))
    expect(Object.keys(blank.lead).sort()).toEqual(['leadId', 'unitId'])
    expect(blank.applicants['a0.fullName']).toBeDefined()
    expect(blank.applicants['a0.mobile']).toBe('Enter a valid mobile number')
    expect(blank.review.accepted).toBeDefined()
    expect(firstBadStep(blank)).toBe(0)

    const ok = base({ accepted: true })
    ok.applicants[0] = { ...ok.applicants[0], fullName: 'Meera Iyer', mobile: '9811122233' }
    expect(firstBadStep(validate(ok))).toBeNull()
  })

  it('refuses a unit cost above the listed price, a booking amount above the total, and bad IDs', () => {
    const f = base({ unitCost: '10000001', amount: '99999999999' })
    f.applicants[0] = {
      ...f.applicants[0],
      fullName: 'A',
      mobile: '9811122233',
      pan: 'ABC',
      aadhaar: '123',
    }
    const e = validate(f)
    expect(e.cost.unitCost).toMatch(/listed price/)
    expect(e.payment.amount).toMatch(/grand total/)
    expect(e.applicants['a0.pan']).toBeDefined()
    expect(e.applicants['a0.aadhaar']).toBeDefined()
  })

  it('only checks the second applicant when it is switched on', () => {
    const f = base()
    f.applicants[1] = { ...f.applicants[1], mobile: '12' }
    expect(Object.keys(validate(f).applicants).some((k) => k.startsWith('a1.'))).toBe(false)
    expect(
      Object.keys(validate({ ...f, second: true }).applicants).some((k) => k.startsWith('a1.')),
    ).toBe(true)
  })
})

describe('dates', () => {
  it('puts the AOS due date 15 days after the booking date', () => {
    expect(aosDue('2026-11-23')).toBe('8/12/2026')
    expect(aosDue('2026-12-20')).toBe('4/1/2027')
  })

  it('works out the age from the date of birth', () => {
    const now = new Date('2026-11-23T00:00:00Z')
    expect(ageOf('2000-11-23', now)).toBe('26')
    expect(ageOf('2000-11-24', now)).toBe('25')
    expect(ageOf('', now)).toBe('')
    expect(ageOf('2030-01-01', now)).toBe('')
  })
})
