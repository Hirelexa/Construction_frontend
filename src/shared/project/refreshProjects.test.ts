import { renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { mockApi } from '../../test/mockApi'
import { useProjects } from './project'
import { refreshProjects } from './refreshProjects'

const page = (items: unknown[]) => ({
  body: { items, total: items.length, limit: 100, offset: 0 },
})

describe('refreshProjects', () => {
  it('gives the switcher the projects, archived ones left out', async () => {
    mockApi({
      '/projects?limit=100&offset=0': page([
        { id: 'a', name: 'Alpha', code: 'ALPHA', city: 'Pune', status: 'active' },
        { id: 'b', name: 'Beta', code: 'BETA', city: null, status: 'planning' },
        { id: 'c', name: 'Gamma', code: 'GAMMA', city: 'Goa', status: 'archived' },
      ]),
    })
    const switcher = renderHook(() => useProjects())
    await refreshProjects()
    await waitFor(() => expect(switcher.result.current).toHaveLength(2))
    // The subtitle is the city, or the code when there is none.
    expect(switcher.result.current).toEqual([
      { id: 'a', name: 'Alpha', subtitle: 'Pune' },
      { id: 'b', name: 'Beta', subtitle: 'BETA' },
    ])
  })

  it('keeps what the switcher had when the list cannot be loaded', async () => {
    mockApi({ '/projects?limit=100&offset=0': { status: 500, body: {} } })
    const switcher = renderHook(() => useProjects())
    const before = switcher.result.current
    await expect(refreshProjects()).rejects.toBeDefined()
    expect(switcher.result.current).toBe(before)
  })
})
