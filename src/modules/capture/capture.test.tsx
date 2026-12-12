import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { endSession, startSession } from '../../shared/auth/session'
import { resetProject } from '../../shared/project/project'
import { bodyOf, mockApi } from '../../test/mockApi'
import { rangeDates } from '../crm/marketing/api'
import CaptureFormModal from '../crm/marketing/CaptureFormModal'

function renderAt(path: string) {
  window.history.replaceState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

describe('Public Capture Form (/capture/:token)', () => {
  beforeEach(() => {
    endSession()
    resetProject()
    window.localStorage.clear()
  })

  it('loads the public form without authentication and submits a lead', async () => {
    const { calls } = mockApi({
      '/intake/forms/frm_hoarding123': (init) => {
        if ((init.method ?? 'GET') === 'POST') {
          return {
            status: 201,
            body: {
              outcome: 'created',
              reference: 'evt-1234-5678',
              message:
                'Thank you! Your enquiry has been received and our team will reach out shortly.',
            },
          }
        }
        return {
          body: {
            token: 'frm_hoarding123',
            organization_name: 'Hirelexa Homes',
            project_name: 'Cedar',
            project_city: 'Hyderabad',
            source_name: 'Hoardings',
            campaign: 'Jubilee Hills Billboard Wave',
            name: 'Jubilee Hills QR',
            headline: 'Cedar Luxury Homes',
            subtitle: 'Scan to get floor plans & pricing',
            is_active: true,
          },
        }
      },
    })

    renderAt('/capture/frm_hoarding123')
    expect(await screen.findByText('Cedar Luxury Homes')).toBeInTheDocument()
    expect(screen.getByText('Hoardings')).toBeInTheDocument()
    expect(screen.getByText('Jubilee Hills Billboard Wave')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(/Full name/), { target: { value: 'Vikram Sharma' } })
    fireEvent.change(screen.getByLabelText(/Phone number/), { target: { value: '+919876543211' } })
    fireEvent.change(screen.getByLabelText(/Requirement/), { target: { value: '3 BHK' } })
    fireEvent.click(screen.getByRole('button', { name: /Submit & get brochure/ }))

    expect(await screen.findByText('Enquiry received')).toBeInTheDocument()
    const post = calls.find(
      (c) => (c.init.method ?? 'GET') === 'POST' && c.url.endsWith('/intake/forms/frm_hoarding123'),
    )
    expect(post).toBeTruthy()
    expect(bodyOf(post!)).toEqual({
      name: 'Vikram Sharma',
      phone: '+919876543211',
      message: '3 BHK',
      consent_whatsapp: true,
      consent_call: true,
    })
  })

  it('shows QR creation flow in Step 2 of ChannelDetailPage', async () => {
    startSession(
      {
        id: 'u1',
        name: 'Sai Krishna',
        email: 'sai@acme.test',
        roleLabel: 'Administrator',
        organization: 'Acme',
        projects: 'All projects',
        permissions: ['marketing:view', 'marketing:connect', 'marketing:spend'],
      },
      'tok',
      900,
    )

    const { from, to } = rangeDates('month')
    const { calls } = mockApi({
      '/projects?limit=100&offset=0': {
        body: { items: [{ id: 'pid', name: 'Cedar' }], total: 1, limit: 100, offset: 0 },
      },
      [`/projects/pid/marketing/summary?from=${from}&to=${to}&compare=previous&source_id=h1`]: {
        body: {
          date_from: from,
          date_to: to,
          rows: [
            {
              key: 'h1',
              label: 'Hoardings',
              kind: 'offline',
              state: 'Manual',
              is_active: true,
              leads: 2,
              junk_leads: 0,
              qualified_leads: 1,
              site_visit_leads: 1,
              converted_leads: 0,
              booked_leads: 0,
              spend: '45000.00',
              cost_per_lead: '22500.00',
              cost_per_qualified_lead: '45000.00',
              cost_per_site_visit: '45000.00',
              cost_per_booking: null,
              visit_rate: '0.5000',
              low_volume: true,
              no_leads_yet: false,
            },
          ],
          total: {
            leads: 2,
            junk_leads: 0,
            qualified_leads: 1,
            site_visit_leads: 1,
            converted_leads: 0,
            booked_leads: 0,
            spend: '45000.00',
            cost_per_lead: '22500.00',
            cost_per_qualified_lead: '45000.00',
            cost_per_site_visit: '45000.00',
            cost_per_booking: null,
            visit_rate: '0.5000',
          },
          ranking: ['h1'],
          best: null,
          worst: null,
        },
      },
      [`/projects/pid/marketing/spend?from=${from}&to=${to}&source_id=h1&limit=10`]: {
        body: { items: [], next_cursor: null, total_amount: '0.00', entry_count: 0 },
      },
      '/projects/pid/lead-forms?source_id=h1': {
        body: [],
      },
      '/projects/pid/lead-sources/h1/forms': {
        status: 201,
        body: {
          id: 'f1',
          project_id: 'pid',
          source_id: 'h1',
          source_name: 'Hoardings',
          name: 'Hoardings Enquiry',
          token: 'frm_newhoarding',
          campaign: 'Jubilee Wave',
          headline: 'Enquire via Hoardings',
          subtitle: 'Get details',
          is_active: true,
          submissions_count: 0,
          last_submitted_at: null,
          created_at: '2026-12-01T08:00:00Z',
        },
      },
    })

    render(
      <AppProviders>
        <CaptureFormModal
          open
          projectId="pid"
          sourceId="h1"
          sourceName="Hoardings"
          initialForm={null}
          canManage
          onClose={() => undefined}
          onChanged={() => undefined}
        />
      </AppProviders>,
    )
    expect(await screen.findByText('Create QR Code & Form · Hoardings')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Generate QR & Form/ }))

    await waitFor(() =>
      expect(
        calls.some(
          (c) =>
            (c.init.method ?? 'GET') === 'POST' && c.url.endsWith('/lead-sources/h1/forms'),
        ),
      ).toBe(true),
    )
    expect(await screen.findByText(/\/capture\/frm_newhoarding/)).toBeInTheDocument()
  })
})
