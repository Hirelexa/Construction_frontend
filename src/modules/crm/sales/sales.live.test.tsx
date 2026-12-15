import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../../app/App'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { resetProject } from '../../../shared/project/project'
import { apiError, bodyOf, mockApi, type Call } from '../../../test/mockApi'
import { createLeadApi, decodeTask, importCsv, taskText } from './leadsApi'
import { resetDb } from './store'

const P = '/projects/pid'
const LEAD = '11111111-1111-4111-8111-111111111111'
const VISIT = '22222222-2222-4222-8222-222222222222'
const ME = '33333333-3333-4333-8333-333333333333'

const leadRow = {
  id: LEAD,
  lead_number: 'LD-000001',
  first_name: 'Asha',
  last_name: 'Rao',
  email: 'asha@example.com',
  phone: '+919876543210',
  status: 'Not Contacted',
  qualification_status: 'Qualification Pending',
  rating: null,
  source_name: 'Google Ads',
  sub_source_name: null,
  campaign: null,
  owner_id: null,
  owner_name: null,
  next_follow_up_at: null,
  site_visit_count: 0,
  labels: [],
  duplicate_count: 0,
  is_favourite: false,
  created_at: '2026-11-20T05:00:00Z',
  activity_at: '2026-11-20T05:00:00Z',
}

type Activity = {
  id: string
  type: string
  actor_label: string
  detail: string
  created_at: string
  follow_up_at?: string | null
  ref_id?: string | null
}
type Visit = {
  id: string
  lead_id: string
  host_id: string | null
  scheduled_at: string
  status: string
  outcome_note: string | null
  version: number
}

/** A small server: the lead's timeline and site visits, which a write adds to. */
function server(over: Record<string, unknown> = {}) {
  const activities: Activity[] = []
  const visits: Visit[] = []
  const routes = {
    '/projects?limit=100&offset=0': {
      body: { items: [{ id: 'pid', name: 'Cedar' }], total: 1, limit: 100, offset: 0 },
    },
    '/auth/me': { body: { id: ME, name: 'Praveena K' } },
    '/admin/users?limit=100': { body: { items: [{ id: ME, name: 'Praveena K' }] } },
    [`${P}/leads?limit=100`]: { body: { items: [leadRow], next_cursor: null } },
    [`${P}/opportunities?view=board`]: { body: { columns: [] } },
    [`${P}/opportunities?limit=100`]: { body: { items: [], next_cursor: null } },
    [`${P}/bookings?limit=100`]: { body: { items: [], next_cursor: null } },
    [`${P}/leads/${LEAD}?include=activities`]: () => ({
      body: { ...leadRow, version: 1, activities: [...activities].reverse() },
    }),
    [`${P}/site-visits?lead_id=${LEAD}&limit=100`]: () => ({
      body: { items: visits, next_cursor: null },
    }),
    [`${P}/leads/${LEAD}/activities`]: (init: RequestInit) => {
      const sent = JSON.parse(String(init.body)) as {
        type: string
        detail: string
        follow_up_at?: string
      }
      activities.push({
        id: `a${activities.length + 1}`,
        type: sent.type,
        actor_label: 'Praveena K',
        detail: sent.detail,
        created_at: '2026-11-25T06:00:00Z',
        follow_up_at: sent.follow_up_at ?? null,
        ref_id: null,
      })
      return { status: 201, body: {} }
    },
    // Completing a follow-up adds an entry that points at it (the first one is a1).
    ...Object.fromEntries(
      ['a1', 'a2'].map((id) => [
        `${P}/leads/${LEAD}/activities/${id}/complete`,
        () => {
          const target = activities.find((a) => a.id === id)!
          activities.push({
            id: `done-${id}`,
            type: 'follow_up_done',
            actor_label: 'Praveena K',
            detail: target.detail,
            created_at: '2026-11-25T07:00:00Z',
            follow_up_at: null,
            ref_id: id,
          })
          return { status: 200, body: {} }
        },
      ]),
    ),
    [`${P}/site-visits`]: (init: RequestInit) => {
      const sent = JSON.parse(String(init.body)) as { scheduled_at: string }
      visits.push({
        id: VISIT,
        lead_id: LEAD,
        host_id: ME,
        scheduled_at: sent.scheduled_at,
        status: 'scheduled',
        outcome_note: null,
        version: 1,
      })
      return { status: 201, body: {} }
    },
    [`${P}/site-visits/${VISIT}`]: () => {
      visits[0] = { ...visits[0]!, status: 'completed', version: 2 }
      return { body: {} }
    },
    ...over,
  }
  return { routes, activities, visits }
}

const posts = (calls: Call[], suffix: string, method = 'POST') =>
  calls.filter((c) => c.url.endsWith(suffix) && (c.init.method ?? 'GET') === method)

function renderLead() {
  window.history.pushState({}, '', `/sales/leads/${LEAD}`)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

beforeEach(() => {
  window.localStorage.clear()
  resetDb()
  resetProject()
  startSession(
    {
      id: ME,
      name: 'Praveena K',
      email: 'praveena@example.com',
      roleLabel: 'Administrator',
      organization: 'Demo Constructions',
      projects: 'All projects',
      permissions: ['sales:view', 'sales:edit'],
    },
    'test-access-token',
    900,
  )
})

const openTab = async (name: RegExp) => fireEvent.click(await screen.findByRole('tab', { name }))

describe('the text of a follow-up task', () => {
  it('is the title, with the remarks after a dash', () => {
    expect(taskText('Call back', 'after the visit')).toBe('Call back — after the visit')
    expect(taskText('Call back')).toBe('Call back')
  })

  it('still reads a due time written inside the text by the older version', () => {
    expect(decodeTask('Call back [due 2026-12-01T11:00]')).toEqual({
      title: 'Call back',
      dueAt: '2026-12-01T11:00',
    })
    expect(decodeTask('Old follow-up')).toEqual({ title: 'Old follow-up', dueAt: null })
  })
})

describe('Sales lead actions are kept on the server', () => {
  it('requires consent and starts one authenticated AI call for a live lead', async () => {
    const { routes } = server({
      [`${P}/leads/${LEAD}/ai-calls`]: (init: RequestInit) => ({
        status: 201,
        body: {
          id: '44444444-4444-4444-8444-444444444444',
          status: 'ringing',
          outcome: null,
          disposition: null,
          duration_seconds: null,
          summary: null,
          callback_at: null,
          site_visit_at: null,
          created_at: '2026-11-25T06:00:00Z',
        },
        headers: init.headers,
      }),
    })
    const { calls } = mockApi(routes)
    renderLead()
    const aiCallButton = await screen.findByRole('button', { name: 'AI call' })
    expect(screen.getByRole('button', { name: 'Back' }).parentElement).toContainElement(
      aiCallButton,
    )
    fireEvent.click(aiCallButton)
    const dialog = screen.getByRole('dialog', { name: 'Start an AI voice call' })
    const start = within(dialog).getByRole('button', { name: 'Start AI call' })
    expect(start).toBeDisabled()
    fireEvent.click(
      within(dialog).getByLabelText('I confirm this lead consented to an AI voice call.'),
    )
    fireEvent.click(start)

    await screen.findByText('AI call started')
    const sent = posts(calls, `/leads/${LEAD}/ai-calls`)
    expect(sent).toHaveLength(1)
    expect(bodyOf(sent[0]!)).toEqual({ consent_confirmed: true })
    expect(new Headers(sent[0]!.init.headers).get('Idempotency-Key')).toMatch(
      /^[A-Za-z0-9._:-]{16,100}$/,
    )
  })

  it('saves a note, and shows the server note afterwards', async () => {
    const { routes } = server()
    const { calls } = mockApi(routes)
    renderLead()
    await openTab(/^Notes/)
    fireEvent.click(await screen.findByRole('button', { name: /Create notes/ }))
    fireEvent.change(await screen.findByLabelText(/^Note/), { target: { value: 'Wants 3BHK' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    // the note as the Notes tab lists it, not the text still in the form
    expect(await screen.findByText('Wants 3BHK', { selector: 'p' })).toBeInTheDocument()
    const sent = posts(calls, `/leads/${LEAD}/activities`)
    expect(sent).toHaveLength(1)
    expect(bodyOf(sent[0]!)).toEqual({ type: 'note', detail: 'Wants 3BHK' })
  })

  it('shows the error and keeps the form when the server refuses a note', async () => {
    const { routes } = server({
      [`${P}/leads/${LEAD}/activities`]: {
        status: 422,
        body: apiError('validation_error', 'The note is too long.'),
      },
    })
    mockApi(routes)
    renderLead()
    await openTab(/^Notes/)
    fireEvent.click(await screen.findByRole('button', { name: /Create notes/ }))
    fireEvent.change(await screen.findByLabelText(/^Note/), { target: { value: 'x' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('The note is too long.')).toBeInTheDocument()
    expect(screen.queryByText('Note added')).not.toBeInTheDocument()
    expect(screen.getByLabelText(/^Note/)).toHaveValue('x') // the form stays open
  })

  it('logs a call to the server', async () => {
    const { routes } = server()
    const { calls } = mockApi(routes)
    renderLead()
    fireEvent.click(await screen.findByRole('button', { name: 'Log a call' }))
    fireEvent.change(await screen.findByPlaceholderText('Enter call summary here'), {
      target: { value: 'Spoke about the price' },
    })
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(posts(calls, `/leads/${LEAD}/activities`)).toHaveLength(1))
    const body = bodyOf(posts(calls, `/leads/${LEAD}/activities`)[0]!) as {
      type: string
      detail: string
    }
    expect(body.type).toBe('call')
    expect(body.detail).toContain('Spoke about the price')
    // The status and rating were left as they were, so no change is sent for them.
    expect(posts(calls, `${P}/leads/actions`)).toHaveLength(0)
    await openTab(/^Calls/)
    expect(await screen.findByText(/Spoke about the price/)).toBeInTheDocument()
  })

  it('creates a task as a follow-up with its due time', async () => {
    const { routes } = server()
    const { calls } = mockApi(routes)
    renderLead()
    await openTab(/^Tasks/)
    fireEvent.click(await screen.findByRole('button', { name: /Create task/ }))
    fireEvent.change(await screen.findByLabelText(/^Title/), { target: { value: 'Send brochure' } })
    fireEvent.change(screen.getByLabelText(/^Due date/), {
      target: { value: '2026-12-01T11:00' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create' }))
    expect(await screen.findByText('Send brochure')).toBeInTheDocument()
    const body = bodyOf(posts(calls, `/leads/${LEAD}/activities`)[0]!) as {
      type: string
      detail: string
      follow_up_at: string
    }
    expect(body.type).toBe('follow_up')
    expect(body.detail).toBe('Send brochure')
    expect(new Date(body.follow_up_at).getTime()).toBe(new Date('2026-12-01T11:00').getTime())
    // It is listed with the due time the server stored, and can be ticked off.
    expect(screen.getByText(/Due 01 Dec 2026, 11:00 am/)).toBeInTheDocument()
    expect(screen.getByRole('checkbox')).not.toBeChecked()
  })

  it('marks a task done on the server and shows it done after a reload of the lead', async () => {
    const { routes } = server()
    const { calls } = mockApi(routes)
    renderLead()
    await openTab(/^Tasks/)
    fireEvent.click(await screen.findByRole('button', { name: /Create task/ }))
    fireEvent.change(await screen.findByLabelText(/^Title/), { target: { value: 'Send brochure' } })
    fireEvent.change(screen.getByLabelText(/^Due date/), { target: { value: '2026-12-01T11:00' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create' }))
    const box = await screen.findByRole('checkbox')
    fireEvent.click(box)
    await waitFor(() => expect(screen.getByRole('checkbox')).toBeChecked())
    expect(screen.getByRole('checkbox')).toBeDisabled()
    expect(posts(calls, `/leads/${LEAD}/activities/a1/complete`)).toHaveLength(1)
  })

  it('schedules a site visit on the server and records its outcome', async () => {
    const { routes } = server()
    const { calls } = mockApi(routes)
    renderLead()
    await openTab(/^Site Visits/)
    fireEvent.click(await screen.findByRole('button', { name: /Add site visit/ }))
    fireEvent.change(await screen.findByLabelText(/^Date & time/), {
      target: { value: '2030-01-05T10:30' },
    })
    expect(screen.queryByLabelText(/^Notes/)).not.toBeInTheDocument() // the server has no place for it
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    const select = await screen.findByLabelText('Record the outcome')
    const created = bodyOf(posts(calls, '/site-visits')[0]!) as { lead_id: string; host_id: string }
    expect(created.lead_id).toBe(LEAD)
    expect(created.host_id).toBe(ME)
    fireEvent.change(select, { target: { value: 'Completed' } })
    await waitFor(() => expect(posts(calls, `/site-visits/${VISIT}`, 'PATCH')).toHaveLength(1))
    expect(bodyOf(posts(calls, `/site-visits/${VISIT}`, 'PATCH')[0]!)).toEqual({
      version: 1,
      status: 'completed',
    })
    await waitFor(() =>
      expect(screen.queryByLabelText('Record the outcome')).not.toBeInTheDocument(),
    )
  })

  it('names the open project in the message template, not a fixed one', async () => {
    const { routes } = server({
      '/projects?limit=100&offset=0': {
        body: { items: [{ id: 'pid', name: 'Maple Heights' }], total: 1, limit: 100, offset: 0 },
      },
    })
    mockApi(routes)
    renderLead()
    fireEvent.click(await screen.findByRole('button', { name: /AI Message & Email Generator/ }))
    const message = await screen.findByLabelText('Generated message')
    const text = (message as HTMLTextAreaElement).value
    expect(text).toContain('interest in Maple Heights')
    expect(text).not.toContain('Cedar')
  })

  it('renders wired documents and emails tabs cleanly', async () => {
    const { routes } = server()
    mockApi(routes)
    renderLead()
    await openTab(/^Documents/)
    await screen.findAllByRole('button', { name: /Add documents/ })
    for (const button of screen.getAllByRole('button', { name: /Add documents/ }))
      expect(button).toBeEnabled()
    await openTab(/^Emails/)
    expect(
      await screen.findByRole('button', { name: /Compose|Send email|Add email/i }),
    ).toBeInTheDocument()
  })
})

describe('Adding live leads to a list', () => {
  const EXPO = {
    id: 'l1',
    name: 'November Property Expo',
    category: 'event',
    description: '',
    member_count: 4,
    created_by_name: null,
    created_at: '2026-11-20T05:00:00Z',
    updated_at: '2026-11-20T05:00:00Z',
    version: 1,
  }

  function renderLeads(permissions: string[]) {
    startSession(
      {
        id: ME,
        name: 'Praveena K',
        email: 'praveena@example.com',
        roleLabel: 'Administrator',
        organization: 'Demo Constructions',
        projects: 'All projects',
        permissions,
      },
      'test-access-token',
      900,
    )
    window.history.pushState({}, '', '/sales/leads')
    return render(
      <AppProviders>
        <App />
      </AppProviders>,
    )
  }

  it('adds the selected leads and says how many were already in the list', async () => {
    const { routes } = server({
      [`${P}/lead-lists?limit=100&offset=0`]: {
        body: { items: [EXPO], total: 1, limit: 100, offset: 0 },
      },
      [`${P}/lead-lists/l1/members`]: { body: { added: 0, already_in_list: 1, skipped: 0 } },
    })
    const { calls } = mockApi(routes)
    renderLeads(['sales:view', 'sales:edit', 'marketing:campaign'])
    fireEvent.click(await screen.findByRole('checkbox', { name: `Select row ${LEAD}` }))
    fireEvent.click(screen.getByRole('button', { name: /Bulk actions/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Add to list' }))
    const modal = await screen.findByRole('dialog', { name: 'Add to list' })
    fireEvent.click(within(modal).getByRole('checkbox', { name: 'November Property Expo' }))
    fireEvent.click(within(modal).getByRole('button', { name: 'Apply' }))
    expect(
      await screen.findByText('0 leads added to November Property Expo, 1 was already in it'),
    ).toBeInTheDocument()
    expect(bodyOf(posts(calls, `${P}/lead-lists/l1/members`)[0]!)).toEqual({ lead_ids: [LEAD] })
  })

  it('is not offered to a role that cannot manage lists, and asks the server nothing', async () => {
    const { routes } = server()
    const { calls } = mockApi(routes)
    renderLeads(['sales:view', 'sales:edit'])
    fireEvent.click(await screen.findByRole('checkbox', { name: `Select row ${LEAD}` }))
    fireEvent.click(screen.getByRole('button', { name: /Bulk actions/ }))
    expect(await screen.findByRole('button', { name: 'Assign lead owner' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add to list' })).not.toBeInTheDocument()
    expect(calls.some((c) => c.url.includes('/lead-lists'))).toBe(false)
  })
})

describe('what the buyer is looking for, on the server', () => {
  const looking = {
    property_types: ['3 BHK', '2 BHK'],
    purchase_timeline: '90_days',
    city: 'Pune',
    nri: true,
  }

  it('shows it on the lead and sends a change with the version it is based on', async () => {
    const { routes } = server({
      [`${P}/leads?limit=100`]: {
        body: { items: [{ ...leadRow, ...looking }], next_cursor: null },
      },
      [`${P}/leads/${LEAD}`]: (init: RequestInit) =>
        init.method === 'PATCH' ? { body: {} } : { body: { ...leadRow, ...looking, version: 4 } },
    })
    const { calls } = mockApi(routes)
    renderLead()
    expect(await screen.findByLabelText('Buying timeline')).toHaveValue('Within 90 days')
    expect(screen.getByText('Pune')).toBeInTheDocument()
    expect(screen.getByLabelText('NRI')).toHaveValue('Yes')
    expect(screen.getByText('2 BHK')).toBeInTheDocument() // in the usual order
    // "Not known" clears it.
    fireEvent.change(screen.getByLabelText('Buying timeline'), { target: { value: '' } })
    await waitFor(() => expect(posts(calls, `${P}/leads/${LEAD}`, 'PATCH')).toHaveLength(1))
    expect(bodyOf(posts(calls, `${P}/leads/${LEAD}`, 'PATCH')[0]!)).toEqual({
      version: 4,
      purchase_timeline: null,
    })
    fireEvent.change(screen.getByLabelText('NRI'), { target: { value: 'No' } })
    await waitFor(() => expect(posts(calls, `${P}/leads/${LEAD}`, 'PATCH')).toHaveLength(2))
    expect(bodyOf(posts(calls, `${P}/leads/${LEAD}`, 'PATCH')[1]!)).toEqual({
      version: 4,
      nri: false,
    })
  })

  it('sends the file’s channel and other columns, and leaves them empty for an older file', async () => {
    const sent: string[] = []
    mockApi({
      '/lead-sources': {
        body: {
          items: [{ id: 's9', name: 'Bulk Data Upload', is_active: true, sub_sources: [] }],
        },
      },
      [`${P}/leads/import?dry_run=false&source_id=s9`]: async (init: RequestInit) => {
        sent.push(await (init.body as Blob).text())
        return { body: { created: 2, duplicates: 0, errors: [] } }
      },
    })
    const header = ['firstName', 'lastName', 'mobile', 'email', 'channel', 'campaign', 'notes']
    const report = await importCsv('pid', [
      [...header, 'budget', 'bhk', 'timeline', 'city', 'nri'],
      [
        'Asha',
        'Rao',
        '9876500301',
        '',
        'Hoardings',
        'Diwali',
        'Called twice',
        '1.4 Cr',
        '2/3 BHK',
        '3 months',
        'Pune',
        'yes',
      ],
      ['Ravi', '', '9876500302', '', '', '', '', '95 L'],
    ])
    expect(report).toEqual({ created: 2, duplicates: 0, errors: [] })
    expect(sent[0]!.split('\n')).toEqual([
      'first_name,last_name,phone,email,source,campaign,notes,budget,bhk,timeline,city,nri',
      '"Asha","Rao","9876500301","","Hoardings","Diwali","Called twice","1.4 Cr","2/3 BHK","3 months","Pune","yes"',
      // No channel on this row: the server files it under the default source, s9.
      '"Ravi","","9876500302","","","","","95 L","","","",""',
    ])
  })

  it('needs no default source when every row names its channel', async () => {
    const { calls } = mockApi({
      [`${P}/leads/import?dry_run=false`]: { body: { created: 1, duplicates: 0, errors: [] } },
    })
    await importCsv('pid', [
      ['firstName', 'lastName', 'mobile', 'email', 'channel'],
      ['Asha', 'Rao', '9876500301', '', 'Hoardings'],
      ['', '', '', '', ''],
    ])
    // Not even looked up, so an import never adds a source to Marketing that it does not use.
    expect(calls.some((c) => c.url.includes('/lead-sources'))).toBe(false)
  })

  it('forwards sub_source when a subSource column is present', async () => {
    const sent: string[] = []
    mockApi({
      [`${P}/leads/import?dry_run=false`]: async (init: RequestInit) => {
        sent.push(await (init.body as Blob).text())
        return { body: { created: 1, duplicates: 0, errors: [] } }
      },
    })
    await importCsv('pid', [
      ['firstName', 'lastName', 'mobile', 'email', 'channel', 'campaign', 'notes', 'subSource'],
      ['Asha', 'Rao', '9876500301', '', 'Physical marketing', '', '', 'Newspaper'],
    ])
    expect(sent[0]!.split('\n')).toEqual([
      'first_name,last_name,phone,email,source,sub_source,campaign,notes,budget,bhk,timeline,city,nri',
      '"Asha","Rao","9876500301","","Physical marketing","Newspaper","","","","","","",""',
    ])
  })

  it('refuses a source that does not exist instead of creating it as a digital channel', async () => {
    const { calls } = mockApi({ '/lead-sources': { body: { items: [] } } })
    await expect(
      createLeadApi('pid', {
        firstName: 'Asha',
        mobile: '9876500301',
        source: 'Physical marketing',
        subSource: 'Hoardings',
      }),
    ).rejects.toThrow('The source Physical marketing does not exist.')
    expect(posts(calls, '/lead-sources', 'POST')).toHaveLength(0)
  })

  it('refuses a sub-source that does not exist instead of creating it', async () => {
    const { calls } = mockApi({
      '/lead-sources': {
        body: { items: [{ id: 's1', name: 'Hoardings', is_active: true, sub_sources: [] }] },
      },
    })
    await expect(
      createLeadApi('pid', {
        firstName: 'Asha',
        mobile: '9876500301',
        source: 'Hoardings',
        subSource: 'Gachibowli junction',
      }),
    ).rejects.toThrow('Hoardings has no sub-source called Gachibowli junction.')
    expect(calls.filter((c) => c.init.method === 'POST')).toHaveLength(0)
  })

  it('refuses a file with rows that name no channel when there is no source for them', async () => {
    const { calls } = mockApi({ '/lead-sources': { body: { items: [] } } })
    await expect(
      importCsv('pid', [
        ['firstName', 'lastName', 'mobile', 'email', 'channel'],
        ['Asha', 'Rao', '9876500301', '', ''],
      ]),
    ).rejects.toThrow('Some rows do not name a channel. Fill in the channel column for every row')
    expect(calls.filter((c) => c.init.method === 'POST')).toHaveLength(0)
  })

  it('finds the channel, campaign and notes under the other headings the server knows', async () => {
    const sent: string[] = []
    mockApi({
      // No `source_id`: the channel was found, so no row falls back to the import source.
      [`${P}/leads/import?dry_run=false`]: async (init: RequestInit) => {
        sent.push(await (init.body as Blob).text())
        return { body: { created: 1, duplicates: 0, errors: [] } }
      },
    })
    await importCsv('pid', [
      ['First Name', 'Last Name', 'Mobile', 'Email', 'Lead Source', 'Campaign Name', 'Remarks'],
      ['Asha', 'Rao', '9876500301', '', 'Hoardings', 'Diwali', 'Called twice'],
    ])
    expect(sent[0]!.split('\n')[1]).toBe(
      '"Asha","Rao","9876500301","","Hoardings","Diwali","Called twice","","","","",""',
    )
  })

  it('returns duplicate counts from the server import report', async () => {
    mockApi({
      '/lead-sources': {
        body: {
          items: [{ id: 's9', name: 'Bulk Data Upload', is_active: true, sub_sources: [] }],
        },
      },
      [`${P}/leads/import?dry_run=false&source_id=s9`]: {
        body: { created: 0, duplicates: 2, errors: [] },
      },
    })
    const report = await importCsv('pid', [
      ['firstName', 'lastName', 'mobile', 'email'],
      ['Asha', 'Rao', '9876500301', ''],
      ['Ravi', '', '9876500302', ''],
    ])
    expect(report).toEqual({ created: 0, duplicates: 2, errors: [] })
  })
})

describe('the lead score, from the server', () => {
  const OTHER = '55555555-5555-4555-8555-555555555555'
  const scored = { ...leadRow, rating: 'Hot', score: 82, score_band: 'High' }
  const breakdown = [
    { factor: 'rating_hot', label: 'Rated Hot', points: 30 },
    { factor: 'qualified', label: 'Qualified', points: 20 },
    { factor: 'site_visit_done', label: 'Site visit done', points: 20 },
    { factor: 'active_7_days', label: 'Activity in the last 7 days', points: 10 },
    { factor: 'inactive_30_days', label: 'No activity for 30 days or more', points: -10 },
    { factor: 'email_replied', label: 'Replied to an email', points: 12 },
  ]
  const withScore = (over: Record<string, unknown> = {}) =>
    server({
      [`${P}/leads?limit=100`]: {
        body: {
          items: [
            scored,
            {
              ...leadRow,
              id: OTHER,
              lead_number: 'LD-000002',
              first_name: 'Ravi',
              score: 12,
              score_band: 'Low',
            },
          ],
          next_cursor: null,
        },
      },
      [`${P}/leads/${LEAD}`]: {
        body: { ...scored, version: 1, score_breakdown: breakdown },
      },
      ...over,
    })

  it('shows the score in the panel, and why when asked', async () => {
    const { routes } = withScore()
    const { calls } = mockApi(routes)
    renderLead()
    const score = await screen.findByLabelText('Score 82')
    expect(score.parentElement).toHaveTextContent(/^82High/)
    // The breakdown is asked for only when someone wants to see it.
    expect(calls.some((c) => c.url.endsWith(`${P}/leads/${LEAD}`))).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Why' }))
    const why = await screen.findByRole('list', { name: 'Why this score' })
    expect(within(why).getByText('Rated Hot')).toBeInTheDocument()
    expect(within(why).getByText('+30')).toBeInTheDocument()
    expect(within(why).getByText('No activity for 30 days or more')).toBeInTheDocument()
    expect(within(why).getByText('-10')).toBeInTheDocument()
  })

  it('explains the score on the Scoring tab', async () => {
    const { routes } = withScore()
    mockApi(routes)
    renderLead()
    await openTab(/Scoring/)
    expect(await screen.findByLabelText('Score 82 of 100')).toBeInTheDocument()
    const why = await screen.findByRole('list', { name: 'Why this score' })
    expect(within(why).getAllByRole('listitem')).toHaveLength(6)
    expect(screen.getByRole('heading', { name: 'How the score works' })).toBeInTheDocument()
    expect(screen.getByText(/Lost and junk leads always score 0/)).toBeInTheDocument()
  })

  it('says a lost lead scores 0', async () => {
    const lost = { ...leadRow, status: 'Lost', score: 0, score_band: 'Low' }
    const { routes } = withScore({
      [`${P}/leads?limit=100`]: { body: { items: [lost], next_cursor: null } },
      [`${P}/leads/${LEAD}`]: {
        body: {
          ...lost,
          version: 1,
          score_breakdown: [{ factor: 'closed', label: 'Lost leads always score 0', points: 0 }],
        },
      },
    })
    mockApi(routes)
    renderLead()
    await openTab(/Scoring/)
    const why = await screen.findByRole('list', { name: 'Why this score' })
    expect(within(why).getByText('Lost leads always score 0')).toBeInTheDocument()
    expect(within(why).getByText('0')).toBeInTheDocument()
  })

  it('shows a Score column and filters the leads by score band', async () => {
    const { routes } = withScore()
    mockApi(routes)
    window.history.pushState({}, '', '/sales/leads')
    render(
      <AppProviders>
        <App />
      </AppProviders>,
    )
    expect(await screen.findByText('Ravi Rao')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: /Score/ })).toBeInTheDocument()
    expect(screen.getByTitle('High score')).toHaveTextContent('82')
    expect(screen.getByTitle('Low score')).toHaveTextContent('12')

    fireEvent.click(screen.getByRole('button', { name: /Filters/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Score band' }))
    fireEvent.click(screen.getByLabelText('High'))
    fireEvent.click(screen.getByRole('button', { name: 'Apply changes' }))
    await waitFor(() => expect(screen.queryByText('Ravi Rao')).not.toBeInTheDocument())
    expect(screen.getByText('Asha Rao')).toBeInTheDocument()
  })
})
