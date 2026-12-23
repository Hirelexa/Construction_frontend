import { describe, expect, it } from 'vitest'
import { entityName, maskIds, prose, subjectText, valueText } from './humanize'

describe('humanize', () => {
  it('names internal record types the way a person would', () => {
    expect(entityName('fpna_plan')).toBe('Budget')
    expect(entityName('fpna_adjustment')).toBe('Budget movement')
    expect(entityName('invoice')).toBe('Invoice')
    expect(entityName('fpna_something_new')).toBe('Something new')
  })
  it('shortens identifiers inside a sentence and formats amounts in the Indian system', () => {
    expect(maskIds('Bank match f5a46e94-87ff-44ad-9e5b-ae994125a890 done')).toBe(
      'Bank match #f5a46e94 done',
    )
    expect(valueText('78000000.00')).toBe('₹7,80,00,000')
    expect(valueText('-5.50')).toContain('5.50')
    expect(valueText(null)).toBe('—')
    expect(valueText('approved')).toBe('approved')
  })
  it('makes server sentences readable without changing their words', () => {
    expect(prose('900000.00 of 2026-04 was neither spent nor committed.')).toBe(
      '₹9,00,000 of Apr 2026 was neither spent nor committed.',
    )
    expect(prose('Difference 350000.00.')).toBe('Difference ₹3,50,000.')
    expect(prose('Version 2 of request 5f1a2b3c-4d5e-4f60-8a7b-9c0d1e2f3a4b')).toBe(
      'Version 2 of request #5f1a2b3c',
    )
    expect(prose('Ref 12345.5 and 7 units')).toBe('Ref 12345.5 and 7 units')
  })
  it('reads an approval subject once, without codes', () => {
    expect(subjectText('fpna_plan', 'Budget Marketing FY2027')).toBe('Budget Marketing FY2027')
    expect(subjectText('fpna_adjustment', 'Budget movement: carry_next')).toBe(
      'Budget movement: carry next',
    )
    expect(subjectText('fpna_closure', 'Close 2026-10')).toBe('Month close · Close Oct 2026')
  })
})
