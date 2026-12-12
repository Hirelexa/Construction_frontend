import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { resetProject } from '../../../shared/project/project'
import { bodyOf, mockApi } from '../../../test/mockApi'
import CommHubModule from './CommHubModule'

const P = '/projects/pid'

const leadRow = {
  id: 'l-1',
  lead_number: 'LD-0001',
  first_name: 'Asha',
  last_name: 'Rao',
  phone: '+919876500001',
  email: 'asha@example.com',
  status: 'Interested',
  rating: 'Hot',
  labels: [],
  created_at: '2026-12-11T09:00:00Z',
}

const triggerCatalog = [
  {
    event_type: 'lead.captured',
    label: 'Lead Captured',
    category: 'Intake & Pre-Sales',
    channels: ['whatsapp', 'email', 'call'],
    description: 'Triggers welcome brochure & AI qualification call when a new enquiry arrives.',
    outbox_count: 2,
  },
  {
    event_type: 'milestone.approved',
    label: 'Milestone Approved',
    category: 'Post-Sales & Finance',
    channels: ['email', 'whatsapp'],
    description: 'Triggers construction progress notification & billing demand schedule.',
    outbox_count: 1,
  },
]

const outboxRow = {
  id: 'ob-1',
  project_id: 'pid',
  event_type: 'milestone.approved',
  entity_type: 'construction_milestone',
  entity_id: 'ms-12345678',
  payload: { scope: 'tower' },
  status: 'pending',
  attempts: 0,
  last_error: null,
  next_attempt_at: '2026-12-11T10:00:00Z',
  processed_at: null,
  created_at: '2026-12-11T10:00:00Z',
}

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
      permissions: ['sales:view', 'sales:edit', 'marketing:view', 'marketing:campaign'],
    },
    'tok-1',
    900,
  )
})

describe('CommHubModule (S27 + T4)', () => {
  it('logs manual calls, sends quick WhatsApp messages, and drains the outbox', async () => {
    const { calls } = mockApi({
      [`${P}/leads?limit=100`]: { body: { items: [leadRow], next_cursor: null } },
      [`${P}/commhub/calls?limit=50`]: { body: { items: [], total: 0, limit: 50, offset: 0 } },
      [`${P}/commhub/history?limit=50`]: { body: { items: [], total: 0, limit: 50, offset: 0 } },
      [`${P}/commhub/history?channel=ai_call&limit=50`]: {
        body: { items: [], total: 0, limit: 50, offset: 0 },
      },
      [`${P}/commhub/triggers`]: { body: triggerCatalog },
      [`${P}/outbox-events?limit=50`]: {
        body: { items: [outboxRow], total: 1, limit: 50, offset: 0 },
      },
      [`${P}/commhub/calls`]: {
        status: 201,
        body: {
          id: 'c-1',
          project_id: 'pid',
          entity_type: 'lead',
          entity_id: 'l-1',
          lead_id: 'l-1',
          direction: 'outbound',
          phone_e164: '+919876500001',
          status: 'connected',
          outcome: 'Site visit interested',
          duration_seconds: 120,
          notes: 'Spoke about Tower A',
          provider_ref: null,
          logged_by: 'u1',
          called_at: '2026-12-11T10:05:00Z',
          created_at: '2026-12-11T10:05:00Z',
        },
      },
      [`${P}/commhub/send`]: {
        status: 201,
        body: {
          id: 'm-1',
          entity_type: 'lead',
          entity_id: 'l-1',
          channel: 'whatsapp',
          status: 'sent',
          to_address: '+919876500001',
          sent_at: '2026-12-11T10:06:00Z',
          queued_at: '2026-12-11T10:06:00Z',
        },
      },
      [`${P}/outbox-events/process`]: {
        body: { picked: 1, processed: 1, failed: 0, dead_lettered: 0 },
      },
    })

    render(
      <AppProviders>
        <CommHubModule projectId="pid" projectName="Cedar" />
      </AppProviders>,
    )

    expect(await screen.findByText('Unified Communication Hub')).toBeInTheDocument()

    // Wait for lead options to finish loading before selecting
    await screen.findByRole('option', { name: 'LD-0001 · Asha Rao' })
    fireEvent.change(screen.getByLabelText('Lead'), {
      target: { value: 'LD-0001 · Asha Rao' },
    })
    fireEvent.change(screen.getByLabelText('Outcome'), {
      target: { value: 'Site visit interested' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Log manual call' }))

    await waitFor(() => {
      const hit = calls.find(
        (c) => c.url.endsWith(`${P}/commhub/calls`) && c.init.method === 'POST',
      )
      expect(hit).toBeTruthy()
      expect(bodyOf(hit!)).toMatchObject({
        entity_id: 'l-1',
        phone_e164: '+919876500001',
        outcome: 'Site visit interested',
      })
    })

    // Switch to Quick Message tab and send WhatsApp
    fireEvent.click(screen.getByRole('tab', { name: 'Quick Message' }))
    await screen.findByRole('option', { name: 'LD-0001 · Asha Rao' })
    fireEvent.change(screen.getByLabelText('Recipient lead'), {
      target: { value: 'LD-0001 · Asha Rao' },
    })
    fireEvent.change(screen.getByLabelText(/^Message/), {
      target: { value: 'Tower A brochure attached' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Send via WHATSAPP/i }))

    await waitFor(() => {
      const hit = calls.find((c) => c.url.endsWith(`${P}/commhub/send`))
      expect(hit).toBeTruthy()
      expect(bodyOf(hit!)).toMatchObject({ channel: 'whatsapp', body: 'Tower A brochure attached' })
    })

    // Switch to Triggers & Outbox and process batch
    fireEvent.click(screen.getByRole('tab', { name: /18 Triggers & Outbox/i }))
    expect(await screen.findByText('Milestone Approved')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Process outbox batch/i }))

    await waitFor(() => {
      expect(calls.some((c) => c.url.endsWith(`${P}/outbox-events/process`))).toBe(true)
    })
  })
})
