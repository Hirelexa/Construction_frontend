import { describe, expect, it } from 'vitest'
import {
  parsePropertyTypes,
  parseTimeline,
  parseYesNo,
  sortTypes,
  timelineLabel,
  timelineOf,
} from './leadPreferences'

describe('property types in an import cell', () => {
  it.each([
    ['3BHK', ['3 BHK']],
    ['3 bhk', ['3 BHK']],
    ['2/3 BHK', ['2 BHK', '3 BHK']],
    ['2 & 3 BHK', ['2 BHK', '3 BHK']],
    ['3 BHK, 2 BHK, 3bhk', ['2 BHK', '3 BHK']],
    ['2 or 3 bhk flat', ['2 BHK', '3 BHK']],
    ['villa', ['Villa']],
    ['Villa / Plot', ['Villa', 'Plot']],
    ['5+ BHK', ['5+ BHK']],
    ['6 BHK', ['5+ BHK']],
    ['Commercial', ['Commercial']],
    ['', []],
  ])('reads %j', (cell, types) => {
    expect(parsePropertyTypes(cell)).toEqual(types)
  })

  it.each(['penthouse', '3 BHK villa', '0 BHK', '2.5 BHK'])('cannot read %j', (cell) => {
    expect(parsePropertyTypes(cell)).toBeUndefined()
  })

  it('keeps each type once, in the usual order', () => {
    expect(sortTypes(['Villa', '3 BHK', '1 BHK', 'Villa'])).toEqual(['1 BHK', '3 BHK', 'Villa'])
  })
})

describe('a purchase timeline in an import cell', () => {
  it.each([
    ['immediately', 'immediate'],
    ['ASAP', 'immediate'],
    ['1 month', '30_days'],
    ['2 weeks', '30_days'],
    ['Within 30 days', '30_days'],
    ['3 months', '90_days'],
    ['within 90 days', '90_days'],
    ['in a month', '30_days'],
    ['6 months', '6_months'],
    ['6_months', '6_months'],
    ['1 year', 'later'],
    ['later', 'later'],
    ['Later / just looking', 'later'],
    ['', null],
  ])('reads %j', (cell, code) => {
    expect(parseTimeline(cell)).toBe(code)
  })

  it.each(['soon-ish', 'few months', 'next week maybe'])('cannot read %j', (cell) => {
    expect(parseTimeline(cell)).toBeUndefined()
  })

  it('names each timeline and finds it by its name', () => {
    expect(timelineLabel('90_days')).toBe('Within 90 days')
    expect(timelineOf('Within 90 days')).toBe('90_days')
    expect(timelineLabel(undefined)).toBe('')
    expect(timelineOf('')).toBeUndefined()
  })
})

describe('a yes/no cell', () => {
  it.each([
    ['yes', true],
    ['Y', true],
    ['TRUE', true],
    ['no', false],
    ['n', false],
    ['', null],
  ])('reads %j', (cell, value) => {
    expect(parseYesNo(cell)).toBe(value)
  })

  it('cannot read anything else', () => {
    expect(parseYesNo('Dubai')).toBeUndefined()
  })
})
