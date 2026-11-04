import { describe, expect, it } from 'vitest'
import { cn } from './cn'

const isOn = [1].length > 0
const isOff = !isOn

describe('cn', () => {
  it('joins class names', () => {
    expect(cn('a', 'b')).toBe('a b')
  })
  it('ignores falsy values', () => {
    expect(cn('a', false, null, undefined, '', 'b')).toBe('a b')
  })
  it('supports conditional classes', () => {
    expect(cn('a', isOn && 'b', isOff && 'c')).toBe('a b')
  })
})
