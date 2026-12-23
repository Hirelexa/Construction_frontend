import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import AppProviders from '../../../app/AppProviders'
import { ToastProvider } from '../../../shared/components'
import { startSession } from '../../../shared/auth/session'
import { bodyOf, mockApi } from '../../../test/mockApi'
import type { ApiTower } from './api'
import ElevationGrid from './ElevationGrid'
import ParkingPricesCard from './ParkingPricesCard'
import TowerParkingModal from './TowerParkingModal'

const P = '/projects/pid'
const STRUCTURE = `${P}/structure`
const structure = (prices: { id: string; code: string; price: string; sort_order: number }[]) => ({
  towers: [],
  unit_types: [],
  parking_areas: [],
  parking_prices: prices,
  parking_summary: [],
})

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

const renderCard = () =>
  render(
    <AppProviders>
      <ParkingPricesCard projectId="pid" canManage />
    </AppProviders>,
  )

describe('parking prices', () => {
  it('lists the packages with their prices', async () => {
    mockApi({
      [STRUCTURE]: {
        body: structure([
          { id: 'o1', code: 'B1', price: '250000.00', sort_order: 0 },
          { id: 'o2', code: 'B1+B2', price: '450000.00', sort_order: 0 },
        ]),
      },
    })
    renderCard()
    expect(await screen.findByText('B1 + B2')).toBeInTheDocument()
    expect(screen.getByText('₹2,50,000')).toBeInTheDocument()
    expect(screen.getByText('₹4,50,000')).toBeInTheDocument()
  })

  it('adds a package, writing the code the way the server keeps it', async () => {
    const { calls } = mockApi({
      [STRUCTURE]: { body: structure([]) },
      [`${P}/parking-prices`]: {
        status: 201,
        body: { id: 'o3', code: 'B2+B2', price: '400000', sort_order: 0 },
      },
    })
    renderCard()
    fireEvent.change(await screen.findByLabelText('Package'), { target: { value: 'b2 + b2' } })
    fireEvent.change(screen.getByLabelText('Price (₹)'), { target: { value: '4,00,000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add package' }))
    await waitFor(() => expect(calls.some((c) => c.init.method === 'POST')).toBe(true))
    const post = calls.find((c) => c.init.method === 'POST')
    expect(post && bodyOf(post)).toEqual({ code: 'B2+B2', price: '400000' })
  })

  it('refuses a package it cannot read before asking the server', async () => {
    const { calls } = mockApi({ [STRUCTURE]: { body: structure([]) } })
    renderCard()
    fireEvent.change(await screen.findByLabelText('Package'), { target: { value: 'C9' } })
    fireEvent.change(screen.getByLabelText('Price (₹)'), { target: { value: '100' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add package' }))
    expect(await screen.findByText(/level of each car/)).toBeInTheDocument()
    expect(calls.some((c) => c.init.method === 'POST')).toBe(false)
  })
})

describe('the building view', () => {
  const tower = { id: 't1', name: 'A', floors: 2, parking_levels: 2, sort_order: 0 }
  const level = (code: string, free: number, allotted: number) => ({
    area_id: 'a1',
    tower_id: 't1',
    level_code: code,
    total: free + allotted,
    free,
    allotted,
    separate_sale: 0,
  })

  it('shows the basement levels under the floors, with their bays free and allotted', () => {
    render(
      <ElevationGrid
        towers={[tower]}
        units={[]}
        matches={() => true}
        selectedId=""
        onSelect={() => undefined}
        parking={[level('B1', 4, 2), level('B2', 6, 0)]}
      />,
    )
    const group = screen.getByRole('group', { name: /parking/ })
    expect(group).toHaveTextContent('B1')
    expect(group).toHaveTextContent('4 free · 2 allotted')
    expect(group).toHaveTextContent('B2')
    expect(group).toHaveTextContent('6 free · 0 allotted')
  })

  it('says so when a level has no bays yet, and draws nothing for a tower without parking', () => {
    const { rerender } = render(
      <ElevationGrid
        towers={[tower]}
        units={[]}
        matches={() => true}
        selectedId=""
        onSelect={() => undefined}
      />,
    )
    expect(screen.getAllByText('no bays yet')).toHaveLength(2)
    rerender(
      <ElevationGrid
        towers={[{ ...tower, parking_levels: 0 }]}
        units={[]}
        matches={() => true}
        selectedId=""
        onSelect={() => undefined}
      />,
    )
    expect(screen.queryByRole('group', { name: /parking/ })).not.toBeInTheDocument()
  })
})

describe('parking for a tower that already exists', () => {
  const noParking: ApiTower = { id: 't1', name: 'A', floors: 2, parking_levels: 0, sort_order: 0 }
  const withParking = { ...noParking, parking_levels: 2 }
  const summary = [
    {
      area_id: 'a1',
      tower_id: 't1',
      level_code: 'B1',
      total: 4,
      free: 4,
      allotted: 0,
      separate_sale: 0,
    },
    {
      area_id: 'a1',
      tower_id: 't1',
      level_code: 'B2',
      total: 2,
      free: 1,
      allotted: 1,
      separate_sale: 0,
    },
  ]
  const grid = (tower: ApiTower, onParking: (t: ApiTower) => void) => (
    <ElevationGrid
      towers={[tower]}
      units={[]}
      matches={() => true}
      selectedId=""
      onSelect={() => undefined}
      onParking={onParking}
    />
  )

  it('offers to add parking under a tower that has none, and to edit it when it has', () => {
    const opened: string[] = []
    const { rerender } = render(grid(noParking, (t) => opened.push(t.id)))
    fireEvent.click(screen.getByRole('button', { name: '+ Add parking' }))
    expect(opened).toEqual(['t1'])
    expect(screen.queryByRole('button', { name: 'Edit parking' })).not.toBeInTheDocument()
    rerender(grid(withParking, (t) => opened.push(t.id)))
    expect(screen.queryByRole('button', { name: '+ Add parking' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Edit parking' }))
    expect(opened).toEqual(['t1', 't1'])
  })

  const renderModal = (tower: ApiTower, hasPrices = true) => {
    const done: string[] = []
    render(
      <AppProviders>
        <ToastProvider>
          <TowerParkingModal
            tower={tower}
            projectId="pid"
            summary={tower.parking_levels ? summary : []}
            hasPrices={hasPrices}
            onClose={() => done.push('closed')}
            onDone={() => done.push('done')}
          />
        </ToastProvider>
      </AppProviders>,
    )
    return done
  }

  it('sets a first level and sends the bays of each level, B1 first', async () => {
    const { calls } = mockApi({
      [`${P}/towers/t1/parking`]: {
        body: { tower: { id: 't1', parking_levels: 2 }, bays_added: 70 },
      },
    })
    const done = renderModal(noParking, false)
    fireEvent.change(screen.getByLabelText(/^B1 car bays/), { target: { value: '40' } })
    fireEvent.click(screen.getByRole('button', { name: /Add another level/ }))
    fireEvent.change(screen.getByLabelText(/^B2 car bays/), { target: { value: '30' } })
    expect(screen.getByText(/2 levels · 70 bays in all · 70 to add/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Save parking' }))
    await waitFor(() => expect(done).toEqual(['done', 'closed']))
    const put = calls.find((c) => c.init.method === 'PUT')
    expect(put && bodyOf(put)).toEqual({ levels: [40, 30] })
    expect(await screen.findByText(/Next, set the parking prices/)).toBeInTheDocument()
  })

  it('starts from the bays each level has and does not let them go down', () => {
    mockApi({})
    renderModal(withParking)
    expect(screen.getByLabelText(/^B1 car bays/)).toHaveValue('4')
    expect(screen.getByLabelText(/^B2 car bays/)).toHaveValue('2')
    expect(screen.getByRole('button', { name: 'Save parking' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText(/^B1 car bays/), { target: { value: '3' } })
    expect(screen.getByText(/B1 already has 4 bays/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save parking' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText(/^B1 car bays/), { target: { value: '6' } })
    expect(screen.getByText(/2 to add/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save parking' })).toBeEnabled()
  })

  it('creates the bays from the flats after showing what will be added', async () => {
    const plan = {
      tower: { id: 't1', parking_levels: 2 },
      flats: 20,
      levels: 2,
      included_wanted: 20,
      extra_wanted: 10,
      included_have: 0,
      extra_have: 0,
      included_added: 20,
      extra_added: 10,
      unpriced_levels: ['B2'],
      applied: false,
    }
    const { calls } = mockApi({ [`${P}/towers/t1/parking-from-flats`]: { body: plan } })
    const done = renderModal(noParking, false)
    fireEvent.change(screen.getByLabelText('Basement levels'), { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText(/Price of each extra bay/), {
      target: { value: '40000' },
    })
    expect(
      await screen.findByText(/Will add 20 with the flats and 10 for sale/),
    ).toBeInTheDocument()
    expect(screen.getByText(/No price is listed for B2/)).toBeInTheDocument()
    const create = screen.getByRole('button', { name: 'Create 30 bays' })
    fireEvent.click(create)
    await waitFor(() => expect(done).toEqual(['done', 'closed']))
    const posts = calls.filter((c) => c.init.method === 'POST').map((c) => bodyOf(c))
    expect(posts[posts.length - 1]).toEqual({
      bays_per_flat: 1,
      extra_percent: 50,
      levels: 2,
      extra_price: '40000',
      preview: false,
    })
    expect(posts.some((b) => (b as { preview?: boolean }).preview === true)).toBe(true)
  })
})
