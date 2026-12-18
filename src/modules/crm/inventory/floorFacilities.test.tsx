import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { bodyOf, mockApi } from '../../../test/mockApi'
import type { ApiFloorFacility, ApiTower } from './api'
import ElevationGrid from './ElevationGrid'
import FloorFacilityModal, { type FloorTarget } from './FloorFacilityModal'

const P = '/projects/pid'
const club: ApiTower = { id: 'c1', name: 'Clubhouse', floors: 3, kind: 'clubhouse', sort_order: 0 }
const pool: ApiFloorFacility = {
  tower_id: 'c1',
  floor: 1,
  name: 'Swimming pool',
  kind: 'swimming_pool',
  notes: 'Open 6am to 10pm',
}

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

const grid = (onFacility?: () => void) =>
  render(
    <ElevationGrid
      towers={[club]}
      units={[]}
      matches={() => true}
      selectedId=""
      onSelect={() => undefined}
      facilities={[pool]}
      onFacility={onFacility}
    />,
  )

describe('what each clubhouse floor is, on the building', () => {
  it('shows a floor by its name, and the others by the building name', () => {
    grid()
    expect(screen.getByTitle(/^Swimming pool · Swimming pool · Open 6am/)).toBeInTheDocument()
    expect(screen.getAllByText('Clubhouse', { selector: 'span span' })).toHaveLength(2)
    expect(screen.queryByRole('button', { name: /floor 1/ })).toBeNull()
  })

  it('lets a manager click a floor, naming the ones that have no name yet', () => {
    const onFacility = vi.fn()
    grid(onFacility)
    expect(screen.getAllByText('+ Name this floor')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Clubhouse floor 1: Swimming pool' }))
    expect(onFacility).toHaveBeenCalledWith(club, 1, pool)
    fireEvent.click(screen.getByRole('button', { name: 'Clubhouse floor 2: not named' }))
    expect(onFacility).toHaveBeenLastCalledWith(club, 2, undefined)
  })
})

const renderModal = (target: FloorTarget, onDone = vi.fn()) => {
  render(
    <AppProviders>
      <FloorFacilityModal
        target={target}
        projectId="pid"
        onClose={() => undefined}
        onDone={onDone}
      />
    </AppProviders>,
  )
  return onDone
}

describe('naming a clubhouse floor', () => {
  it('saves the name, type and notes of the floor', async () => {
    const { calls } = mockApi({ [`${P}/towers/c1/floors/2`]: { body: {} } })
    const onDone = renderModal({ tower: club, floor: 2 })
    expect(screen.getByRole('button', { name: 'Save floor' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: ' Gym ' } })
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'gym' } })
    fireEvent.change(screen.getByLabelText(/Notes/), { target: { value: 'Treadmills' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save floor' }))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    const put = calls.find((c) => c.init.method === 'PUT')
    expect(put && bodyOf(put)).toEqual({ name: 'Gym', kind: 'gym', notes: 'Treadmills' })
  })

  it('starts from what the floor is now, and can take the name off', async () => {
    const { calls } = mockApi({ [`${P}/towers/c1/floors/1`]: { status: 204, body: null } })
    const onDone = renderModal({ tower: club, floor: 1, facility: pool })
    expect(screen.getByLabelText('Name')).toHaveValue('Swimming pool')
    expect(screen.getByLabelText('Type')).toHaveValue('swimming_pool')
    fireEvent.click(screen.getByRole('button', { name: 'Remove name' }))
    await waitFor(() => expect(onDone).toHaveBeenCalled())
    expect(calls.filter((c) => c.init.method === 'DELETE')).toHaveLength(1)
  })
})
