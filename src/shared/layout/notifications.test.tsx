import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import NotificationsPage from '../../modules/overview/NotificationsPage'
import { resetProject, setProject, setProjects } from '../project/project'
import { API, apiError, deferred, mockApi, type Call } from '../../test/mockApi'
import type { NotificationItem } from '../notifications/notificationsApi'
import Notifications from './Notifications'

const UNREAD = '/notifications/unread-count?project_id=p1'
const LIST = '/notifications?limit=20&unread_only=false&project_id=p1'
const MORE = '/notifications?limit=20&cursor=c2&unread_only=false&project_id=p1'

const PROJECTS = [
  { id: 'p1', name: 'Cedar', subtitle: 'Hyderabad' },
  { id: 'p2', name: 'Lahore', subtitle: 'Hyderabad' },
]

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString()

const note = (id: string, over: Partial<NotificationItem> = {}): NotificationItem => ({
  id,
  kind: 'lead',
  title: `Title ${id}`,
  body: `Body ${id}`,
  link: null,
  project_id: 'p1',
  created_at: minutesAgo(5),
  read_at: null,
  ...over,
})

const page = (items: NotificationItem[], unread?: number, next: string | null = null) => ({
  items,
  next_cursor: next,
  unread_count: unread ?? items.filter((i) => i.read_at === null).length,
})

const Where = () => <p data-testid="where">{useLocation().pathname}</p>

const Bell = ({ projectId = 'p1' }: { projectId?: string }) => (
  <MemoryRouter initialEntries={['/start']}>
    <Notifications projectId={projectId} />
    <Where />
  </MemoryRouter>
)

function Page({ projectId = 'p1' }: { projectId?: string }) {
  if (projectId) {
    setProjects(PROJECTS)
    setProject(projectId)
  } else {
    setProjects([])
    resetProject()
  }
  return (
    <MemoryRouter initialEntries={['/notifications']}>
      <Routes>
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="*" element={null} />
      </Routes>
      <Where />
    </MemoryRouter>
  )
}

function PageWithBell() {
  setProjects(PROJECTS)
  setProject('p1')
  return (
    <MemoryRouter initialEntries={['/notifications']}>
      <Notifications projectId="p1" />
      <Routes>
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/crm/sales/leads" element={null} />
      </Routes>
      <Where />
    </MemoryRouter>
  )
}

/** The requests that concern notifications, as `METHOD /path`. */
const sent = (calls: Call[]) =>
  calls
    .filter((c) => c.url.includes('/notifications'))
    .map((c) => `${c.init.method ?? 'GET'} ${c.url.slice(API.length)}`)

const bell = (name: string | RegExp = /^Notifications/) => screen.getByRole('button', { name })
const rowOf = (title: string) => within(screen.getByText(title).closest('li') as HTMLElement)

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
}

afterEach(() => {
  vi.useRealTimers()
  Reflect.deleteProperty(document, 'visibilityState')
  setProjects([])
  resetProject()
  window.localStorage.clear()
})

describe('the bell badge', () => {
  it('shows how many are unread, in the badge and in the button name', async () => {
    mockApi({ [UNREAD]: { body: { unread_count: 3 } } })
    render(<Bell />)
    expect(await screen.findByRole('button', { name: 'Notifications, 3 unread' })).toBeVisible()
    expect(screen.getByText('3')).toBeInTheDocument()
  })

  it('shows no badge, and the plain name, when nothing is unread', async () => {
    const { calls } = mockApi({ [UNREAD]: { body: { unread_count: 0 } } })
    render(<Bell />)
    await vi.waitFor(() => expect(sent(calls)).toEqual([`GET ${UNREAD}`]))
    expect(bell('Notifications')).toBeVisible()
    expect(screen.queryByText('0')).not.toBeInTheDocument()
  })

  it('shows 99+ above 99', async () => {
    mockApi({ [UNREAD]: { body: { unread_count: 100 } } })
    render(<Bell />)
    expect(await screen.findByText('99+')).toBeInTheDocument()
    expect(bell('Notifications, 100 unread')).toBeVisible()
  })

  it('shows exactly 99 as 99', async () => {
    mockApi({ [UNREAD]: { body: { unread_count: 99 } } })
    render(<Bell />)
    expect(await screen.findByText('99')).toBeInTheDocument()
  })

  it('navigates straight to /notifications without opening a dropdown', async () => {
    mockApi({ [UNREAD]: { body: { unread_count: 2 } } })
    render(<Bell />)
    fireEvent.click(await screen.findByRole('button', { name: 'Notifications, 2 unread' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/notifications')
    expect(screen.queryByRole('region', { name: 'Notification list' })).not.toBeInTheDocument()
  })
})

describe('polling the unread count', () => {
  it('asks again every minute and updates the badge', async () => {
    vi.useFakeTimers()
    let unread = 2
    const { calls } = mockApi({ [UNREAD]: () => ({ body: { unread_count: unread } }) })
    render(<Bell />)
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(bell('Notifications, 2 unread')).toBeVisible()
    unread = 5
    await act(() => vi.advanceTimersByTimeAsync(59_000))
    expect(bell('Notifications, 2 unread')).toBeVisible()
    await act(() => vi.advanceTimersByTimeAsync(1_000))
    expect(bell('Notifications, 5 unread')).toBeVisible()
    expect(sent(calls)).toEqual([`GET ${UNREAD}`, `GET ${UNREAD}`])
  })

  it('does not ask while the tab is hidden, and asks at once when it is shown again', async () => {
    vi.useFakeTimers()
    setVisibility('hidden')
    let unread = 1
    const { calls } = mockApi({ [UNREAD]: () => ({ body: { unread_count: unread } }) })
    render(<Bell />)
    await act(() => vi.advanceTimersByTimeAsync(180_000))
    expect(sent(calls)).toEqual([])
    expect(bell('Notifications')).toBeVisible()

    setVisibility('visible')
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(bell('Notifications, 1 unread')).toBeVisible()
    unread = 4
    await act(() => vi.advanceTimersByTimeAsync(60_000))
    expect(bell('Notifications, 4 unread')).toBeVisible()
  })

  it('stops polling when the bell goes away', async () => {
    vi.useFakeTimers()
    const { calls } = mockApi({ [UNREAD]: { body: { unread_count: 1 } } })
    const view = render(<Bell />)
    await act(() => vi.advanceTimersByTimeAsync(0))
    view.unmount()
    await act(() => vi.advanceTimersByTimeAsync(180_000))
    expect(sent(calls)).toEqual([`GET ${UNREAD}`])
  })

  it('keeps the last count, and says nothing, when a poll fails', async () => {
    vi.useFakeTimers()
    let fail = false
    mockApi({
      [UNREAD]: () =>
        fail
          ? { status: 500, body: apiError('server_error', 'Boom') }
          : { body: { unread_count: 3 } },
    })
    render(<Bell />)
    await act(() => vi.advanceTimersByTimeAsync(0))
    fail = true
    await act(() => vi.advanceTimersByTimeAsync(60_000))
    expect(bell('Notifications, 3 unread')).toBeVisible()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('ignores an answer that arrives after the bell is gone', async () => {
    const late = deferred<void>()
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    mockApi({
      [UNREAD]: async () => {
        await late.promise
        return { body: { unread_count: 4 } }
      },
    })
    const view = render(<Bell />)
    view.unmount()
    late.resolve()
    await act(async () => {
      await Promise.resolve()
    })
    expect(errors).not.toHaveBeenCalled()
    errors.mockRestore()
  })
})

describe('the notification centre page', () => {
  it('loads the list on open with the project and shows each notification', async () => {
    const { calls } = mockApi({
      [UNREAD]: { body: { unread_count: 2 } },
      [LIST]: {
        body: page([
          note('n1', {
            title: 'New lead: Asha',
            body: 'From the website',
            created_at: minutesAgo(5),
          }),
          note('n2', { read_at: minutesAgo(1), created_at: minutesAgo(120) }),
        ]),
      },
    })
    render(<Page />)
    expect(await screen.findByText('New lead: Asha')).toBeInTheDocument()
    expect(sent(calls)).toContain(`GET ${LIST}`)
    // The top bar already names the page, so the heading is for screen readers only.
    expect(screen.getByRole('heading', { name: 'Notification centre' })).toHaveClass('sr-only')
    expect(screen.getByText('From the website')).toBeVisible()
    expect(screen.getByText('5 min ago')).toBeVisible()
    expect(screen.getByText('2 h ago')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Mark all read' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Clear all' })).toBeEnabled()
  })

  it('shows the loading line until the first response arrives', async () => {
    const first = deferred<void>()
    mockApi({
      [UNREAD]: { body: { unread_count: 0 } },
      [LIST]: async () => {
        await first.promise
        return { body: page([note('n1')]) }
      },
    })
    render(<Page />)
    expect(screen.getByText('Loading notifications…')).toBeVisible()
    expect(screen.queryByText('No notifications')).not.toBeInTheDocument()
    first.resolve()
    expect(await screen.findByText('Title n1')).toBeInTheDocument()
    expect(screen.queryByText('Loading notifications…')).not.toBeInTheDocument()
  })

  it('shows the empty state when there is nothing at all', async () => {
    mockApi({ [UNREAD]: { body: { unread_count: 0 } }, [LIST]: { body: page([]) } })
    render(<Page />)
    expect(await screen.findByText('No notifications')).toBeVisible()
    expect(screen.queryByText('Needs attention')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mark all read' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Clear all' })).toBeDisabled()
  })

  it('shows an error with a retry when the list cannot be loaded', async () => {
    let fail = true
    mockApi({
      [UNREAD]: { body: { unread_count: 0 } },
      [LIST]: () =>
        fail
          ? { status: 500, body: apiError('server_error', 'Boom') }
          : { body: page([note('n1')]) },
    })
    render(<Page />)
    expect(await screen.findByText('Could not load notifications.')).toBeVisible()
    expect(screen.queryByText('No notifications')).not.toBeInTheDocument()
    fail = false
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Title n1')).toBeInTheDocument()
    expect(screen.queryByText('Could not load notifications.')).not.toBeInTheDocument()
  })

  it('loads more, adds the next page below, and then hides the button', async () => {
    const { calls } = mockApi({
      [UNREAD]: { body: { unread_count: 3 } },
      [LIST]: { body: page([note('n1'), note('n2')], 3, 'c2') },
      [MORE]: { body: page([note('n2'), note('n3')], 3, null) },
    })
    render(<Page />)
    fireEvent.click(await screen.findByRole('button', { name: 'Load more' }))
    expect(await screen.findByText('Title n3')).toBeInTheDocument()
    expect(screen.getAllByText('Title n2')).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
    expect(sent(calls)).toContain(`GET ${MORE}`)
  })

  it('does not fetch the same page twice on a double click', async () => {
    const more = deferred<void>()
    const { calls } = mockApi({
      [UNREAD]: { body: { unread_count: 1 } },
      [LIST]: { body: page([note('n1')], 1, 'c2') },
      [MORE]: async () => {
        await more.promise
        return { body: page([note('n2')], 1) }
      },
    })
    render(<Page />)
    const button = await screen.findByRole('button', { name: 'Load more' })
    fireEvent.click(button)
    fireEvent.click(button)
    more.resolve()
    expect(await screen.findByText('Title n2')).toBeInTheDocument()
    expect(sent(calls).filter((c) => c === `GET ${MORE}`)).toHaveLength(1)
  })

  it('says so when loading more fails, and keeps what is shown', async () => {
    mockApi({
      [UNREAD]: { body: { unread_count: 1 } },
      [LIST]: { body: page([note('n1')], 1, 'c2') },
      [MORE]: { status: 500, body: apiError('server_error', 'Boom') },
    })
    render(<Page />)
    fireEvent.click(await screen.findByRole('button', { name: 'Load more' }))
    expect(await screen.findByText('Could not load more notifications.')).toBeVisible()
    expect(screen.getByText('Title n1')).toBeVisible()
  })
})

describe('reading and clearing on the page', () => {
  it('updates the bell when the notification centre marks a row read', async () => {
    mockApi({
      [UNREAD]: { body: { unread_count: 1 } },
      [LIST]: { body: page([note('n1')]) },
      '/notifications/n1/read': { body: note('n1', { read_at: minutesAgo(0) }) },
    })
    render(<PageWithBell />)
    expect(await screen.findByRole('button', { name: 'Notifications, 1 unread' })).toBeVisible()
    await screen.findByText('Title n1')

    fireEvent.click(rowOf('Title n1').getByRole('button', { name: 'Mark read' }))

    expect(await screen.findByRole('button', { name: 'Notifications' })).toBeVisible()
    expect(screen.getByRole('tab', { name: 'Unread (0)' })).toBeVisible()
  })

  it('waits for marking read before navigating from Open', async () => {
    const read = deferred<void>()
    const { calls } = mockApi({
      [UNREAD]: { body: { unread_count: 1 } },
      [LIST]: { body: page([note('n1', { link: '/crm/sales/leads' })]) },
      '/notifications/n1/read': async () => {
        await read.promise
        return { body: note('n1', { read_at: minutesAgo(0) }) }
      },
    })
    render(<Page />)
    await screen.findByText('Title n1')
    fireEvent.click(rowOf('Title n1').getByRole('button', { name: 'Open' }))
    await vi.waitFor(() => expect(sent(calls)).toContain('POST /notifications/n1/read'))
    expect(screen.getByTestId('where')).toHaveTextContent('/notifications')
    read.resolve()
    expect(await screen.findByTestId('where')).toHaveTextContent('/crm/sales/leads')
  })

  it('marks a row without a link read and stays on /notifications', async () => {
    mockApi({
      [UNREAD]: { body: { unread_count: 1 } },
      [LIST]: { body: page([note('n1')]) },
      '/notifications/n1/read': { body: note('n1', { read_at: minutesAgo(0) }) },
    })
    render(<Page />)
    await screen.findByText('Title n1')
    fireEvent.click(rowOf('Title n1').getByRole('button', { name: 'Mark read' }))
    expect(await screen.findByRole('tab', { name: 'Unread (0)' })).toBeVisible()
    expect(screen.getByTestId('where')).toHaveTextContent('/notifications')
  })

  it('never renders Open for a link that leaves the app', async () => {
    mockApi({
      [UNREAD]: { body: { unread_count: 1 } },
      [LIST]: { body: page([note('n1', { link: '//evil.example/x' })]) },
      '/notifications/n1/read': { body: note('n1') },
    })
    render(<Page />)
    await screen.findByText('Title n1')
    expect(rowOf('Title n1').queryByRole('button', { name: 'Open' })).not.toBeInTheDocument()
    fireEvent.click(rowOf('Title n1').getByRole('button', { name: 'Mark read' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/notifications')
  })

  it('does not call the server again for a row that is already read', async () => {
    const { calls } = mockApi({
      [UNREAD]: { body: { unread_count: 0 } },
      [LIST]: { body: page([note('n1', { read_at: minutesAgo(1), link: '/crm/sales/leads' })]) },
    })
    render(<Page />)
    await screen.findByText('Title n1')
    fireEvent.click(rowOf('Title n1').getByRole('button', { name: 'Open' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/crm/sales/leads')
    expect(sent(calls).filter((c) => c.startsWith('POST'))).toEqual([])
  })

  it('filters between All and Unread', async () => {
    mockApi({
      [UNREAD]: { body: { unread_count: 1 } },
      [LIST]: {
        body: page([note('n1', { read_at: null }), note('n2', { read_at: minutesAgo(10) })]),
      },
    })
    render(<Page />)
    await screen.findByText('Title n1')
    expect(screen.getByText('Title n2')).toBeVisible()

    fireEvent.click(screen.getByRole('tab', { name: 'Unread (1)' }))
    expect(screen.getByText('Title n1')).toBeVisible()
    expect(screen.queryByText('Title n2')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: 'All (2)' }))
    expect(screen.getByText('Title n2')).toBeVisible()
  })

  it('marks everything read', async () => {
    const { calls } = mockApi({
      [UNREAD]: { body: { unread_count: 2 } },
      [LIST]: { body: page([note('n1'), note('n2')]) },
      '/notifications/read-all?project_id=p1': { body: { updated: 2 } },
    })
    render(<Page />)
    await screen.findByText('Title n1')
    fireEvent.click(screen.getByRole('button', { name: 'Mark all read' }))
    expect(screen.getByRole('tab', { name: 'Unread (0)' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Mark all read' })).toBeDisabled()
    expect(screen.getByText('Title n1')).toBeVisible()
    await vi.waitFor(() =>
      expect(sent(calls)).toContain('POST /notifications/read-all?project_id=p1'),
    )
  })

  it('clears one notification without opening it', async () => {
    const { calls } = mockApi({
      [UNREAD]: { body: { unread_count: 2 } },
      [LIST]: { body: page([note('n1', { link: '/crm/sales/leads' }), note('n2')]) },
      '/notifications/n1': { status: 204 },
    })
    render(<Page />)
    await screen.findByText('Title n1')
    fireEvent.click(rowOf('Title n1').getByRole('button', { name: 'Clear Title n1' }))
    expect(screen.queryByText('Title n1')).not.toBeInTheDocument()
    expect(screen.getByText('Title n2')).toBeVisible()
    expect(screen.getByRole('tab', { name: 'Unread (1)' })).toBeVisible()
    expect(screen.getByTestId('where')).toHaveTextContent('/notifications')
    await vi.waitFor(() => expect(sent(calls)).toContain('DELETE /notifications/n1'))
    expect(sent(calls).filter((c) => c.endsWith('/read'))).toEqual([])
  })

  it('asks before clearing all, and cancel keeps everything', async () => {
    const { calls } = mockApi({
      [UNREAD]: { body: { unread_count: 1 } },
      [LIST]: { body: page([note('n1')]) },
    })
    render(<Page />)
    await screen.findByText('Title n1')
    expect(screen.queryByText('Clear all notifications from your inbox?')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }))
    expect(screen.getByText('Clear all notifications from your inbox?')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByText('Clear all notifications from your inbox?')).not.toBeInTheDocument()
    expect(screen.getByText('Title n1')).toBeVisible()
    expect(sent(calls).filter((c) => c.startsWith('POST') || c.startsWith('DELETE'))).toEqual([])
  })

  it('clears all once confirmed', async () => {
    const { calls } = mockApi({
      [UNREAD]: { body: { unread_count: 2 } },
      [LIST]: { body: page([note('n1'), note('n2')]) },
      '/notifications/clear-all?project_id=p1': { body: { cleared: 2 } },
    })
    render(<Page />)
    await screen.findByText('Title n1')
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm clear all' }))
    expect(screen.queryByText('Title n1')).not.toBeInTheDocument()
    expect(screen.queryByText('Clear all notifications from your inbox?')).not.toBeInTheDocument()
    expect(screen.getByText('No notifications')).toBeVisible()
    expect(screen.getByRole('tab', { name: 'Unread (0)' })).toBeVisible()
    await vi.waitFor(() =>
      expect(sent(calls)).toContain('POST /notifications/clear-all?project_id=p1'),
    )
  })
})

describe('when the server refuses a change', () => {
  it('puts a row back to unread and says why', async () => {
    mockApi({
      [UNREAD]: { body: { unread_count: 2 } },
      [LIST]: { body: page([note('n1'), note('n2')]) },
      '/notifications/n1/read': { status: 500, body: apiError('server_error', 'Boom') },
    })
    render(<Page />)
    await screen.findByText('Title n1')
    fireEvent.click(rowOf('Title n1').getByRole('button', { name: 'Mark read' }))
    expect(await screen.findByText('Could not update that notification. Try again.')).toBeVisible()
    expect(screen.getByRole('tab', { name: 'Unread (2)' })).toBeVisible()
  })

  it('puts a cleared row back where it was', async () => {
    mockApi({
      [UNREAD]: { body: { unread_count: 3 } },
      [LIST]: { body: page([note('n1'), note('n2'), note('n3')]) },
      '/notifications/n2': { status: 500, body: apiError('server_error', 'Boom') },
    })
    render(<Page />)
    await screen.findByText('Title n2')
    fireEvent.click(rowOf('Title n2').getByRole('button', { name: 'Clear Title n2' }))
    expect(await screen.findByText('Could not update that notification. Try again.')).toBeVisible()
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringContaining('Title n1'),
      expect.stringContaining('Title n2'),
      expect.stringContaining('Title n3'),
    ])
    expect(screen.getByRole('tab', { name: 'Unread (3)' })).toBeVisible()
  })

  it('restores the unread rows and the count when mark all read fails', async () => {
    mockApi({
      [UNREAD]: { body: { unread_count: 7 } },
      [LIST]: { body: page([note('n1'), note('n2', { read_at: minutesAgo(1) })], 7, 'c2') },
      '/notifications/read-all?project_id=p1': {
        status: 500,
        body: apiError('server_error', 'Boom'),
      },
    })
    render(<Page />)
    await screen.findByText('Title n1')
    fireEvent.click(screen.getByRole('button', { name: 'Mark all read' }))
    expect(await screen.findByText('Could not update the notifications. Try again.')).toBeVisible()
    expect(screen.getByRole('tab', { name: 'Unread (7)' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Mark all read' })).toBeEnabled()
  })

  it('brings everything back when clear all fails', async () => {
    mockApi({
      [UNREAD]: { body: { unread_count: 2 } },
      [LIST]: { body: page([note('n1'), note('n2')], 2, 'c2') },
      '/notifications/clear-all?project_id=p1': {
        status: 500,
        body: apiError('server_error', 'Boom'),
      },
    })
    render(<Page />)
    await screen.findByText('Title n1')
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm clear all' }))
    expect(await screen.findByText('Could not update the notifications. Try again.')).toBeVisible()
    expect(screen.getByText('Title n1')).toBeVisible()
    expect(screen.getByText('Title n2')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Load more' })).toBeVisible()
    expect(screen.getByRole('tab', { name: 'Unread (2)' })).toBeVisible()
  })
})

describe('the project', () => {
  it('sends the project on every call and starts again when it changes', async () => {
    const { calls } = mockApi({
      [UNREAD]: { body: { unread_count: 1 } },
      [LIST]: { body: page([note('n1', { link: '/x' })]) },
      '/notifications/n1/read': { body: note('n1') },
      '/notifications/n1': { status: 204 },
      '/notifications/read-all?project_id=p1': { body: { updated: 1 } },
      '/notifications/clear-all?project_id=p1': { body: { cleared: 1 } },
      '/notifications/unread-count?project_id=p2': { body: { unread_count: 9 } },
      '/notifications?limit=20&unread_only=false&project_id=p2': {
        body: page([note('m1', { project_id: 'p2' })], 9),
      },
    })
    render(<Page />)
    await screen.findByText('Title n1')
    fireEvent.click(screen.getByRole('button', { name: 'Mark all read' }))
    fireEvent.click(rowOf('Title n1').getByRole('button', { name: 'Clear Title n1' }))
    await vi.waitFor(() => expect(sent(calls)).toContain('DELETE /notifications/n1'))
    expect(sent(calls)).toContain('POST /notifications/read-all?project_id=p1')
    expect(sent(calls).filter((c) => !c.includes('/notifications/n1'))).toSatisfy((all: string[]) =>
      all.every((c) => c.includes('project_id=p1')),
    )

    act(() => setProject('p2'))
    expect(await screen.findByText('Title m1')).toBeInTheDocument()
    expect(screen.queryByText('Title n1')).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Unread (9)' })).toBeVisible()
    expect(sent(calls)).toContain('GET /notifications/unread-count?project_id=p2')
  })

  it('sends no project when none is selected', async () => {
    const { calls } = mockApi({
      '/notifications/unread-count': { body: { unread_count: 1 } },
      '/notifications?limit=20&unread_only=false': { body: page([note('n1')]) },
    })
    render(<Page projectId="" />)
    await screen.findByText('Title n1')
    expect(sent(calls)).toEqual([
      'GET /notifications/unread-count',
      'GET /notifications?limit=20&unread_only=false',
    ])
  })

  it('ignores a list that arrives after the project changed', async () => {
    const late = deferred<void>()
    mockApi({
      [UNREAD]: { body: { unread_count: 1 } },
      [LIST]: async () => {
        await late.promise
        return { body: page([note('n1')]) }
      },
      '/notifications/unread-count?project_id=p2': { body: { unread_count: 0 } },
      '/notifications?limit=20&unread_only=false&project_id=p2': {
        body: page([note('m1', { project_id: 'p2' })]),
      },
    })
    render(<Page />)
    act(() => setProject('p2'))
    expect(await screen.findByText('Title m1')).toBeInTheDocument()
    late.resolve()
    await act(async () => {
      await Promise.resolve()
    })
    expect(screen.queryByText('Title n1')).not.toBeInTheDocument()
    expect(screen.getByText('Title m1')).toBeVisible()
  })
})

describe('"Needs attention"', () => {
  const STATS = '/projects/p1/leads/stats?group_by=status'

  it('lists the live counts under Needs attention alongside notifications', async () => {
    mockApi({
      [UNREAD]: { body: { unread_count: 1 } },
      [LIST]: { body: page([note('n1')]) },
      [`${STATS}&follow_up_due=true`]: { body: { total: 5 } },
      [`${STATS}&unassigned=true`]: { body: { total: 0 } },
      '/projects/p1/opportunities/stats?group_by=stage&outcome=open': { body: { total: 1 } },
    })
    render(<Page />)
    await screen.findByText('Title n1')
    expect(await screen.findByRole('heading', { name: 'Needs attention' })).toBeVisible()
    expect(screen.getByText('5 leads need a follow-up')).toBeVisible()
    expect(screen.getByText('1 open opportunity')).toBeVisible()
  })

  it('navigates to the alert destination when clicked', async () => {
    mockApi({
      [UNREAD]: { body: { unread_count: 0 } },
      [LIST]: { body: page([]) },
      [`${STATS}&follow_up_due=true`]: { body: { total: 2 } },
      [`${STATS}&unassigned=true`]: { body: { total: 0 } },
      '/projects/p1/opportunities/stats?group_by=stage&outcome=open': { body: { total: 0 } },
    })
    render(<Page />)
    await screen.findByText('2 leads need a follow-up')
    fireEvent.click(screen.getByRole('button', { name: 'Open Leads' }))
    expect(screen.getByTestId('where')).toHaveTextContent('/crm/sales/leads')
  })

  it('does not change the unread count', async () => {
    mockApi({
      [UNREAD]: { body: { unread_count: 0 } },
      [LIST]: { body: page([]) },
      [`${STATS}&follow_up_due=true`]: { body: { total: 5 } },
    })
    render(<Page />)
    await screen.findByText('5 leads need a follow-up')
    expect(screen.getByRole('tab', { name: 'Unread (0)' })).toBeVisible()
  })
})

describe('a server without the notification endpoints', () => {
  it('shows an empty bell and an empty list, with no error', async () => {
    const missing = { status: 404, body: apiError('not_found', 'Not found') }
    mockApi({
      [UNREAD]: missing,
      [LIST]: missing,
    })
    render(<Page />)
    expect(await screen.findByText('No notifications')).toBeVisible()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Clear all' })).toBeDisabled()
  })

  it('copes when the server cannot be reached at all', async () => {
    mockApi({})
    render(<Page />)
    expect(await screen.findByText('Could not load notifications.')).toBeVisible()
    expect(screen.queryByText('No notifications')).not.toBeInTheDocument()
  })
})

describe('in the app', () => {
  it('puts the bell in the top bar and opens the Notification centre page on click', async () => {
    window.history.pushState({}, '', '/crm/dashboard')
    mockApi({
      '/projects': {
        body: [{ id: 'p1', name: 'Cedar', subtitle: 'Hyderabad' }],
      },
      [UNREAD]: { body: { unread_count: 2 } },
      [LIST]: { body: page([note('n1')], 2) },
    })
    render(
      <AppProviders>
        <App />
      </AppProviders>,
    )
    const btn = await screen.findByRole('button', { name: 'Notifications, 2 unread' })
    expect(btn).toBeVisible()
    fireEvent.click(btn)
    expect(await screen.findByRole('heading', { name: 'Notification centre' })).toBeVisible()
    expect(window.location.pathname).toBe('/notifications')
  })
})
