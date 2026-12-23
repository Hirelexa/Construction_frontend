import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { rc4 } from '../../../../shared/api/planning'
import { setVerifiedOperationsForTests } from '../../../../shared/api/planning/capabilities'
import { mockApi } from '../../../../test/mockApi'
import { newestForecasts } from './newestForecasts'

const f = (id: string, at: string) => ({ id, generated_at: at }) as unknown as rc4.Rc4Forecast
beforeEach(() => setVerifiedOperationsForTests(['rc4ListForecasts']))
afterEach(() => setVerifiedOperationsForTests(null))

describe('newest forecasts', () => {
  it('returns the newest first even when the server lists the oldest first, across pages', async () => {
    mockApi({
      '/projects/p/fpna/forecasts?scope=project&limit=100': {
        body: {
          items: [f('a', '2026-12-22T10:00:00Z'), f('b', '2026-12-22T12:00:00Z')],
          next_cursor: 'c2',
        },
      },
      '/projects/p/fpna/forecasts?scope=project&limit=100&cursor=c2': {
        body: { items: [f('c', '2026-12-23T02:00:00Z')], next_cursor: null },
      },
    })
    const r = await newestForecasts('p', { scope: 'project' }, 2)
    expect(r.items.map((x) => x.id)).toEqual(['c', 'b'])
    expect(r.truncated).toBe(false)
  })
})
