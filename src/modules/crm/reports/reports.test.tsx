import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from '../../../app/App'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { mockApi } from '../../../test/mockApi'

function signInWith(permissions: string[], roleLabel: string) {
  startSession(
    {
      id: 'u1',
      name: 'Praveena K',
      email: 'praveena@example.com',
      roleLabel,
      organization: 'Demo Constructions',
      projects: 'All projects',
      permissions,
      modules: ['crm'],
    },
    'test-access-token',
    900,
  )
}

function renderReports() {
  mockApi() // the page's own requests are not what is under test
  window.history.pushState({}, '', '/crm/reports')
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

describe('Reports page', () => {
  it('offers a Viewer no report card of a module they cannot open, and says so', async () => {
    signInWith(['dashboard:view', 'reports:view'], 'Viewer')
    renderReports()
    expect(await screen.findByText('No reports to open yet')).toBeInTheDocument()
    expect(screen.queryByText('Cash Flow & P&L')).not.toBeInTheDocument()
    expect(screen.queryByText('Channel Partners Performance')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Open Admin Settings' })).not.toBeInTheDocument()
  })

  it('shows only the cards of the modules the role can read', async () => {
    signInWith(['dashboard:view', 'reports:view', 'finance:view'], 'Accounts')
    renderReports()
    expect(await screen.findByText('Cash Flow & P&L')).toBeInTheDocument()
    expect(screen.getByText('Inflow Projections & Reminders')).toBeInTheDocument()
    expect(screen.queryByText('Channel Partners Performance')).not.toBeInTheDocument()
    expect(screen.queryByText('Campaign & Attribution Analytics')).not.toBeInTheDocument()
    expect(screen.queryByText('No reports to open yet')).not.toBeInTheDocument()
  })
})
