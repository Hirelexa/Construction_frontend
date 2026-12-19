import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { bodyOf, mockApi } from '../../../test/mockApi'
import type { ApiArea, ApiTower, Slot } from './api'
import { defaultLayout, gridRows, levelsOf, parseLayout } from './levelGrid'
import ElevationGrid from './ElevationGrid'
import ParkingCard from './ParkingCard'

const P = '/projects/pid'

beforeEach(() => {
  window.localStorage.clear()
  startSession(
    {
      id: 'u1',
      name: 'Praveena K',
      email: 'praveena@example.com',
      roleLabel: 'Administrator',
      organization: 'Demo Constructions',
      projects: 'All projects',
      permissions: ['inventory:manage'],
    },
    'test-access-token',
    900,
  )
})

const tower: ApiTower = { id: 't1', name: 'A', floors: 3, parking_levels: 2, sort_order: 0 }
const area = (layout: ApiArea['layout'] = {}): ApiArea => ({
  id: 'a1',
  name: 'A parking',
  tower_id: 't1',
  sort_order: 0,
  layout,
})
const bay = (n: number, level: string, extra: Partial<Slot> = {}): Slot => ({
  id: `s${n}`,
  areaId: 'a1',
  area: 'A parking',
  bay: n,
  level,
  vehicle: 'car',
  size: null,
  status: 'free',
  unitId: null,
  unitNumber: null,
  price: null,
  version: 1,
  ...extra,
})
// B1 has bays 1-6, B2 has bays 7-10.
const SLOTS = [1, 2, 3, 4, 5, 6]
  .map((n) => bay(n, 'B1'))
  .concat([7, 8, 9, 10].map((n) => bay(n, 'B2')))

describe('laying out a level', () => {
  it('cuts the bays into rows with the driveway after every N rows', () => {
    const rows = gridRows([1, 2, 3, 4, 5, 6, 7], { bays_per_row: 2, driveway_after: 2 })
    expect(rows).toEqual([[1, 2], [3, 4], 'driveway', [5, 6], [7]])
    expect(gridRows([1, 2, 3], { bays_per_row: 2, driveway_after: 0 })).toEqual([[1, 2], [3]])
    expect(gridRows([1, 2], { bays_per_row: 2, driveway_after: 1 })).toEqual([[1, 2]])
  })

  it('draws an unsaved level in two rows round a driveway, as before', () => {
    expect(defaultLayout(10)).toEqual({ bays_per_row: 5, driveway_after: 1 })
    expect(defaultLayout(0)).toEqual({ bays_per_row: 1, driveway_after: 1 })
  })

  it('lists the levels of a tower in order, including one with no bays yet', () => {
    expect(levelsOf(area(), [bay(1, 'B2')], [{ ...tower, parking_levels: 3 }])).toEqual([
      'B1',
      'B2',
      'B3',
    ])
    expect(levelsOf(undefined, SLOTS, [tower])).toEqual([])
  })

  it('reads the two layout fields', () => {
    expect(parseLayout('4', '1')).toEqual({ layout: { bays_per_row: 4, driveway_after: 1 } })
    expect(parseLayout('4', '0')).toEqual({ layout: { bays_per_row: 4, driveway_after: 0 } })
    expect(parseLayout('0', '1')).toHaveProperty('error')
    expect(parseLayout('51', '1')).toHaveProperty('error')
    expect(parseLayout('', '1')).toHaveProperty('error')
    expect(parseLayout('4', '')).toHaveProperty('error')
  })
})

const renderCard = (props: { canManage?: boolean; areaLayout?: ApiArea['layout'] } = {}) => {
  const onChanged = vi.fn()
  render(
    <AppProviders>
      <ParkingCard
        projectId="pid"
        areas={[area(props.areaLayout)]}
        towers={[tower]}
        slots={SLOTS}
        selectedId=""
        flatsWithParking={0}
        canManage={props.canManage ?? true}
        onChanged={onChanged}
      />
    </AppProviders>,
  )
  return onChanged
}

const MEDIA = { [`${P}/inventory-media?kind=parking_layout&limit=100`]: { body: { items: [] } } }

describe('the parking card', () => {
  it('shows one level at a time, each numbered from 001', () => {
    mockApi(MEDIA)
    renderCard({ canManage: false })
    expect(screen.getByRole('heading', { name: /A parking · B1 · 6 bays/ })).toBeInTheDocument()
    expect(screen.getByTitle(/^B1-001 · bay 1/)).toBeInTheDocument()
    expect(screen.getByTitle(/^B1-006 · bay 6/)).toBeInTheDocument()
    expect(screen.queryByTitle(/^B2-/)).toBeNull()
    fireEvent.click(within(screen.getByRole('group', { name: 'Parking level' })).getByText('B2'))
    expect(screen.getByRole('heading', { name: /A parking · B2 · 4 bays/ })).toBeInTheDocument()
    expect(screen.getByTitle(/^B2-001 · bay 7/)).toBeInTheDocument()
    expect(screen.getByTitle(/^B2-004 · bay 10/)).toBeInTheDocument()
  })

  it('draws the saved layout of the level', () => {
    mockApi(MEDIA)
    renderCard({ canManage: false, areaLayout: { B1: { bays_per_row: 3, driveway_after: 0 } } })
    // 6 bays in rows of 3 and no driveway.
    expect(screen.queryByText('Driveway →')).toBeNull()
    const first = screen.getByTitle(/^B1-001/).parentElement
    expect(first?.children).toHaveLength(3)
  })

  it('offers no editing to someone who cannot manage inventory', () => {
    mockApi(MEDIA)
    renderCard({ canManage: false })
    expect(screen.queryByRole('button', { name: /Edit layout/ })).toBeNull()
  })

  it('saves the layout of the level being edited, and only that level', async () => {
    const { calls } = mockApi({
      ...MEDIA,
      [`${P}/parking-areas/a1/levels/B1/layout`]: { body: { id: 'a1' } },
    })
    const onChanged = renderCard()
    fireEvent.click(screen.getByRole('button', { name: /Edit layout/ }))
    fireEvent.change(screen.getByLabelText('Bays per row'), { target: { value: '2' } })
    // The grid redraws while the number is typed: 6 bays, 2 a row, a driveway after row 1.
    expect(screen.getByTitle(/^B1-001/).parentElement?.children).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Save B1 layout' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    const put = calls.find((c) => c.init.method === 'PUT')
    expect(put && bodyOf(put)).toEqual({ bays_per_row: 2, driveway_after: 1 })
  })

  it('refuses a layout it cannot read before asking the server', () => {
    const { calls } = mockApi(MEDIA)
    renderCard()
    fireEvent.click(screen.getByRole('button', { name: /Edit layout/ }))
    fireEvent.change(screen.getByLabelText('Bays per row'), { target: { value: '0' } })
    expect(screen.getByText(/Bays per row: a whole number/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save B1 layout' })).toBeDisabled()
    expect(calls.some((c) => c.init.method === 'PUT')).toBe(false)
  })

  it('adds bays to the level being viewed', async () => {
    const { calls } = mockApi({
      ...MEDIA,
      [`${P}/parking-areas/a1/levels/B2/bays`]: { status: 201, body: { added: 3 } },
    })
    const onChanged = renderCard()
    fireEvent.click(within(screen.getByRole('group', { name: 'Parking level' })).getByText('B2'))
    fireEvent.click(screen.getByRole('button', { name: /Edit layout/ }))
    fireEvent.change(screen.getByLabelText('Add bays'), { target: { value: '3' } })
    fireEvent.click(screen.getByRole('button', { name: 'Bike' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add to B2' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    const post = calls.find((c) => c.init.method === 'POST')
    expect(post && bodyOf(post)).toEqual({ count: 3, vehicle_type: 'bike' })
  })

  it('changes a bay: type and size, then offers it for sale', async () => {
    const { calls } = mockApi({
      ...MEDIA,
      [`${P}/parking-slots/s2/details`]: { body: { version: 2 } },
      [`${P}/parking-slots/s2`]: { body: { version: 3 } },
    })
    const onChanged = renderCard()
    fireEvent.click(screen.getByRole('button', { name: /Edit layout/ }))
    fireEvent.click(screen.getByRole('button', { name: 'B1-002' }))
    expect(screen.getByText(/· bay 2/)).toBeInTheDocument()
    fireEvent.click(within(screen.getByRole('group', { name: 'Bay is for' })).getByText('Bike'))
    fireEvent.change(screen.getByLabelText(/^Size/), { target: { value: ' 9 x 18 ft ' } })
    fireEvent.click(screen.getByRole('button', { name: 'For separate sale' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save bay' }))
    expect(await screen.findByText(/Enter the sale price/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Sale price (₹)'), { target: { value: '150000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save bay' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    const patches = calls.filter((c) => c.init.method === 'PATCH')
    expect(patches.map((c) => c.url.split('/parking-slots/')[1])).toEqual(['s2/details', 's2'])
    expect(bodyOf(patches[0])).toEqual({
      version: 1,
      vehicle_type: 'bike',
      size_label: '9 x 18 ft',
    })
    // The second call carries the version the first one returned.
    expect(bodyOf(patches[1])).toEqual({
      version: 2,
      status: 'separate_sale',
      sale_price: '150000',
    })
  })

  it('removes a free bay only on the second click, and an allotted one cannot be removed', async () => {
    const { calls } = mockApi({ ...MEDIA, [`${P}/parking-slots/s3`]: { status: 204, body: null } })
    const onChanged = renderCard()
    fireEvent.click(screen.getByRole('button', { name: /Edit layout/ }))
    fireEvent.click(screen.getByRole('button', { name: 'B1-003' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove bay' }))
    expect(calls.some((c) => c.init.method === 'DELETE')).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Click again to remove' }))
    await waitFor(() => expect(onChanged).toHaveBeenCalled())
    expect(calls.filter((c) => c.init.method === 'DELETE')).toHaveLength(1)
  })

  it('does not offer to remove an allotted bay', () => {
    mockApi(MEDIA)
    render(
      <AppProviders>
        <ParkingCard
          projectId="pid"
          areas={[area()]}
          towers={[tower]}
          slots={[bay(1, 'B1', { status: 'allotted', unitId: 'u9', unitNumber: 'A-101' })]}
          selectedId=""
          flatsWithParking={1}
          canManage
          onChanged={() => undefined}
        />
      </AppProviders>,
    )
    fireEvent.click(screen.getByRole('button', { name: /Edit layout/ }))
    fireEvent.click(screen.getByRole('button', { name: 'B1-001' }))
    expect(screen.getByText(/Allotted to flat A-101/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Remove bay/ })).toBeNull()
    expect(screen.queryByRole('group', { name: 'Bay is for' })).toBeNull()
  })
})

describe('the building view with a clubhouse', () => {
  it('draws a clubhouse by its own name, with no flats, open count or parking buttons', () => {
    const club: ApiTower = {
      id: 'c1',
      name: 'Clubhouse',
      floors: 2,
      kind: 'clubhouse',
      sort_order: 1,
    }
    render(
      <ElevationGrid
        towers={[tower, club]}
        units={[]}
        matches={() => true}
        selectedId=""
        onSelect={() => undefined}
        onParking={() => undefined}
      />,
    )
    expect(screen.getByText('Tower A')).toBeInTheDocument()
    expect(screen.getByText('Clubhouse', { selector: '.text-subheading' })).toBeInTheDocument()
    expect(screen.getByText(/2 floors · clubhouse \(no flats\)/)).toBeInTheDocument()
    // Only the tower, which has parking levels, offers to edit its parking.
    expect(screen.getAllByRole('button', { name: /parking/i })).toHaveLength(1)
  })
})
