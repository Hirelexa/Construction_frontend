import { describe, expect, it } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { endSession, startSession } from '../auth/session'
import { useAsync } from './useAsync'

const user = (id: string, organization = 'Org') => ({
  id,
  name: id,
  email: `${id}@x`,
  roleLabel: 'Administrator',
  organization,
  projects: 'All',
  permissions: [],
})

describe('what one person loaded is never shown to the next', () => {
  it('forgets the answers when a different person signs in', async () => {
    startSession(user('a'), 'tok', 900)
    let calls = 0
    const load = () => Promise.resolve(`figure ${(calls += 1)}`)
    const first = renderHook(() => useAsync('secret-figures', load))
    await waitFor(() => expect(first.result.current.data).toBe('figure 1'))
    first.unmount()
    act(() => {
      endSession()
      startSession(user('b'), 'tok2', 900)
    })
    const second = renderHook(() => useAsync('secret-figures', load))
    // Nothing from person a is shown while person b's own request is on its way.
    expect(second.result.current.data).toBeUndefined()
    await waitFor(() => expect(second.result.current.data).toBe('figure 2'))
    second.unmount()
  })
})
