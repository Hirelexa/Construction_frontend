import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { rc4 } from '../../../../shared/api/planning'
import { setVerifiedOperationsForTests } from '../../../../shared/api/planning/capabilities'
import { mockApi } from '../../../../test/mockApi'
import { newestForecasts, newestOfRun } from './newestForecasts'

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

describe('the forecast shown after a run', () => {
  const g = (id: string, at: string, data: Record<string, unknown>) =>
    ({ id, generated_at: at, data }) as unknown as rc4.Rc4Forecast
  const mine = g('mine', '2026-12-23T10:00:00Z', { as_of: '2026-11-01', include_financing: true })
  it('follows the same parameters to a newer automatic recalculation', () => {
    const later = g('refresh', '2026-12-23T10:05:00Z', {
      include_financing: true,
      as_of: '2026-11-01',
    })
    expect(newestOfRun([mine, later], mine)).toBe('refresh')
  })
  it('does not switch to a newer forecast asked for with other parameters', () => {
    const other = g('default', '2026-12-23T10:05:00Z', {
      as_of: '2026-12-23',
      include_financing: false,
    })
    expect(newestOfRun([mine, other], mine)).toBe('mine')
  })
  it("keeps the person's own run until the list has caught up, and shows nothing special without a run", () => {
    expect(newestOfRun([], mine)).toBe('mine')
    expect(newestOfRun([mine], null)).toBeNull()
  })
})
