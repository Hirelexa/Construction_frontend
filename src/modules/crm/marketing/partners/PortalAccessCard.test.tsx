import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AppProviders from '../../../../app/AppProviders'
import { startSession } from '../../../../shared/auth/session'
import { apiError, bodyOf, mockApi } from '../../../../test/mockApi'
import type { Partner } from './api'
import PortalAccessCard from './PortalAccessCard'

const PARTNER = {
  id: 'p1',
  code: 'BON001',
  name: 'Ravi Kumar',
  email: 'ravi@partner.test',
  status: 'active',
  portalUser: null,
  portalInvitation: null,
} as unknown as Partner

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
      permissions: ['partners:manage'],
      modules: ['crm'],
      modulePermissions: { crm: ['partners:manage'], hrms: [] },
    },
    'test-access-token',
    900,
  )
})

const renderCard = (partner: Partner, onSaved = vi.fn()) =>
  render(
    <AppProviders>
      <PortalAccessCard partner={partner} onSaved={onSaved} />
    </AppProviders>,
  )

describe('Portal access card', () => {
  it('invites the partner by email with the partner id and no role to choose', async () => {
    const onSaved = vi.fn()
    const { calls } = mockApi({
      '/admin/users?module=crm&limit=20&offset=0': { body: { items: [], total: 0 } },
      '/admin/invitations': { status: 201, body: { id: 'i1' } },
    })
    renderCard(PARTNER, onSaved)
    fireEvent.click(await screen.findByRole('button', { name: 'Invite to portal' }))
    // The partner's own email and name are already filled in.
    expect(await screen.findByDisplayValue('ravi@partner.test')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Send invitation' }))
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    const post = calls.find((c) => c.init.method === 'POST')!
    expect(bodyOf(post)).toEqual({
      email: 'ravi@partner.test',
      name: 'Ravi Kumar',
      target_type: 'module',
      target_module_id: 'crm',
      partner_id: 'p1',
    })
    expect(onSaved.mock.calls[0][0].portalInvitation.email).toBe('ravi@partner.test')
  })

  it('shows why an invitation was refused', async () => {
    mockApi({
      '/admin/users?module=crm&limit=20&offset=0': { body: { items: [], total: 0 } },
      '/admin/invitations': {
        status: 409,
        body: apiError('conflict', 'A user with this email already exists.'),
      },
    })
    renderCard(PARTNER)
    fireEvent.click(await screen.findByRole('button', { name: 'Invite to portal' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Send invitation' }))
    expect(await screen.findByText('A user with this email already exists.')).toBeInTheDocument()
  })

  it('shows a pending invitation with Resend, and a linked login with Remove', async () => {
    mockApi({ '/admin/users?module=crm&limit=20&offset=0': { body: { items: [], total: 0 } } })
    const pending = {
      ...PARTNER,
      portalInvitation: { email: 'ravi@partner.test', expiresAt: '2026-12-25T10:00:00Z' },
    } as Partner
    const first = renderCard(pending)
    expect(await screen.findByText(/Invitation sent to/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Resend' })).toBeInTheDocument()
    first.unmount()
    renderCard({ ...PARTNER, portalUser: { id: 'u9', name: 'Ravi Kumar' } } as Partner)
    expect(await screen.findByRole('button', { name: 'Remove login' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Invite to portal' })).not.toBeInTheDocument()
  })
})
