import { describe, expect, it } from 'vitest'
import type { BookingDraft } from './api'
import {
  ageOf,
  aosDue,
  applicantFor,
  bookingRequest,
  costSheet,
  draftPayload,
  emptyForm,
  firstBadStep,
  normalizeMobile,
  readDraft,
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
        parking: 'Back to back',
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
    expect(validate(ok).applicants['a0.pan']).toBe('PAN is mandatory')
    ok.applicants[0] = { ...ok.applicants[0], pan: 'ABCDE1234F' }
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

  it('needs a mobile number or an email for a second applicant, as the server makes no customer without one', () => {
    const second = (over: Partial<BookingForm['applicants'][1]>) => {
      const f = { ...base(), second: true }
      f.applicants[0] = { ...f.applicants[0], fullName: 'Meera Iyer', mobile: '9811122233' }
      f.applicants[1] = { ...f.applicants[1], fullName: 'Karan Iyer', ...over }
      return validate(f).applicants
    }
    expect(second({})['a1.mobile']).toBe('Enter a mobile number or an email')
    expect(second({ email: 'karan@example.com' })['a1.mobile']).toBeUndefined()
    expect(second({ mobile: '9811122244' })['a1.mobile']).toBeUndefined()
    expect(second({ customerId: 'c7' })['a1.mobile']).toBeUndefined() // an existing customer
    expect(second({ mobile: '12' })['a1.mobile']).toBe('Enter a valid mobile number')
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

/** A form that is complete: every field the request maps is filled. */
const full = (over: Partial<BookingForm> = {}): BookingForm => {
  const f = base({
    bookedOn: '2026-11-20',
    second: true,
    parking: 'Back to back',
    slots: '2',
    parkingAmount: '200000',
    gstRate: '5',
    corpusFund: '50000',
    cautionDeposit: '25000',
    amount: '100000',
    mode: 'CHEQUE',
    chequeNo: '123456',
    bank: 'HDFC Bank',
    paymentDate: '2026-11-19',
    accepted: true,
    signatures: ['applicant_1', 'sales'],
    notes: ' Wants an east view ',
    ...over,
  })
  f.applicants[0] = {
    ...f.applicants[0],
    salutation: 'Ms',
    fullName: ' Meera Iyer ',
    dob: '1990-05-01',
    relation: 'Daughter of',
    relativeName: 'Ravi Iyer',
    pan: 'abcde1234f',
    aadhaar: '123456789012',
    mobile: '98111 22233',
    email: 'meera@example.com',
    landmark: 'Near the park',
    address: '12 MG Road',
    city: 'Pune',
    state: 'MH',
    postalCode: '411001',
  }
  f.applicants[1] = {
    ...f.applicants[1],
    fullName: 'Karan Iyer',
    relation: 'Husband of',
    mobile: '98111 22244',
  }
  return f
}

describe('the booking request', () => {
  it('is one body with the applicants, cost, payment and terms mapped to the API', () => {
    const body = bookingRequest(full())
    expect(body).toEqual({
      unit_id: 'u1',
      lead_id: 'l1',
      booked_on: '2026-11-20',
      applicants: [
        {
          full_name: 'Meera Iyer',
          salutation: 'Ms',
          relation_type: 'daughter_of',
          relative_name: 'Ravi Iyer',
          date_of_birth: '1990-05-01',
          pan: 'ABCDE1234F',
          aadhaar_last4: '9012',
          phone: '+919811122233',
          email: 'meera@example.com',
          address_line: '12 MG Road',
          landmark: 'Near the park',
          city: 'Pune',
          state: 'MH',
          postal_code: '411001',
        },
        { full_name: 'Karan Iyer', relation_type: 'husband_of', phone: '+919811122244' },
      ],
      cost: {
        unit_cost: '9500000.00',
        gst_rate: '5.00',
        parking: { type: 'back_to_back', level: 'B1', slots: 2, amount: '200000.00' },
        corpus_fund: '50000.00',
        caution_deposit: '25000.00',
      },
      payment: {
        amount: '100000.00',
        mode: 'cheque',
        reference: '123456',
        instrument_date: '2026-11-19',
        received_on: '2026-11-19',
        drawee_bank: 'HDFC Bank',
      },
      terms: {
        accepted: true,
        signed: true,
        signatures: ['applicant_1', 'sales'],
        notes: 'Wants an east view',
      },
    })
    const text = JSON.stringify(body)
    // The full Aadhaar number never leaves the form, and the server works out the price.
    expect(text).not.toContain('123456789012')
    expect(text).not.toMatch(/discount|charge_lines|token_amount/)
  })

  it('leaves out the second applicant while it is switched off, and maps the other modes', () => {
    expect(bookingRequest(full({ second: false })).applicants).toHaveLength(1)
    const mode = (m: string) => bookingRequest(full({ mode: m })).payment
    expect(mode('NEFT / RTGS')).toEqual({
      amount: '100000.00',
      mode: 'bank_transfer',
      reference: '123456',
      received_on: '2026-11-19',
      drawee_bank: 'HDFC Bank',
    })
    expect(mode('UPI')?.mode).toBe('upi')
    expect(mode('DEMAND DRAFT')).toMatchObject({
      mode: 'demand_draft',
      instrument_date: '2026-11-19',
    })
    // Cash has no reference, bank or instrument date, even if they were typed before switching.
    expect(mode('CASH')).toEqual({ amount: '100000.00', mode: 'cash', received_on: '2026-11-19' })
    expect(bookingRequest(full({ parking: 'Side by side' })).cost?.parking?.type).toBe(
      'side_by_side',
    )
    expect(bookingRequest(full({ parking: 'No parking' })).cost?.parking).toBeUndefined()
  })

  it('sends only the id of an existing customer, never the details', () => {
    const f = full()
    f.applicants[0] = { ...f.applicants[0], customerId: 'c7' }
    expect(bookingRequest(f).applicants?.[0]).toEqual({
      full_name: 'Meera Iyer',
      customer_id: 'c7',
    })
  })

  it('has no payment without an amount, and sends the amount as the token without finance:payments', () => {
    expect(bookingRequest(full({ amount: '' })).payment).toBeUndefined()
    expect(bookingRequest(full({ amount: '' })).token_amount).toBeUndefined()
    const noPay = bookingRequest(full(), { applicants: true, payments: false })
    expect(noPay.payment).toBeUndefined()
    expect(noPay.token_amount).toBe('100000.00')
  })

  it('has no applicants or deposits without owners:edit', () => {
    const body = bookingRequest(full(), { applicants: false, payments: true })
    expect(body.applicants).toBeUndefined()
    expect(body.cost).toEqual({
      unit_cost: '9500000.00',
      gst_rate: '5.00',
      parking: { type: 'back_to_back', level: 'B1', slots: 2, amount: '200000.00' },
    })
    expect(body.payment).toBeDefined()
  })

  it('works out which applicant a matching customer belongs to', () => {
    const f = full()
    const match = (phone: string | null, email: string | null) => ({
      customer_id: 'c1',
      full_name: 'X',
      phone,
      email,
      kyc_status: 'pending' as const,
      matched_on: [],
    })
    f.applicants[1] = { ...f.applicants[1], mobile: '9000000001', email: 'KARAN@example.com' }
    expect(applicantFor(f, match('+919811122233', null))).toBe(0)
    expect(applicantFor(f, match(null, 'karan@example.com'))).toBe(1)
    expect(applicantFor(f, match('+910000000000', null))).toBe(0) // none matches: the first free one
    f.applicants[0] = { ...f.applicants[0], customerId: 'c9' }
    expect(applicantFor(f, match('+919811122233', null))).toBe(1)
    expect(applicantFor({ ...f, second: false }, match('+919811122233', null))).toBeNull()
  })
})

describe('the printed form', () => {
  it('sells parking by basement level and bay type, and needs the level', () => {
    const body = bookingRequest(full({ parking: 'Side by side', parkingLevel: 'B2' }))
    expect(body.cost?.parking).toMatchObject({ type: 'side_by_side', level: 'B2' })
    expect(validate(full({ parking: 'Back to back', parkingLevel: '' })).cost.parkingLevel).toBe(
      'Choose B1 or B2',
    )
  })

  it("counts Applicant 2's signature only with a second applicant", () => {
    const signatures: BookingForm['signatures'] = ['applicant_1', 'applicant_2', 'finance']
    expect(bookingRequest(full({ signatures })).terms?.signatures).toEqual(signatures)
    const alone = bookingRequest(full({ signatures, second: false })).terms
    expect(alone?.signatures).toEqual(['applicant_1', 'finance'])
    expect(alone?.signed).toBe(true)
  })
})

describe('payment rules', () => {
  const payment = (over: Partial<BookingForm>, can = { applicants: true, payments: true }) =>
    validate(full(over), can).payment

  it('needs a reference unless the mode is cash, with a message that names it', () => {
    expect(payment({ chequeNo: '' }).chequeNo).toBe('Enter the cheque number')
    expect(payment({ mode: 'DEMAND DRAFT', chequeNo: ' ' }).chequeNo).toBe(
      'Enter the demand draft number',
    )
    expect(payment({ mode: 'UPI', chequeNo: '' }).chequeNo).toMatch(/UTR or transaction id/)
    expect(payment({ mode: 'NEFT / RTGS', chequeNo: '' }).chequeNo).toBeDefined()
    expect(payment({ mode: 'CASH', chequeNo: '' }).chequeNo).toBeUndefined()
    expect(payment({ chequeNo: '123456' })).toEqual({})
  })

  it('needs the date on a cheque or draft (and a date for any receipt)', () => {
    expect(payment({ paymentDate: '' }).paymentDate).toBe('Enter the date on the cheque')
    expect(payment({ mode: 'DEMAND DRAFT', paymentDate: '' }).paymentDate).toBe(
      'Enter the date on the demand draft',
    )
    expect(payment({ mode: 'CASH', paymentDate: '' }).paymentDate).toBe('Enter the payment date')
  })

  it('asks for nothing about a payment that is not made', () => {
    expect(payment({ amount: '', chequeNo: '', paymentDate: '' })).toEqual({})
    const noPay = { applicants: true, payments: false }
    expect(payment({ chequeNo: '', paymentDate: '' }, noPay)).toEqual({})
  })

  it('does not check the applicants or the deposits without owners:edit', () => {
    const f = full({ corpusFund: 'abc' })
    f.applicants[0] = { ...f.applicants[0], fullName: '', mobile: '1' }
    const e = validate(f, { applicants: false, payments: true })
    expect(e.applicants).toEqual({})
    expect(e.cost.corpusFund).toBeUndefined()
    expect(validate(f).applicants['a0.fullName']).toBeDefined()
    expect(validate(f).cost.corpusFund).toBeDefined()
  })

  it('wants parking slots between 1 and 20 and a GST rate with at most two decimals', () => {
    expect(validate(full({ slots: '0' })).cost.slots).toBeDefined()
    expect(validate(full({ slots: '21' })).cost.slots).toBeDefined()
    expect(validate(full({ slots: '2' })).cost.slots).toBeUndefined()
    expect(validate(full({ gstRate: '5.123' })).cost.gstRate).toBeDefined()
    expect(validate(full({ gstRate: '12.5' })).cost.gstRate).toBeUndefined()
  })
})

describe('drafts', () => {
  const saved = (
    form: Record<string, unknown>,
    over: Partial<BookingDraft> = {},
  ): BookingDraft => ({
    lead_id: 'l1',
    unit_id: 'u1',
    form,
    unit_held: true,
    hold_expires_at: null,
    updated_at: '2026-11-23T10:00:00Z',
    ...over,
  })
  const lead = {
    id: 'l1',
    lead_number: 'L-1',
    first_name: 'M',
    last_name: 'I',
    phone: null,
    email: null,
  }
  const unit = {
    id: 'u1',
    number: 'A-1',
    tower_name: 'A',
    unit_type_name: '2 BHK',
    floor: 1,
    saleable_area: '1',
    carpet_area: '1',
    price: '1',
  }

  it('never carries a PAN or an Aadhaar number', () => {
    const text = JSON.stringify(draftPayload(full(), null, null))
    expect(text).not.toMatch(/ABCDE1234F/i)
    expect(text).not.toContain('123456789012')
    expect(text).not.toMatch(/"pan"|"aadhaar"/)
    expect(text).toContain('Meera Iyer')
  })

  it('comes back as the same form, without PAN and Aadhaar, with the lead and unit rows', () => {
    const f = full()
    f.applicants[1] = { ...f.applicants[1], customerId: 'c3' }
    const back = readDraft(saved(draftPayload(f, lead, unit)), 'p1')
    expect(back.lead).toEqual(lead)
    expect(back.unit).toEqual(unit)
    expect(back.form.applicants[1].customerId).toBe('c3')
    expect(back.form).toEqual({
      ...f,
      applicants: [{ ...f.applicants[0], pan: '', aadhaar: '' }, f.applicants[1]],
    })
  })

  it('takes the lead and unit from the draft itself and ignores rows that do not match', () => {
    const payload = draftPayload(full(), { ...lead, id: 'other' }, unit)
    const back = readDraft(saved(payload, { lead_id: 'l1' }), 'p1')
    expect(back.lead).toBeNull()
    expect(back.unit).toEqual(unit)
    expect(back.form.leadId).toBe('l1')
  })

  it('falls back to a blank form that keeps the lead and unit when the shape is not known', () => {
    const back = readDraft(saved({ steps: 3 }), 'p1')
    expect(back.form).toEqual({ ...emptyForm('p1'), leadId: 'l1', unitId: 'u1' })
    const stale = { ...draftPayload(full(), lead, unit) }
    stale.fields = { ...full(), mode: 'BARTER', parking: 'Roof', amount: 5 }
    const odd = readDraft(saved(stale), 'p1')
    expect(odd.form.mode).toBe('CHEQUE')
    expect(odd.form.parking).toBe('No parking')
    expect(odd.form.amount).toBe('')
  })
})

describe('a parking package from the project price list', () => {
  const packaged = (over: Partial<BookingForm> = {}) =>
    base({
      parking: 'Package',
      parkingOptionId: 'opt-1',
      parkingAmount: '300000.00',
      slots: '2',
      ...over,
    })

  it('adds the package price to the cost sheet', () => {
    expect(costSheet(packaged()).parking).toBe(300_000)
  })

  it('sends the package id and never an amount or a bay type', () => {
    const cost = bookingRequest(packaged()).cost
    expect(cost?.parking_option_id).toBe('opt-1')
    expect(cost?.parking).toBeUndefined()
  })

  it('needs a chosen package, not a typed amount', () => {
    expect(validate(packaged()).cost.parkingAmount).toBeUndefined()
    expect(validate(packaged({ parkingOptionId: '', parkingAmount: '' })).cost.parkingAmount).toBe(
      'Choose a parking package',
    )
  })

  it('keeps a package through a saved draft', () => {
    const back = readDraft(
      { form: draftPayload(packaged(), null, null), lead_id: 'l1', unit_id: 'u1' } as BookingDraft,
      'p1',
    )
    expect(back.form.parking).toBe('Package')
    expect(back.form.parkingOptionId).toBe('opt-1')
  })
})
