import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { resetProject, setProject, setProjects } from '../project/project'
import { mockApi } from '../../test/mockApi'
import { useSpcfProject } from './useSpcfProject'

describe('the planning project', () => {
  beforeEach(() => {
    window.localStorage.clear()
    resetProject()
  })

  it('is the selected project itself when two projects share a name', () => {
    const { calls } = mockApi({})
    setProjects([
      { id: 'first-id', name: 'F10 Acceptance (synthetic)', subtitle: 'f10-1' },
      { id: 'second-id', name: 'F10 Acceptance (synthetic)', subtitle: 'f10-2' },
    ])
    setProject('second-id')
    const { result } = renderHook(() => useSpcfProject())
    expect(result.current).toEqual({
      status: 'ready',
      projectId: 'second-id',
      name: 'F10 Acceptance (synthetic)',
    })
    expect(calls).toHaveLength(0)
  })

  it('follows a change of project at once', () => {
    mockApi({})
    setProjects([
      { id: 'a', name: 'Same', subtitle: '' },
      { id: 'b', name: 'Same', subtitle: '' },
    ])
    setProject('a')
    const { result, rerender } = renderHook(() => useSpcfProject())
    expect(result.current).toMatchObject({ projectId: 'a' })
    setProject('b')
    rerender()
    expect(result.current).toMatchObject({ projectId: 'b' })
  })
})
