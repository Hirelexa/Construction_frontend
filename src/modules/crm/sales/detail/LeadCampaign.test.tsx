import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { linkTarget } from '../../../links/linkTarget'
import { API_URL } from '../../../../shared/api/client'
import { startSession } from '../../../../shared/auth/session'
import { mockApi } from '../../../../test/mockApi'
import { AudiencesPanel } from './LeadAudiences'
import { MessagesPanel } from './LeadMessages'

const LEAD = '/projects/pid/leads/lead-1'

beforeEach(() =>
  startSession(
    {
      id: 'u1',
      name: 'Praveena K',
      email: 'praveena@example.com',
      roleLabel: 'Sales executive',
      organization: 'Demo Constructions',
      projects: 'All projects',
      permissions: ['sales:view'],
    },
    'test-access-token',
    900,
  ),
)

const message = (over: Record<string, unknown> = {}) => ({
  id: 'm1',
  channel: 'whatsapp',
  status: 'delivered',
  skip_reason: null,
  error: null,
  campaign_id: null,
  campaign_name: null,
  automation_id: null,
  automation_name: null,
  template_name: null,
  queued_at: '2026-11-20T05:00:00Z',
  sent_at: null,
  delivered_at: null,
  ...over,
})

describe('Lead messages', () => {
  it('lists each message with its status, where it came from and why it was skipped', async () => {
    mockApi({
      [`${LEAD}/messages`]: {
        body: {
          items: [
            message({
              campaign_id: 'c1',
              campaign_name: 'Diwali offer',
              template_name: 'Festive hello',
              sent_at: '2026-11-20T05:01:00Z',
              delivered_at: '2026-11-20T05:02:00Z',
            }),
            message({
              id: 'm2',
              channel: 'sms',
              status: 'skipped',
              skip_reason: 'opted_out',
              automation_id: 'a1',
              automation_name: 'Welcome new leads',
            }),
          ],
        },
      },
    })
    render(
      <MemoryRouter>
        <MessagesPanel projectId="pid" leadId="lead-1" />
      </MemoryRouter>,
    )
    const block = screen.getByRole('region', { name: 'Messages' })
    const first = await within(block).findByRole('listitem', { name: 'WhatsApp message m1' })
    expect(within(first).getByText('Delivered')).toBeInTheDocument()
    expect(within(first).getByText(/Festive hello/)).toBeInTheDocument()
    expect(within(first).getByRole('link', { name: 'Diwali offer' })).toHaveAttribute(
      'href',
      '/crm/campaign/campaigns/c1',
    )
    const second = within(block).getByRole('listitem', { name: 'SMS message m2' })
    expect(within(second).getByText('Skipped')).toBeInTheDocument()
    expect(within(second).getByText('opted out')).toBeInTheDocument()
    expect(within(second).getByRole('link', { name: 'Welcome new leads' })).toHaveAttribute(
      'href',
      '/crm/campaign/automations/a1',
    )
  })

  it('says so when none were sent', async () => {
    mockApi({ [`${LEAD}/messages`]: { body: { items: [] } } })
    render(
      <MemoryRouter>
        <MessagesPanel projectId="pid" leadId="lead-1" />
      </MemoryRouter>,
    )
    expect(
      await screen.findByText('No messages from campaigns or automations yet.'),
    ).toBeInTheDocument()
  })
})

describe('Lead lists, segments and campaigns', () => {
  it('links each list, segment and campaign the lead belongs to', async () => {
    mockApi({
      [`${LEAD}/audiences`]: {
        body: {
          lists: [{ id: 'l1', name: 'Re-engage' }],
          segments: [],
          campaigns: [{ id: 'c1', name: 'Diwali offer', status: 'running' }],
          segments_checked: 12,
        },
      },
    })
    render(
      <MemoryRouter>
        <AudiencesPanel projectId="pid" leadId="lead-1" />
      </MemoryRouter>,
    )
    const block = screen.getByRole('region', { name: 'Lists, segments and campaigns' })
    expect(await within(block).findByRole('link', { name: 'Re-engage' })).toHaveAttribute(
      'href',
      '/crm/campaign/lists/l1',
    )
    expect(within(block).getByText('Matches no segment.')).toBeInTheDocument()
    expect(
      within(block).getByText('Of the first 12 segments by name, checked now.'),
    ).toBeInTheDocument()
    const campaigns = within(block).getByRole('list', { name: 'Campaigns' })
    expect(within(campaigns).getByRole('link', { name: 'Diwali offer' })).toHaveAttribute(
      'href',
      '/crm/campaign/campaigns/c1',
    )
  })
})

describe('Tracked links', () => {
  it('sends /l/:token to the server, which counts the click and redirects', () => {
    expect(linkTarget('abc123')).toBe(`${API_URL}/api/v1/links/abc123`)
  })
})
