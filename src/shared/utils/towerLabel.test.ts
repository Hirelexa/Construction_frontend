import { describe, expect, it } from 'vitest'
import { towerLabel } from './format'

describe('towerLabel', () => {
  it('puts "Tower" in front of a bare name', () => {
    expect(towerLabel('A')).toBe('Tower A')
    expect(towerLabel(' 2 ')).toBe('Tower 2')
  })

  it('does not repeat "Tower" when the name already has it', () => {
    expect(towerLabel('Tower A')).toBe('Tower A')
    expect(towerLabel('tower b')).toBe('tower b')
  })

  it('only skips the word itself, not names that merely start with it', () => {
    expect(towerLabel('Towers Block')).toBe('Tower Towers Block')
  })
})
