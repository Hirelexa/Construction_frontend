import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./plans/generated/FloorPlan3D', () => ({
  default: ({ title }: { title: string }) => <div role="img" aria-label={title} />,
}))
import App from '../../../app/App'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { resetProject } from '../../../shared/project/project'
import { apiError, bodyOf, mockApi, type Call } from '../../../test/mockApi'

const P = '/projects/pid'
const PROJECTS = '/projects?limit=20&offset=0'
const STATUS: Record<string, string> = {}
// A-0101 is a 2 BHK, A-0102 a 1 BHK (no floor plan page) and A-0201 a 3 BHK.
const TYPE: Record<string, string> = { u1: 'k1', u2: 'k3', u3: 'k2' }

const row = (id: string, number: string, floor: number, position: number) => ({
  id,
  number,
  tower_id: 't1',
  unit_type_id: TYPE[id],
  floor,
  position,
  facing: 'East',
  status: STATUS[id],
  saleable_area: '1100.00',
  price: '6750000.00',
})
const grid = () => ({
  items: [row('u1', 'A-0101', 1, 1), row('u2', 'A-0102', 1, 2), row('u3', 'A-0201', 2, 1)],
  total: 3,
  limit: 1000,
  offset: 0,
})
const detail = (id: string) => ({
  ...grid().items.find((u) => u.id === id),
  tower_name: 'A',
  unit_type_name: '2 BHK',
  view_label: 'Garden',
  carpet_area: '900.00',
  base_rate: '6000.00',
  floor_rise_amount: '100000.00',
  view_charge_amount: '50000.00',
  version: 1,
  price_breakup: {
    base: '6600000.00',
    floor_rise: '100000.00',
    view_charge: '50000.00',
    total: '6750000.00',
  },
  parking_slots: [
    { area_name: 'Basement 1', bay_number: 1, id: 's1', area_id: 'a1', status: 'allotted' },
  ].filter(() => id === 'u1'),
  hold:
    id === 'u3'
      ? {
          id: 'h1',
          held_by_label: 'Sia Sales',
          note: null,
          expires_at: '2026-11-22T09:30:00Z',
          extended: false,
        }
      : null,
  server_time: '2026-11-20T09:30:00Z',
})
const stats = () => ({
  group_by: 'status',
  total: 3,
  rows: ['not_released', 'open', 'hold', 'booked', 'registered'].map((key) => ({
    key,
    label: key,
    count: Object.values(STATUS).filter((s) => s === key).length,
  })),
})
const slot = (id: string, bay: number, unit: string | null) => ({
  id,
  area_id: 'a1',
  area_name: 'Basement 1',
  bay_number: bay,
  status: unit ? 'allotted' : 'free',
  unit_id: unit ? 'u1' : null,
  unit_number: unit,
  sale_price: null,
  version: 1,
})
const done = (action: string) => ({
  body: { action, changed: 1, skipped: 0, changed_units: [], skipped_units: [] },
})

type Routes = NonNullable<Parameters<typeof mockApi>[0]>
const routes = (over: Routes = {}): Routes => ({
  [PROJECTS]: { body: { items: [{ id: 'pid', name: 'Cedar' }], total: 1, limit: 100, offset: 0 } },
  [`${P}/structure`]: {
    body: {
      towers: [{ id: 't1', name: 'A', floors: 2, sort_order: 0 }],
      unit_types: [
        { id: 'k1', name: '2 BHK', bedrooms: 2, sort_order: 0 },
        { id: 'k2', name: '3 BHK', bedrooms: 3, sort_order: 1 },
        { id: 'k3', name: '1 BHK', bedrooms: 1, sort_order: 2 },
      ],
      parking_areas: [{ id: 'a1', name: 'Basement 1', sort_order: 0 }],
    },
  },
  [`${P}/units?view=grid&limit=1000&offset=0`]: () => ({ body: grid() }),
  [`${P}/units?view=grid&limit=20&offset=0&status=open&status=not_released&status=hold&status=booked&status=registered&unit_type_id=k1&unit_type_id=k2&unit_type_id=k3&facing=East`]:
    () => ({ body: { ...grid(), limit: 20, offset: 0 } }),
  // The full list: the pricing the side panel shows while a flat is only hovered.
  [`${P}/units?view=full&limit=100&offset=0`]: () => ({
    body: {
      ...grid(),
      limit: 100,
      items: grid().items.map((u) => ({
        ...u,
        tower_name: 'A',
        unit_type_name: '2 BHK',
        view_label: 'Garden',
        carpet_area: '950.00',
        base_rate: '6000.00',
        floor_rise_amount: '100000.00',
        view_charge_amount: '50000.00',
        version: 1,
      })),
    },
  }),
  [`${P}/parking-slots?limit=100&offset=0`]: {
    body: {
      items: [slot('s1', 1, 'A-0101'), slot('s2', 2, null)],
      total: 2,
      limit: 100,
      offset: 0,
    },
  },
  [`${P}/units/stats?group_by=status`]: () => ({ body: stats() }),
  [`${P}/units/u1`]: () => ({ body: detail('u1') }),
  [`${P}/units/u1/floor-plan`]: {
    body: {
      unit_id: 'u1',
      unit_number: 'A-0101',
      unit_type_name: '2 BHK',
      source: 'flat',
      carpet_area: '800.00',
      total_sqft: 700,
      rooms: [
        { name: 'Living Room', kind: 'living', sqft: 250 },
        { name: 'Kitchen', kind: 'kitchen', sqft: 100 },
        { name: 'Master Bedroom', kind: 'bedroom', sqft: 180 },
        { name: 'Bathroom 1', kind: 'bathroom', sqft: 50 },
        { name: 'Bedroom 2', kind: 'bedroom', sqft: 120 },
      ],
    },
  },
  [`${P}/units/u3/floor-plan`]: {
    status: 404,
    body: apiError('not_found', 'No floor plan parameters for A-0201 or its type.'),
  },
  [`${P}/units/u2`]: () => ({ body: detail('u2') }),
  [`${P}/units/u3`]: () => ({ body: detail('u3') }),
  ...over,
})

const transitions = (calls: Call[]) => calls.filter((c) => c.url.endsWith('/units/transitions'))

function renderAt(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

const signInWith = (permissions: string[]) =>
  startSession(
    {
      id: 'u1',
      name: 'Praveena K',
      email: 'praveena@example.com',
      roleLabel: 'Administrator',
      organization: 'Demo Constructions',
      projects: 'All projects',
      permissions,
    },
    'test-access-token',
    900,
  )

beforeEach(() => {
  Object.assign(STATUS, { u1: 'open', u2: 'not_released', u3: 'hold' })
  window.localStorage.clear()
  resetProject()
  signInWith(['inventory:view', 'inventory:open', 'inventory:hold'])
})

describe('Inventory page', () => {
  it('shows the flats, the parking and the price breakup from the server', async () => {
    mockApi(routes())
    renderAt('/inventory?unit=A-0101')
    expect(await screen.findByRole('heading', { name: 'A-0101' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'A-0102 Not released' })).toBeInTheDocument()
    expect(await screen.findByText('₹67,50,000')).toBeInTheDocument()
    expect(await screen.findByText('Comes with parking Basement 1 · bay 1')).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Open for booking' })).toBeChecked()
  })

  it('shows only the clicked flat in the side panel, however many are clicked', async () => {
    mockApi(routes())
    renderAt('/inventory?unit=A-0101')
    expect(await screen.findByRole('heading', { name: 'A-0101' })).toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: 'List' })[0])
    expect(await within(screen.getByRole('table')).findByText('A-0102')).toBeInTheDocument()
    for (const number of ['A-0102', 'A-0201', 'A-0101', 'A-0102']) {
      fireEvent.click(within(screen.getByRole('table')).getByText(number))
      expect(await screen.findByRole('heading', { name: number })).toBeInTheDocument()
      expect(screen.getAllByText('Selected flat')).toHaveLength(1)
      expect(screen.getAllByRole('heading', { level: 2, name: /^[A-Z]-\d{4}$/ })).toHaveLength(1)
    }
  })

  it('previews a hovered flat in the side panel and returns to the selected one', async () => {
    mockApi(routes())
    renderAt('/inventory?unit=A-0101')
    expect(await screen.findByRole('heading', { name: 'A-0101' })).toBeInTheDocument()
    const cell = screen.getByRole('button', { name: /^A-0201 / })
    fireEvent.mouseEnter(cell)
    expect(await screen.findByRole('heading', { name: 'A-0201' })).toBeInTheDocument()
    fireEvent.mouseLeave(cell.closest('.thin-scroll')!)
    expect(await screen.findByRole('heading', { name: 'A-0101' })).toBeInTheDocument()
  })

  it('fills the panel from the full list while the flat is hovered', async () => {
    // The flat's own detail never answers: what shows comes from the one list of every flat.
    mockApi(routes({ [`${P}/units/u3`]: () => new Promise(() => {}) }))
    renderAt('/inventory?unit=A-0101')
    expect(await screen.findByRole('heading', { name: 'A-0101' })).toBeInTheDocument()
    fireEvent.mouseEnter(screen.getByRole('button', { name: /^A-0201 / }))
    expect(screen.getByRole('heading', { name: 'A-0201' })).toBeInTheDocument()
    expect((await screen.findAllByText('950 sq ft')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('₹6,000 / sq ft').length).toBeGreaterThan(0)
  })

  it('asks nothing about a flat the pointer only sweeps over', async () => {
    const { calls } = mockApi(routes())
    renderAt('/inventory?unit=A-0101')
    expect(await screen.findByRole('heading', { name: 'A-0101' })).toBeInTheDocument()
    const cell = screen.getByRole('button', { name: /^A-0201 / })
    fireEvent.mouseEnter(cell)
    fireEvent.mouseLeave(cell.closest('.thin-scroll')!)
    await waitFor(() => expect(calls.some((c) => c.url.includes('view=full'))).toBe(true))
    await new Promise((r) => setTimeout(r, 300))
    expect(calls.some((c) => c.url.includes('/units/u3'))).toBe(false)
    expect(calls.some((c) => c.url.includes('unit_id=u3'))).toBe(false)
  })

  it.each([
    ['A-0101', '2 BHK', '/crm/inventory/plans/2bhk'],
    ['A-0201', '3 BHK', '/crm/inventory/plans/3bhk'],
  ])('opens the floor plan page of %s, a %s, on a double click', async (number, label, path) => {
    mockApi(routes())
    renderAt('/inventory')
    await screen.findByRole('heading', { name: 'Tower elevations' })
    fireEvent.doubleClick(screen.getByRole('button', { name: new RegExp(`^${number} `) }))
    await waitFor(() => expect(window.location.pathname).toBe(path))
    expect(window.location.search).toBe(`?unit=${number}`)
    expect(await screen.findByRole('heading', { name: `${label} floor plan` })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: number })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('link', { name: /Back to units/ }))
    expect(await screen.findByRole('heading', { name: 'Tower elevations' })).toBeInTheDocument()
    expect(window.location.search).toBe(`?unit=${number}`)
  })

  it("draws a selected flat's plan from its room sizes", async () => {
    mockApi(routes())
    renderAt('/inventory/plans/2bhk?unit=A-0101')
    const plan = await screen.findByRole('img', { name: 'A-0101 floor plan, generated' })
    for (const room of ['Living Room', 'Kitchen', 'Master Bedroom', 'Bathroom 1', 'Bedroom 2']) {
      expect(within(plan).getByText(room)).toBeInTheDocument()
    }
    expect(screen.getByText('700 sq ft')).toBeInTheDocument()
    expect(
      screen.getByText(/this flat's own entry in the floor plan parameter file/),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '3D' }))
    expect(
      await screen.findByRole('img', { name: 'A-0101 3D model, generated' }),
    ).toBeInTheDocument()
  })

  it('shows the standard plan when the parameter file has no rooms for the flat', async () => {
    mockApi(routes())
    renderAt('/inventory/plans/3bhk?unit=A-0201')
    const picture = await screen.findByRole('img', { name: /^3 BHK floor plan:/ })
    expect(picture).toHaveAttribute('src', expect.stringMatching(/3bhk\.jpg/))
    expect(screen.queryByRole('img', { name: /generated/ })).not.toBeInTheDocument()
  })

  it.each([
    ['2bhk', '2 BHK'],
    ['3bhk', '3 BHK'],
  ])('switches the %s plan between its 2D and 3D pictures', async (plan, label) => {
    mockApi(routes())
    renderAt(`/inventory/plans/${plan}`)
    // Wait for the flats to load (the page remounts once the project resolves).
    expect(await screen.findByText('Open for booking')).toBeInTheDocument()
    const picture = () => screen.getByRole('img', { name: new RegExp(`^${label} `) })
    expect(picture()).toHaveAttribute('src', expect.stringMatching(new RegExp(`${plan}\\.jpg`)))
    fireEvent.click(screen.getByRole('button', { name: '3D' }))
    expect(picture()).toHaveAttribute('src', expect.stringContaining(`${plan}-3d`))
    expect(picture()).toHaveAccessibleName(new RegExp(`^${label} 3D view`))
    fireEvent.click(screen.getByRole('button', { name: '2D' }))
    expect(picture()).toHaveAttribute('src', expect.stringMatching(new RegExp(`${plan}\\.jpg`)))
  })

  it('shows the 2D plan, the 3D plan and the parking lot in the customer brochure', async () => {
    mockApi(routes())
    renderAt('/inventory?unit=A-0101')
    expect(await screen.findByRole('heading', { name: 'A-0101' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Customer view' }))
    const brochure = await screen.findByRole('dialog')
    expect(within(brochure).getByAltText('2 BHK floor plan, 2D')).toHaveAttribute(
      'src',
      expect.stringMatching(/2bhk\.jpg/),
    )
    expect(within(brochure).getByAltText('2 BHK floor plan, 3D')).toHaveAttribute(
      'src',
      expect.stringMatching(/2bhk-3d\.jpg/),
    )
    expect(within(brochure).getByAltText('Covered parking bay')).toBeInTheDocument()
    expect(within(brochure).queryByText(/Parking Grid/)).not.toBeInTheDocument()
  })

  it('takes Book this flat to the floor plan page', async () => {
    signInWith(['inventory:view', 'inventory:book'])
    mockApi(routes())
    renderAt('/inventory?unit=A-0101')
    expect(await screen.findByText('₹67,50,000')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Book this flat' }))
    await waitFor(() => expect(window.location.pathname).toBe('/crm/inventory/plans/2bhk'))
    expect(window.location.search).toBe('?unit=A-0101')
  })

  it('takes Proceed to Booking in the customer brochure to the floor plan page', async () => {
    signInWith(['inventory:view', 'inventory:book'])
    mockApi(routes())
    renderAt('/inventory?unit=A-0101')
    expect(await screen.findByText('₹67,50,000')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Customer view' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Proceed to Booking' }))
    await waitFor(() => expect(window.location.pathname).toBe('/crm/inventory/plans/2bhk'))
    expect(window.location.search).toBe('?unit=A-0101')
  })

  it('only selects a 2 BHK flat on a single click', async () => {
    mockApi(routes())
    renderAt('/inventory?unit=A-0102')
    expect(await screen.findByRole('heading', { name: 'A-0102' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^A-0101 / }))
    expect(await screen.findByRole('heading', { name: 'A-0101' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/crm/inventory')
  })

  it('only selects a flat that has no floor plan page', async () => {
    mockApi(routes())
    renderAt('/inventory?unit=A-0101')
    expect(await screen.findByRole('heading', { name: 'A-0101' })).toBeInTheDocument()
    fireEvent.doubleClick(screen.getByRole('button', { name: /^A-0102 / }))
    expect(await screen.findByRole('heading', { name: 'A-0102' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/crm/inventory')
  })

  it('never shows a flat on the plan page of another configuration', async () => {
    mockApi(routes())
    renderAt('/inventory/plans/2bhk?unit=A-0201')
    // Wait for the flats to load (the page remounts once the project resolves).
    expect(await screen.findByText('Open for booking')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '2 BHK floor plan' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'A-0201' })).not.toBeInTheDocument()
  })

  it('holds a flat back with a transition, then shows the new status', async () => {
    const { calls } = mockApi(
      routes({
        [`${P}/units/transitions`]: () => {
          STATUS.u1 = 'not_released'
          return done('hold_back')
        },
      }),
    )
    renderAt('/inventory?unit=A-0101')
    fireEvent.click(await screen.findByRole('switch', { name: 'Open for booking' }))
    await waitFor(() =>
      expect(screen.getByRole('switch', { name: 'Open for booking' })).not.toBeChecked(),
    )
    expect(bodyOf(transitions(calls)[0])).toEqual({ action: 'hold_back', unit_ids: ['u1'] })
  })

  it('shows who holds a flat and lets the holder release it', async () => {
    const { calls } = mockApi(
      routes({
        [`${P}/units/transitions`]: () => {
          STATUS.u3 = 'open'
          return done('release')
        },
      }),
    )
    renderAt('/inventory?unit=A-0201')
    expect(await screen.findByText(/Held by Sia Sales until/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Release hold' }))
    expect(await screen.findByRole('button', { name: 'Hold this flat' })).toBeInTheDocument()
    expect(bodyOf(transitions(calls)[0])).toEqual({ action: 'release', unit_ids: ['u3'] })
  })

  it('opens the booking form here for a flat with no floor plan page', async () => {
    signInWith(['inventory:view', 'inventory:book'])
    STATUS.u2 = 'open'
    const bookable = {
      id: 'u2',
      number: 'A-0102',
      tower_name: 'A',
      unit_type_name: '1 BHK',
      floor: 1,
      saleable_area: '1100.00',
      carpet_area: '850.00',
      price: '6750000.00',
    }
    const { calls } = mockApi(
      routes({
        [`${P}/booking-drafts/mine`]: { body: null },
        [`${P}/units?status=open&q=A-0102&limit=20`]: { body: { items: [bookable] } },
        [`${P}/units?status=open&limit=20&offset=0`]: { body: { items: [] } },
        [`${P}/leads?limit=50`]: { body: { items: [], next_cursor: null } },
        [`${P}/bookings/terms`]: {
          body: { terms: [], custom: false, aos_days: 15, aos_share_percent: 20 },
        },
      }),
    )
    renderAt('/inventory?unit=A-0102')
    fireEvent.click(await screen.findByRole('button', { name: 'Book this flat' }))
    // The form replaces the "checking for a draft" dialog once the server has answered.
    await screen.findByRole('navigation', { name: 'Booking steps' })
    const modal = screen.getByRole('dialog', { name: 'New booking' })
    const picker = within(modal).getByRole('combobox', { name: 'Unit (available only)' })
    await waitFor(() => expect(picker).toHaveValue('u2'))
    expect(window.location.pathname).toBe('/crm/inventory')
    expect(calls.some((c) => c.url.includes('/sales/bookings'))).toBe(false)
  })

  it('does not offer booking to a role that cannot book', async () => {
    mockApi(routes())
    renderAt('/inventory?unit=A-0101')
    expect(await screen.findByRole('button', { name: 'Book this flat' })).toBeDisabled()
  })

  it('tells the person when the server refuses, and changes nothing', async () => {
    mockApi(
      routes({
        [`${P}/units/transitions`]: {
          status: 409,
          body: apiError('conflict', 'Another user already holds this flat.'),
        },
      }),
    )
    renderAt('/inventory?unit=A-0101')
    fireEvent.click(await screen.findByRole('button', { name: 'Hold this flat' }))
    expect(await screen.findByText('Another user already holds this flat.')).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Open for booking' })).toBeChecked()
  })

  it('does not offer changes without the permissions', async () => {
    signInWith(['inventory:view'])
    mockApi(routes())
    renderAt('/inventory?unit=A-0101')
    expect(await screen.findByRole('switch', { name: 'Open for booking' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Hold this flat' })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Open units for booking/ })).toBeDisabled()
  })

  it('opens every unreleased flat with one bulk transition', async () => {
    const { calls } = mockApi(
      routes({
        [`${P}/units/transitions`]: () => {
          STATUS.u2 = 'open'
          return done('open')
        },
      }),
    )
    renderAt('/inventory')
    fireEvent.click(await screen.findByRole('button', { name: /Open units for booking/ }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Tower A: 1 flats')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Open 1 flats' }))
    expect(await screen.findByText('1 flats opened for booking')).toBeInTheDocument()
    expect(bodyOf(transitions(calls)[0])).toEqual({
      action: 'open',
      filters: { status: ['not_released'] },
    })
  })

  it('lists the flats with their parking in the list view', async () => {
    const { calls } = mockApi(routes())
    renderAt('/inventory')
    await screen.findByRole('heading', { name: 'Tower elevations' })
    fireEvent.click(screen.getAllByRole('button', { name: 'List' })[0])
    expect(screen.getByRole('columnheader', { name: 'Parking' })).toBeInTheDocument()
    expect(await screen.findByText('Basement 1 · 1')).toBeInTheDocument()
    expect(calls.some((c) => c.url.includes('/units?view=grid&limit=20&offset=0'))).toBe(true)
  })

  it('sends you to setup when the organization has no project', async () => {
    mockApi({ [PROJECTS]: { body: { items: [], total: 0, limit: 100, offset: 0 } } })
    renderAt('/inventory')
    // With no project at all the app goes to setup rather than showing an empty page.
    await waitFor(() => expect(window.location.pathname).toBe('/setup'))
    expect(await screen.findByRole('heading', { name: /set up your project/i })).toBeInTheDocument()
  })

  it('shows the server message when loading fails', async () => {
    mockApi({
      [PROJECTS]: { status: 500, body: apiError('server_error', 'The database is down.') },
    })
    renderAt('/inventory')
    expect(await screen.findByText('The database is down.')).toBeInTheDocument()
  })
})
