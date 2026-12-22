import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { resetProject } from '../../../shared/project/project'
import { mockApi } from '../../../test/mockApi'
import CampaignFormDrawer from './CampaignFormDrawer'
import { CAMPAIGN_PRESETS } from './campaignPresets'

const P = '/projects/pid'

beforeEach(() => {
  resetProject()
  startSession(
    {
      id: 'u1',
      name: 'Praveena K',
      email: 'praveena@example.com',
      roleLabel: 'Administrator',
      organization: 'Demo Constructions',
      projects: 'All projects',
      permissions: ['marketing:view', 'marketing:campaign'],
    },
    'tok-1',
    900,
  )
})

describe('CampaignFormDrawer 7-step wizard & 10 presets', () => {
  it('exposes 10 presets that populate fields and 7-step navigation', async () => {
    expect(CAMPAIGN_PRESETS).toHaveLength(10)
    mockApi({
      [`${P}/lead-lists?limit=20&offset=0`]: { body: { items: [], total: 0 } },
      [`${P}/lead-segments?limit=20&offset=0`]: { body: { items: [], total: 0 } },
      '/admin/users?limit=20&offset=0': { body: { items: [] } },
    })

    render(
      <AppProviders>
        <CampaignFormDrawer projectId="pid" onClose={vi.fn()} onSaved={vi.fn()} />
      </AppProviders>,
    )

    fireEvent.click(await screen.findByRole('button', { name: 'New Launch Teaser' }))
    expect(screen.getByLabelText(/^Name/)).toHaveValue('Phase II Tower Launch Teaser')
    expect(screen.getByLabelText('Objective')).toHaveValue(
      'Generate EOI bookings from qualified & warm enquiries',
    )

    // Jump to Step 3 and advance via Next step
    fireEvent.click(screen.getByRole('button', { name: '3. Channels' }))
    expect(screen.getByText('Channels')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Next step' }))
    expect(screen.getByLabelText('Planned budget')).toHaveValue('2.5 L')
  })
})
