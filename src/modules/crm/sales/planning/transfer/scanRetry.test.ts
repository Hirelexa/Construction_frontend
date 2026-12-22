import { describe, expect, it } from 'vitest'
import { ApiError } from '@shared/api/client'
import { untilScanned } from './scanRetry'

const scanning = () => new ApiError(409, 'conflict', 'The file has not passed the virus scan yet.')

describe('untilScanned', () => {
  it('retries while the file is being scanned, then returns the answer', async () => {
    let n = 0
    const waits: number[] = []
    const r = await untilScanned(
      async () => {
        n += 1
        if (n < 3) throw scanning()
        return 'ok'
      },
      (i) => waits.push(i),
      { delayMs: 1 },
    )
    expect(r).toBe('ok')
    expect(waits).toEqual([1, 2])
  })
  it('does not retry any other failure', async () => {
    let n = 0
    await expect(
      untilScanned(
        async () => {
          n += 1
          throw new ApiError(422, 'unprocessable', 'Map a column to tower.')
        },
        () => undefined,
        { delayMs: 1 },
      ),
    ).rejects.toThrow('Map a column')
    expect(n).toBe(1)
  })
  it('gives up after the allowed tries', async () => {
    await expect(
      untilScanned(
        async () => Promise.reject(scanning()),
        () => undefined,
        { tries: 2, delayMs: 1 },
      ),
    ).rejects.toThrow('virus scan')
  })
})
