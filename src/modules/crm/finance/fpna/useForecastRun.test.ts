import { describe, expect, it } from 'vitest'
import { MAX_TRIES, backoff } from './useForecastRun'

describe('forecast job polling', () => {
  it('backs off 1s, 2s, 4s then holds at 8s', () => {
    expect([0, 1, 2, 3, 4, 10].map(backoff)).toEqual([1000, 2000, 4000, 8000, 8000, 8000])
  })
  it('is bounded', () => {
    expect(MAX_TRIES).toBeLessThan(100)
  })
})
