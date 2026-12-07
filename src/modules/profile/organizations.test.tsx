import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { API_USER, mockApi } from '../../test/mockApi'
import { myOrganizations, reloadApp } from '../../shared/auth/organizations'
import { getSessionUser, startSession } from '../../shared/auth/session'
import OrganizationsCard from './OrganizationsCard'

vi.mock('../../shared/auth/organizations', async (original) => ({
  ...(await original<typeof import('../../shared/auth/organizations')>()),
  reloadApp: vi.fn(),
}))

const ORGS = [
  { id: 'o1', name: 'Acme Builders', slug: 'acme', logo_version: null },
  { id: 'o2', name: 'Birch Homes', slug: 'birch', logo_version: null },
]

function signIn() {
  startSession(
    {
      id: 'u1',
      name: 'Ada',
      email: 'ada@acme.test',
      roleLabel: 'Administrator',
      organization: 'Acme Builders',
      organizationId: 'o1',
      projects: 'Projects you are a member of',
      permissions: [],
    },
    'access-1',
    900,
  )
}

const renderCard = () =>
  render(
    <MemoryRouter>
      <OrganizationsCard />
    </MemoryRouter>,
  )

beforeEach(() => myOrganizations.set([]))

describe('organizations on the profile page', () => {
  it('lists every organization, marks the current one and switches to another', async () => {
    signIn()
    mockApi({
      '/auth/organizations': { body: ORGS },
      '/auth/switch-organization?organization_id=o2': {
        body: {
          access_token: 'access-2',
          expires_in: 900,
          user: { ...API_USER, organization: { id: 'o2', name: 'Birch Homes', slug: 'birch' } },
        },
      },
    })
    renderCard()
    const list = await screen.findByRole('list', { name: 'Your organizations' })
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(2))
    expect(within(within(list).getAllByRole('listitem')[0]!).getByText('Current')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Switch to Acme Builders' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Switch to Birch Homes' }))
    await waitFor(() => expect(getSessionUser()?.organizationId).toBe('o2'))
    expect(reloadApp).toHaveBeenCalledWith('/overview')
  })

  it('says the account belongs to one organization when it does', async () => {
    signIn()
    mockApi({ '/auth/organizations': { body: [ORGS[0]] } })
    renderCard()
    expect(await screen.findByText('Your account belongs to one organization.')).toBeVisible()
    expect(screen.queryByRole('button', { name: /Switch to/ })).toBeNull()
  })
})
