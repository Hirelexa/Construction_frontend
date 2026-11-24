import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Highlight from './Highlight'
import { splitMatches } from './splitMatches'

describe('splitMatches', () => {
  it('marks the matching part and keeps the rest', () => {
    expect(splitMatches('Priya Sharma', 'sharma')).toEqual([
      { text: 'Priya ', match: false },
      { text: 'Sharma', match: true },
    ])
  })

  it('ignores case and keeps the casing of the text', () => {
    expect(splitMatches('INV/2026-27/0001', 'inv')).toEqual([
      { text: 'INV', match: true },
      { text: '/2026-27/0001', match: false },
    ])
  })

  it('marks every occurrence', () => {
    expect(splitMatches('ana banana', 'ana')).toEqual([
      { text: 'ana', match: true },
      { text: ' b', match: false },
      { text: 'ana', match: true },
      { text: 'na', match: false },
    ])
  })

  it('matches the query literally, so regex characters are safe', () => {
    expect(splitMatches('Tower (A) & B+', '(a)')).toEqual([
      { text: 'Tower ', match: false },
      { text: '(A)', match: true },
      { text: ' & B+', match: false },
    ])
    expect(splitMatches('a.c abc', 'a.c')).toEqual([
      { text: 'a.c', match: true },
      { text: ' abc', match: false },
    ])
    expect(() => splitMatches('x', '[')).not.toThrow()
    expect(() => splitMatches('x', '\\')).not.toThrow()
    expect(() => splitMatches('x', '*+?')).not.toThrow()
  })

  it('returns the text as one unmarked piece without a query or without a match', () => {
    expect(splitMatches('Dashboard', '')).toEqual([{ text: 'Dashboard', match: false }])
    expect(splitMatches('Dashboard', '   ')).toEqual([{ text: 'Dashboard', match: false }])
    expect(splitMatches('Dashboard', 'zzz')).toEqual([{ text: 'Dashboard', match: false }])
    expect(splitMatches('', 'a')).toEqual([{ text: '', match: false }])
  })

  it('marks a match that fills the whole text', () => {
    expect(splitMatches('Asha', 'asha')).toEqual([{ text: 'Asha', match: true }])
  })
})

describe('Highlight', () => {
  it('wraps the match in <mark> and leaves the text readable', () => {
    const { container } = render(<Highlight text="Priya Sharma" query="sharma" />)
    const marks = container.querySelectorAll('mark')
    expect(marks).toHaveLength(1)
    expect(marks[0]).toHaveTextContent('Sharma')
    expect(container).toHaveTextContent('Priya Sharma')
  })

  it('renders no mark when nothing matches', () => {
    const { container } = render(<Highlight text="Dashboard" query="(" />)
    expect(container.querySelector('mark')).toBeNull()
    expect(container).toHaveTextContent('Dashboard')
  })
})
