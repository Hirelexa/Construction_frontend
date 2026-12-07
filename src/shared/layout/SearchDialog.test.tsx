import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { API, apiError, deferred } from '../../test/mockApi'
import { setProjects } from '../project/project'
import type { SearchGroup } from '../search/searchApi'
import SearchDialog from './SearchDialog'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
const answer = (groups: SearchGroup[], query = 'x') => json({ query, groups })

type Handler = (url: string, init: RequestInit) => Response | Promise<Response>
function stubFetch(handler: Handler) {
  const fn = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) =>
    handler(String(input), init),
  )
  vi.stubGlobal('fetch', fn)
  return fn
}
const searchCalls = (fn: ReturnType<typeof stubFetch>) =>
  fn.mock.calls.map((c) => String(c[0])).filter((u) => u.includes('/search?'))

const LEADS: SearchGroup = {
  kind: 'leads',
  label: 'Leads',
  items: [
    { id: 'l1', title: 'Priya Sharma', detail: '98•••••210 · New', project_id: 'p1' },
    { id: 'l2', title: 'Sharma Traders', detail: null, project_id: 'p1' },
  ],
}
const BUYERS: SearchGroup = {
  kind: 'buyers',
  label: 'Buyers',
  items: [{ id: 'c1', title: 'Asha Rao', detail: '2 units', project_id: 'p1' }],
}
const UNITS: SearchGroup = {
  kind: 'units',
  label: 'Units',
  items: [{ id: 'unit-uuid', title: 'A-0904', detail: 'Tower A · Available', project_id: 'p1' }],
}

function Where() {
  const l = useLocation()
  return <p data-testid="where">{l.pathname + l.search}</p>
}

function setup() {
  const onClose = vi.fn()
  render(
    <MemoryRouter>
      <SearchDialog open onClose={onClose} />
      <Where />
    </MemoryRouter>,
  )
  const input = screen.getByLabelText('Search') as HTMLInputElement
  const type = (value: string) => fireEvent.change(input, { target: { value } })
  return { input, type, onClose }
}

const wait = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
const where = () => screen.getByTestId('where').textContent
const findOpt = (text: string) =>
  screen.queryAllByRole('option').find((o) => o.textContent?.includes(text))
const opt = (text: string): HTMLElement => {
  const found = findOpt(text)
  if (!found) throw new Error('No result row contains ' + text)
  return found
}
const options = () => screen.getAllByRole('option')
const selected = () => options().filter((o) => o.getAttribute('aria-selected') === 'true')

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('SearchDialog: page shortcuts', () => {
  it('lists the first eight pages when nothing is typed, and asks the server nothing', async () => {
    const fetchMock = stubFetch(() => answer([]))
    setup()
    expect(screen.getByRole('dialog', { name: 'Search or jump to' })).toBeInTheDocument()
    expect(options()).toHaveLength(8)
    expect(screen.getByText('Pages')).toBeInTheDocument()
    expect(within(options()[0]).getByText('Dashboard')).toBeInTheDocument()
    expect(within(options()[0]).getByText('Page')).toBeInTheDocument()
    await wait(1000)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('filters the pages as you type, without waiting for the server', () => {
    stubFetch(() => answer([]))
    const { type } = setup()
    type('s')
    expect(options().map((o) => o.textContent)).toEqual(
      expect.arrayContaining([expect.stringContaining('Sales · Leads')]),
    )
    expect(screen.queryByText('Searching…')).not.toBeInTheDocument()
  })
})

describe('SearchDialog: asking the server', () => {
  it('waits for a pause in typing and then sends one request', async () => {
    const fetchMock = stubFetch(() => answer([]))
    const { type } = setup()
    type('sh')
    await wait(100)
    type('sha')
    await wait(100)
    type('shar')
    await wait(249)
    expect(searchCalls(fetchMock)).toHaveLength(0)
    await wait(1)
    expect(searchCalls(fetchMock)).toHaveLength(1)
  })

  it('sends nothing under two characters, spaces not counted', async () => {
    const fetchMock = stubFetch(() => answer([]))
    const { type } = setup()
    type('s')
    await wait(1000)
    type('  s  ')
    await wait(1000)
    type('   ')
    await wait(1000)
    expect(fetchMock).not.toHaveBeenCalled()
    type('sh')
    await wait(250)
    expect(searchCalls(fetchMock)).toHaveLength(1)
  })

  it('sends the text and the selected project exactly as the contract says', async () => {
    const fetchMock = stubFetch(() => answer([]))
    const { type } = setup()
    type(' Priya Sharma ')
    await wait(250)
    expect(searchCalls(fetchMock)).toEqual([`${API}/search?q=Priya%20Sharma&project_id=p1&limit=5`])
    const init = fetchMock.mock.calls[0][1] as RequestInit
    expect(init.method).toBe('GET')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer test-access-token')
  })

  it('leaves project_id out when there is no project', async () => {
    setProjects([])
    const fetchMock = stubFetch(() => answer([]))
    const { type } = setup()
    type('sharma')
    await wait(250)
    expect(searchCalls(fetchMock)).toEqual([`${API}/search?q=sharma&limit=5`])
  })

  it('keeps the query within the 100 characters the server accepts', async () => {
    const fetchMock = stubFetch(() => answer([]))
    const { input, type } = setup()
    expect(input).toHaveAttribute('maxlength', '100')
    type('a'.repeat(150))
    await wait(250)
    const q = new URL(searchCalls(fetchMock)[0]).searchParams.get('q') ?? ''
    expect(q).toHaveLength(100)
  })
})

describe('SearchDialog: showing what was found', () => {
  it('groups the hits under the server labels, with a tag, the detail and the matched text marked', async () => {
    stubFetch(() => answer([LEADS, BUYERS, UNITS]))
    const { type } = setup()
    type('sharma')
    await wait(250)
    const lead = opt('Priya Sharma')
    expect(within(lead).getByText('98•••••210 · New')).toBeInTheDocument()
    expect(within(lead).getByText('Lead')).toBeInTheDocument()
    expect(lead.querySelector('mark')).toHaveTextContent('Sharma')
    const leads = screen.getByRole('group', { name: 'Leads' })
    expect(within(leads).getAllByRole('option')).toHaveLength(2)
    expect(within(screen.getByRole('group', { name: 'Buyers' })).getByText('Buyer')).toBeVisible()
    expect(within(screen.getByRole('group', { name: 'Units' })).getByText('Unit')).toBeVisible()
    expect(screen.getByRole('listbox')).toBeInTheDocument()
    expect(screen.queryByText('Searching…')).not.toBeInTheDocument()
    // Rows keep the order the server sent.
    expect(options().map((o) => o.querySelector('span span')?.textContent)).toEqual([
      'Priya Sharma',
      'Sharma Traders',
      'Asha Rao',
      'A-0904',
    ])
  })

  it('shows matching pages first under a Pages heading, then the server groups', async () => {
    stubFetch(() => answer([LEADS]))
    const { type } = setup()
    type('leads')
    await wait(250)
    const groups = screen.getAllByRole('group')
    expect(groups.map((g) => g.getAttribute('aria-labelledby'))).toEqual([
      'search-group-pages',
      'search-group-leads',
    ])
    expect(groups[0]).toHaveTextContent('Sales · Leads')
    expect(groups[0]).toHaveTextContent('Sales · Qualified Leads')
    expect(within(groups[0]).getAllByText('Page')).toHaveLength(2)
    expect(within(groups[0]).getByText('Pages')).toBeInTheDocument()
    expect(within(groups[1]).getByText('Leads')).toBeInTheDocument()
  })

  it('shows "Searching…" with the pages already visible, until the answer arrives', async () => {
    const reply = deferred<Response>()
    stubFetch(() => reply.promise)
    const { type } = setup()
    type('leads')
    expect(screen.getByText('Searching…')).toBeInTheDocument() // while it waits for a pause
    await wait(250)
    expect(screen.getByText('Searching…')).toBeInTheDocument() // while the server answers
    expect(opt('Sales · Leads')).toBeInTheDocument()
    expect(screen.queryByText(/No results/)).not.toBeInTheDocument()
    await act(async () => reply.resolve(answer([LEADS])))
    expect(screen.queryByText('Searching…')).not.toBeInTheDocument()
    expect(opt('Priya Sharma')).toBeInTheDocument()
  })

  it('says so when neither the pages nor the server have a match', async () => {
    stubFetch(() => answer([]))
    const { type } = setup()
    type('zzqq')
    expect(screen.queryByText(/No results/)).not.toBeInTheDocument()
    await wait(250)
    expect(screen.getByText('No results for "zzqq"')).toBeInTheDocument()
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('does not offer a group of a kind it cannot open', async () => {
    stubFetch(() =>
      answer([
        {
          kind: 'mystery',
          label: 'Mysteries',
          items: [{ id: 'm', title: 'Odd', detail: null, project_id: null }],
        },
        BUYERS,
      ]),
    )
    const { type } = setup()
    type('asha')
    await wait(250)
    expect(screen.queryByText('Mysteries')).not.toBeInTheDocument()
    expect(opt('Asha Rao')).toBeInTheDocument()
  })
})

describe('SearchDialog: keyboard and mouse', () => {
  async function withResults() {
    stubFetch(() => answer([LEADS]))
    const helpers = setup()
    helpers.type('leads')
    await wait(250)
    return helpers
  }

  it('highlights the first row and moves through pages and hits with the arrow keys', async () => {
    const { input } = await withResults()
    // Sales · Leads (page), Sales · Qualified Leads (page), Priya Sharma, Sharma Traders
    expect(options()).toHaveLength(4)
    expect(selected()).toEqual([options()[0]])
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(selected()).toEqual([options()[1]])
    expect(input).toHaveAttribute('aria-activedescendant', options()[1].id)
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(selected()).toEqual([options()[2]])
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(selected()).toEqual([options()[3]])
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(selected()).toEqual([options()[0]])
    fireEvent.keyDown(input, { key: 'ArrowUp' })
    expect(selected()).toEqual([options()[3]])
    fireEvent.keyDown(input, { key: 'ArrowUp' })
    expect(selected()).toEqual([options()[2]])
  })

  it('opens the highlighted row on Enter, closes and clears the text', async () => {
    const { input, onClose } = await withResults()
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(where()).toBe('/crm/sales/leads/l1')
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(input.value).toBe('')
  })

  it('opens the first row on Enter when the arrows were not used', async () => {
    const { input } = await withResults()
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(where()).toBe('/crm/sales/leads')
  })

  it('opens the first page on Enter even before the server has answered', () => {
    stubFetch(() => new Promise<Response>(() => undefined))
    const { type, input } = setup()
    type('owners')
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(where()).toBe('/crm/bookings/owners')
  })

  it('does nothing on Enter when there is nothing to open', async () => {
    stubFetch(() => answer([]))
    const { type, input, onClose } = setup()
    type('zzqq')
    await wait(250)
    fireEvent.keyDown(input, { key: 'Enter' })
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(onClose).not.toHaveBeenCalled()
    expect(where()).toBe('/')
  })

  it('closes on Escape', async () => {
    const { input, onClose } = await withResults()
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(onClose).toHaveBeenCalled()
  })

  it('follows the mouse and opens the right route on click', async () => {
    stubFetch(() => answer([LEADS, BUYERS, UNITS]))
    const { type, input, onClose } = setup()
    type('a')
    type('asha')
    await wait(250)
    const buyer = opt('Asha Rao')
    fireEvent.mouseMove(buyer)
    expect(selected()).toEqual([buyer])
    fireEvent.click(buyer)
    expect(where()).toBe('/crm/owners/directory?q=Asha%20Rao&owner=c1')
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(input.value).toBe('')
  })

  it('opens a unit on the inventory page, by its number', async () => {
    stubFetch(() => answer([UNITS]))
    const { type } = setup()
    type('a-09')
    await wait(250)
    fireEvent.click(opt('A-0904'))
    expect(where()).toBe('/crm/inventory?unit=A-0904')
  })

  it('opens a page shortcut on click', () => {
    stubFetch(() => answer([]))
    setup()
    fireEvent.click(opt('Marketing · Partner commission rules'))
    expect(where()).toBe('/crm/marketing/partners/commission-rules')
  })

  it('finds all CRM sub-module shortcuts by query', () => {
    stubFetch(() => answer([]))
    const { type } = setup()
    type('Communication')
    expect(options().map((o) => o.textContent)).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Bookings · Communication'),
        expect.stringContaining('Owners · Communication'),
      ]),
    )
  })
})

describe('SearchDialog: requests that change or fail', () => {
  /** A server that answers each request only when told to, and honours an abort. */
  function slowServer() {
    const requests: { q: string; signal: AbortSignal; reply: (r: Response) => void }[] = []
    const fn = stubFetch(
      (url, init) =>
        new Promise<Response>((resolve, reject) => {
          const signal = init.signal as AbortSignal
          signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
          requests.push({
            q: new URL(url).searchParams.get('q') ?? '',
            signal,
            reply: resolve,
          })
        }),
    )
    return { requests, fn }
  }

  it('cancels the request of the text that was typed over', async () => {
    const { requests } = slowServer()
    const { type } = setup()
    type('sha')
    await wait(250)
    expect(requests).toHaveLength(1)
    expect(requests[0].signal.aborted).toBe(false)
    type('shar')
    expect(requests[0].signal.aborted).toBe(true)
    await wait(250)
    expect(requests).toHaveLength(2)
    await act(async () => requests[1].reply(answer([BUYERS])))
    expect(opt('Asha Rao')).toBeInTheDocument()
    expect(screen.queryByText('Searching…')).not.toBeInTheDocument()
  })

  it('cancels the request when the text drops below two characters or the dialog closes', async () => {
    const { requests } = slowServer()
    const onClose = vi.fn()
    const view = render(
      <MemoryRouter>
        <SearchDialog open onClose={onClose} />
      </MemoryRouter>,
    )
    const input = screen.getByLabelText('Search')
    fireEvent.change(input, { target: { value: 'sha' } })
    await wait(250)
    fireEvent.change(input, { target: { value: 's' } })
    expect(requests[0].signal.aborted).toBe(true)
    expect(screen.queryByText('Searching…')).not.toBeInTheDocument()
    fireEvent.change(input, { target: { value: 'shar' } })
    await wait(250)
    view.rerender(
      <MemoryRouter>
        <SearchDialog open={false} onClose={onClose} />
      </MemoryRouter>,
    )
    expect(requests[1].signal.aborted).toBe(true)
  })

  it('ignores an answer that arrives after the text changed', async () => {
    const first = deferred<Response>()
    const second = deferred<Response>()
    const replies = [first, second]
    // This server does not honour the abort, so the old answer really does arrive late.
    stubFetch(() => (replies.shift() as typeof first).promise)
    const { type } = setup()
    type('sha')
    await wait(250)
    type('shar')
    await wait(250)
    await act(async () => second.resolve(answer([BUYERS])))
    expect(opt('Asha Rao')).toBeInTheDocument()
    await act(async () => first.resolve(answer([LEADS])))
    expect(opt('Asha Rao')).toBeInTheDocument()
    expect(findOpt('Priya Sharma')).toBeUndefined()
  })

  it('shows a small notice and keeps the page matches when the search fails', async () => {
    stubFetch(() => json(apiError('server_error', 'Boom'), 500))
    const { type } = setup()
    type('leads')
    await wait(250)
    expect(screen.getByText('Search is unavailable right now')).toBeInTheDocument()
    expect(opt('Sales · Leads')).toBeInTheDocument()
    expect(screen.queryByText('Searching…')).not.toBeInTheDocument()
    expect(screen.queryByText(/No results/)).not.toBeInTheDocument()
  })

  it('copes with a server that has no search yet (404)', async () => {
    stubFetch(() => json(apiError('not_found', 'Not found'), 404))
    const { type, input } = setup()
    type('zzqq')
    await wait(250)
    expect(screen.getByText('Search is unavailable right now')).toBeInTheDocument()
    expect(screen.queryByText(/No results/)).not.toBeInTheDocument()
    // The dialog still works: the next text searches again.
    type('leads')
    await wait(250)
    expect(opt('Sales · Leads')).toBeInTheDocument()
    expect(input).toBeInTheDocument()
  })

  it('copes with no network', async () => {
    stubFetch(() => {
      throw new TypeError('Failed to fetch')
    })
    const { type } = setup()
    type('leads')
    await wait(250)
    expect(screen.getByText('Search is unavailable right now')).toBeInTheDocument()
    expect(opt('Sales · Leads')).toBeInTheDocument()
  })

  it('copes with an answer that is not the expected shape', async () => {
    stubFetch(() => json({}))
    const { type } = setup()
    type('zzqq')
    await wait(250)
    expect(screen.getByText('No results for "zzqq"')).toBeInTheDocument()
  })
})

describe('SearchDialog in the app', () => {
  it('opens with Ctrl+K and from the header button', () => {
    vi.useRealTimers()
    stubFetch(() => answer([]))
    window.history.pushState({}, '', '/dashboard')
    render(
      <AppProviders>
        <App />
      </AppProviders>,
    )
    expect(screen.queryByRole('dialog', { name: 'Search or jump to' })).not.toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    expect(screen.getByRole('dialog', { name: 'Search or jump to' })).toBeInTheDocument()
    fireEvent.keyDown(screen.getByLabelText('Search'), { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Search or jump to' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Search or jump to' }))
    expect(screen.getByLabelText('Search')).toBeInTheDocument()
    fireEvent.click(opt('Marketing'))
    expect(window.location.pathname).toBe('/crm/marketing')
    expect(screen.queryByRole('dialog', { name: 'Search or jump to' })).not.toBeInTheDocument()
  })
})
