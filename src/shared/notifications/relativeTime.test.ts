import { describe, expect, it } from 'vitest'
import { relativeTime } from './relativeTime'

// 24 Nov 2026, 3 pm in the reader's own time zone.
const NOW = new Date(2026, 10, 24, 15, 0, 0)
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString()
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m, d, h).toISOString()

const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE

describe('relativeTime', () => {
  it('says "just now" for the last minute, and for a time slightly in the future', () => {
    expect(relativeTime(ago(0), NOW)).toBe('just now')
    expect(relativeTime(ago(59 * SECOND), NOW)).toBe('just now')
    expect(relativeTime(ago(-5 * MINUTE), NOW)).toBe('just now')
  })

  it('counts minutes up to an hour', () => {
    expect(relativeTime(ago(MINUTE), NOW)).toBe('1 min ago')
    expect(relativeTime(ago(5 * MINUTE + 20 * SECOND), NOW)).toBe('5 min ago')
    expect(relativeTime(ago(59 * MINUTE + 59 * SECOND), NOW)).toBe('59 min ago')
  })

  it('counts whole hours up to a day', () => {
    expect(relativeTime(ago(HOUR), NOW)).toBe('1 h ago')
    expect(relativeTime(ago(2 * HOUR + 30 * MINUTE), NOW)).toBe('2 h ago')
    expect(relativeTime(ago(23 * HOUR + 59 * MINUTE), NOW)).toBe('23 h ago')
  })

  it('says "yesterday" for the previous calendar day once a full day has passed', () => {
    expect(relativeTime(at(2026, 10, 23, 14), NOW)).toBe('yesterday')
    expect(relativeTime(at(2026, 10, 23, 1), NOW)).toBe('yesterday')
  })

  it('shows the date for anything older', () => {
    expect(relativeTime(at(2026, 10, 12), NOW)).toBe('12 Nov')
    expect(relativeTime(at(2026, 0, 3), NOW)).toBe('3 Jan')
  })

  it('adds the year when it is not this year', () => {
    expect(relativeTime(at(2025, 11, 30), NOW)).toBe('30 Dec 2025')
  })

  it('gives nothing for a date it cannot read', () => {
    expect(relativeTime('not a date', NOW)).toBe('')
  })

  it('uses the current time when none is given', () => {
    expect(relativeTime(new Date().toISOString())).toBe('just now')
  })
})
