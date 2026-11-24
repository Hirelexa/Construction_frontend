import { describe, expect, it } from 'vitest'
import { ApiError } from '../api/client'
import { API, apiError, mockApi, type Call } from '../../test/mockApi'
import {
  clearAll,
  clearOne,
  getUnreadCount,
  listNotifications,
  markAllRead,
  markRead,
} from './notificationsApi'

const pathOf = (call: Call) => call.url.slice(API.length)
const methodOf = (call: Call) => call.init.method ?? 'GET'

describe('notificationsApi', () => {
  it('lists a page, asking for the project and the page size', async () => {
    const { calls } = mockApi({
      '/notifications?limit=20&unread_only=false&project_id=p1': {
        body: { items: [{ id: 'n1' }], next_cursor: 'c2', unread_count: 4 },
      },
    })
    const page = await listNotifications('p1')
    expect(page).toEqual({ items: [{ id: 'n1' }], next_cursor: 'c2', unread_count: 4 })
    expect(calls).toHaveLength(1)
    expect(methodOf(calls[0])).toBe('GET')
  })

  it('passes the cursor, the limit and unread_only, and leaves the project out when there is none', async () => {
    const { calls } = mockApi({
      '/notifications?limit=5&cursor=a%2Bb%3D&unread_only=true': {
        body: { items: [], next_cursor: null, unread_count: 0 },
      },
    })
    await listNotifications('', { cursor: 'a+b=', limit: 5, unreadOnly: true })
    expect(pathOf(calls[0])).toBe('/notifications?limit=5&cursor=a%2Bb%3D&unread_only=true')
  })

  it('treats a reply without the expected fields as an empty page', async () => {
    mockApi({ '/notifications?limit=20&unread_only=false': { body: {} } })
    expect(await listNotifications('')).toEqual({ items: [], next_cursor: null, unread_count: 0 })
  })

  it('reads the unread count', async () => {
    const { calls } = mockApi({
      '/notifications/unread-count?project_id=p1': { body: { unread_count: 7 } },
      '/notifications/unread-count': { body: {} },
    })
    expect(await getUnreadCount('p1')).toBe(7)
    expect(await getUnreadCount('')).toBe(0)
    expect(calls.map(pathOf)).toEqual([
      '/notifications/unread-count?project_id=p1',
      '/notifications/unread-count',
    ])
  })

  it('marks one notification read with a POST', async () => {
    const { calls } = mockApi({ '/notifications/n%201/read': { body: { id: 'n 1' } } })
    expect(await markRead('n 1')).toEqual({ id: 'n 1' })
    expect(methodOf(calls[0])).toBe('POST')
  })

  it('marks all read for the project', async () => {
    const { calls } = mockApi({ '/notifications/read-all?project_id=p1': { body: { updated: 3 } } })
    expect(await markAllRead('p1')).toEqual({ updated: 3 })
    expect(methodOf(calls[0])).toBe('POST')
  })

  it('clears one notification with a DELETE that answers without a body', async () => {
    const { calls } = mockApi({ '/notifications/n1': { status: 204 } })
    expect(await clearOne('n1')).toBeUndefined()
    expect(methodOf(calls[0])).toBe('DELETE')
  })

  it('clears all for the project', async () => {
    const { calls } = mockApi({
      '/notifications/clear-all?project_id=p1': { body: { cleared: 2 } },
    })
    expect(await clearAll('p1')).toEqual({ cleared: 2 })
    expect(methodOf(calls[0])).toBe('POST')
  })

  it('throws an ApiError the caller can read the status of', async () => {
    mockApi({
      '/notifications/unread-count': { status: 404, body: apiError('not_found', 'No such route') },
    })
    const error: unknown = await getUnreadCount('').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(404)
  })
})
