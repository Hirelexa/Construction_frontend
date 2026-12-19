import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { mockApi } from '../../../test/mockApi'
import ParkingPicker from './ParkingPicker'

const OPTIONS = `/projects/pid/units/u1/parking-options`
const option = (code: string, price: string, available: boolean, reason: string | null = null) => ({
  id: `o-${code}`,
  code,
  price,
  available,
  reason,
  needs: code.split('+').map((level) => ({ level, needed: 1, free: available ? 4 : 0 })),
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
      permissions: ['inventory:view'],
    },
    'test-access-token',
    900,
  )
})

const renderPicker = (value = '', onPick = vi.fn()) => {
  render(
    <AppProviders>
      <ParkingPicker projectId="pid" unitId="u1" value={value} onPick={onPick} />
    </AppProviders>,
  )
  return onPick
}

describe('the car parking choice on the cost sheet', () => {
  it('shows each package with its price and free bays, and greys out one that is short', async () => {
    mockApi({
      [OPTIONS]: {
        body: [
          option('B1', '250000.00', true),
          option('B1+B1', '480000.00', false, 'B1: needs 2, 1 free'),
        ],
      },
    })
    renderPicker()
    const b1 = await screen.findByRole('radio', { name: /^B1B1: 4 free/ })
    expect(b1).toBeEnabled()
    expect(b1).toHaveTextContent('₹2,50,000')
    const short = screen.getByRole('radio', { name: /B1 \+ B1/ })
    expect(short).toBeDisabled()
    expect(short).toHaveTextContent('Not available · B1: needs 2, 1 free')
    expect(screen.getByRole('radio', { name: 'No parking' })).toBeChecked()
  })

  it('picks a package, and "No parking" clears it', async () => {
    mockApi({ [OPTIONS]: { body: [option('B1+B2', '450000.00', true)] } })
    const onPick = renderPicker('o-B1+B2')
    const chosen = await screen.findByRole('radio', { name: /B1 \+ B2/ })
    expect(chosen).toBeChecked()
    fireEvent.click(screen.getByRole('radio', { name: 'No parking' }))
    expect(onPick).toHaveBeenLastCalledWith(null)
  })

  it('does not pick a package that is not available', async () => {
    mockApi({ [OPTIONS]: { body: [option('B2+B2', '1.00', false, 'B2: none free')] } })
    const onPick = renderPicker()
    fireEvent.click(await screen.findByRole('radio', { name: /B2 \+ B2/ }))
    expect(onPick).not.toHaveBeenCalled()
  })

  it('warns when the chosen package has since run out', async () => {
    mockApi({ [OPTIONS]: { body: [option('B1', '1.00', false, 'B1: none free')] } })
    renderPicker('o-B1')
    expect(await screen.findByText(/no longer available/)).toBeInTheDocument()
  })

  it('says so when the project has no parking prices', async () => {
    mockApi({ [OPTIONS]: { body: [] } })
    renderPicker()
    expect(await screen.findByText(/No parking packages are priced/)).toBeInTheDocument()
  })
})
