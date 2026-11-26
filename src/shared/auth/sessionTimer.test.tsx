import { afterEach, describe, expect, it, vi } from 'vitest'
import { endSession, getAccessToken, startSession } from './session'
import { apiSession, mockApi } from '../../test/mockApi'

/*
 * These two tests move a fake clock forward by minutes. They live in a file of their own so no app
 * rendered by another test can still be polling when the clock is faked.
 */

const refreshes = (calls: { url: string }[]) => calls.filter((c) => c.url.endsWith('/auth/refresh'))

describe('keeping the access token fresh on a timer', () => {
  afterEach(() => vi.useRealTimers())

  it('refreshes by itself a minute before the access token expires', async () => {
    vi.useFakeTimers()
    const { calls } = mockApi({ '/auth/refresh': { body: apiSession('timed-token') } })
    startSession(
      {
        id: 'u1',
        name: 'A',
        email: 'a@b.c',
        roleLabel: 'Viewer',
        organization: 'Org',
        projects: 'All projects',
        permissions: [],
      },
      'first-token',
      900,
    )
    await vi.advanceTimersByTimeAsync(838_000)
    expect(calls).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(3_000) // past 840 s = 900 s - 60 s
    expect(refreshes(calls)).toHaveLength(1)
    expect(getAccessToken()).toBe('timed-token')
  })

  it('stops the timer when the session ends', async () => {
    vi.useFakeTimers()
    const { calls } = mockApi({ '/auth/refresh': { body: apiSession() } })
    endSession()
    await vi.advanceTimersByTimeAsync(2_000_000)
    expect(calls).toHaveLength(0)
  })
})
