import { describe, expect, it } from 'vitest'
import { variancePercent } from './varianceModel'

describe('variance against the forecast', () => {
  it('is a signed percentage of the forecast, to one decimal', () => {
    expect(variancePercent('5252075.00', '-4952075.00')).toBe('−94.2%')
    expect(variancePercent('1000.00', '250.00')).toBe('+25.0%')
    expect(variancePercent('1000.00', '0.00')).toBe('0.0%')
  })
  it('is not defined when nothing was forecast', () => {
    expect(variancePercent('0.00', '125.00')).toBeNull()
  })
})
