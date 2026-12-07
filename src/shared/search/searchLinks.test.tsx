import { act, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { startSession } from '../auth/session'
import { apiError, mockApi } from '../../test/mockApi'
import { linkFor, tagFor } from './searchLinks'

const hit = { id: 'a1b2', title: 'Asha Rao' }

const CASES: [kind: string, hit: { id: string; title: string }, path: string, search: string][] = [
  ['leads', hit, '/crm/sales/leads/a1b2', ''],
  ['opportunities', hit, '/crm/sales/opportunities/a1b2', ''],
  ['bookings', hit, '/crm/sales/bookings/a1b2', ''],
  ['buyers', hit, '/crm/owners/directory', '?q=Asha%20Rao&owner=a1b2'],
  ['units', { id: 'u-uuid', title: 'A-0904' }, '/crm/inventory', '?unit=A-0904'],
  ['partners', hit, '/crm/marketing/partners/a1b2', ''],
  [
    'invoices',
    { id: 'i1', title: 'INV/2026-27/0001' },
    '/crm/finance/invoices',
    '?q=INV%2F2026-27%2F0001',
  ],
]

describe('linkFor', () => {
  it.each(CASES)('links %s to its page', (kind, h, path, search) => {
    expect(linkFor(kind, h)).toBe(path + search)
  })

  it('encodes ids and titles, so odd characters cannot change the route', () => {
    expect(linkFor('buyers', { id: 'x&y', title: 'A&B #1' })).toBe(
      '/crm/owners/directory?q=A%26B%20%231&owner=x%26y',
    )
    expect(linkFor('leads', { id: 'a/b', title: 't' })).toBe('/crm/sales/leads/a%2Fb')
  })

  it('has no link for a kind it does not know', () => {
    expect(linkFor('documents', hit)).toBeNull()
  })
})

describe('tagFor', () => {
  it('uses the singular of each kind and falls back to the server label', () => {
    expect(tagFor('leads', 'Leads')).toBe('Lead')
    expect(tagFor('opportunities', 'Opportunities')).toBe('Opportunity')
    expect(tagFor('buyers', 'Buyers')).toBe('Buyer')
    expect(tagFor('bookings', 'Bookings')).toBe('Booking')
    expect(tagFor('units', 'Units')).toBe('Unit')
    expect(tagFor('partners', 'Partners')).toBe('Partner')
    expect(tagFor('invoices', 'Invoices')).toBe('Invoice')
    expect(tagFor('documents', 'Documents')).toBe('Documents')
  })
})

describe('every search link opens a real page', () => {
  it.each(CASES)('%s', async (kind, h, path) => {
    startSession(
      {
        id: 'u1',
        name: 'Praveena K',
        email: 'praveena@example.com',
        roleLabel: 'Administrator',
        organization: 'Demo Constructions',
        projects: 'All projects',
        permissions: ['dashboard:view', 'partners:view', 'finance:view'],
      },
      'test-access-token',
      900,
    )
    mockApi({
      '': { status: 404, body: apiError('not_found', 'Not found') },
    })
    const link = linkFor(kind, h)
    expect(link).not.toBeNull()
    window.history.pushState({}, '', link as string)
    render(
      <AppProviders>
        <App />
      </AppProviders>,
    )
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })
    expect(screen.queryByText('Page not found')).not.toBeInTheDocument()
    // No page redirected the link somewhere else.
    expect(window.location.pathname).toBe(path)
  })
})
