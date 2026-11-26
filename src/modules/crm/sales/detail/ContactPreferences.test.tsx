import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { startSession } from '../../../../shared/auth/session'
import { bodyOf, mockApi } from '../../../../test/mockApi'
import { ConsentPanel } from './ContactPreferences'

const PATH = '/projects/pid/leads/lead-1/consents'

type Row = {
  channel: string
  status: string | null
  source: string | null
  note: string
  changed_at: string | null
  changed_by_name: string | null
}

const blank = (channel: string): Row => ({
  channel,
  status: null,
  source: null,
  note: '',
  changed_at: null,
  changed_by_name: null,
})

const signInWith = (permissions: string[]) =>
  startSession(
    {
      id: 'u1',
      name: 'Praveena K',
      email: 'praveena@example.com',
      roleLabel: 'Sales executive',
      organization: 'Demo Constructions',
      projects: 'All projects',
      permissions,
    },
    'test-access-token',
    900,
  )

beforeEach(() => signInWith(['sales:view', 'sales:edit']))

describe('Contact preferences', () => {
  it('shows each channel, who may be messaged, and records a change with a note', async () => {
    let rows: Row[] = [
      blank('whatsapp'),
      {
        ...blank('sms'),
        status: 'opted_out',
        source: 'reply',
        note: 'Replied STOP',
        changed_at: '2026-11-21T05:00:00Z',
        changed_by_name: 'Ravi Kumar',
      },
      {
        ...blank('email'),
        status: 'opted_out',
        source: 'unsubscribe_link',
        changed_at: '2026-11-22T05:00:00Z',
      },
      blank('call'),
    ]
    const puts: unknown[] = []
    mockApi({
      [PATH]: (init) => {
        if (init.method === 'PUT') {
          puts.push(JSON.parse(String(init.body)))
          rows = rows.map((r) =>
            r.channel === 'whatsapp'
              ? {
                  ...r,
                  status: 'opted_in',
                  source: 'form',
                  note: 'Website form',
                  changed_at: '2026-11-25T05:00:00Z',
                  changed_by_name: 'Praveena K',
                }
              : r,
          )
        }
        return { body: { lead_id: 'lead-1', channels: rows } }
      },
    })
    render(<ConsentPanel projectId="pid" leadId="lead-1" />)
    const panel = await screen.findByRole('region', { name: 'Contact preferences' })
    const items = await within(panel).findAllByRole('listitem')
    expect(items.map((i) => i.textContent?.split(/Opted|Not asked/)[0])).toEqual([
      'WhatsApp',
      'SMS',
      'Email',
      'Calls',
    ])
    expect(items[0]).toHaveTextContent('Not asked')
    expect(items[0]).toHaveTextContent('Only after they opt in.')
    expect(items[1]).toHaveTextContent('Opted out')
    expect(items[1]).toHaveTextContent('Unless they opt out. · Reply · 21 Nov · Ravi Kumar')
    expect(items[1]).toHaveTextContent('Replied STOP')
    expect(items[2]).toHaveTextContent('Unsubscribe link · 22 Nov')
    expect(items[3]).toHaveTextContent('AI calls only after they opt in.')

    fireEvent.click(within(panel).getByRole('button', { name: 'Change WhatsApp' }))
    const choices = within(panel).getByRole('group', { name: 'WhatsApp consent' })
    fireEvent.click(within(choices).getByRole('button', { name: 'Opted in' }))
    fireEvent.change(within(panel).getByLabelText('How we know'), { target: { value: 'Form' } })
    fireEvent.change(within(panel).getByLabelText('Note'), {
      target: { value: ' Website form ' },
    })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(items[0]).toHaveTextContent('Form · 25 Nov · Praveena K'))
    expect(within(items[0]).getByText('Opted in')).toBeInTheDocument()
    expect(within(items[0]).queryByRole('group')).not.toBeInTheDocument()
    expect(puts).toEqual([
      { channel: 'whatsapp', status: 'opted_in', source: 'form', note: 'Website form' },
    ])
  })

  it('clears a channel back to "not asked"', async () => {
    const { calls } = mockApi({
      [PATH]: (init) => ({
        body: {
          lead_id: 'lead-1',
          channels:
            init.method === 'PUT'
              ? [blank('whatsapp'), blank('sms'), blank('email'), blank('call')]
              : [
                  blank('whatsapp'),
                  { ...blank('sms'), status: 'opted_in', source: 'manual' },
                  blank('email'),
                  blank('call'),
                ],
        },
      }),
    })
    render(<ConsentPanel projectId="pid" leadId="lead-1" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Change SMS' }))
    fireEvent.click(
      within(screen.getByRole('group', { name: 'SMS consent' })).getByRole('button', {
        name: 'Not asked',
      }),
    )
    expect(screen.queryByLabelText('How we know')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByRole('button', { name: 'Change SMS' })
    expect(bodyOf(calls.at(-1)!)).toEqual({
      channel: 'sms',
      status: null,
      source: 'manual',
      note: '',
    })
  })

  it('offers no changes without sales:edit', async () => {
    signInWith(['sales:view'])
    mockApi({
      [PATH]: {
        body: {
          lead_id: 'lead-1',
          channels: [blank('whatsapp'), blank('sms'), blank('email'), blank('call')],
        },
      },
    })
    render(<ConsentPanel projectId="pid" leadId="lead-1" />)
    expect(await screen.findAllByText('Not asked')).toHaveLength(4)
    expect(screen.queryByRole('button', { name: /Change/ })).not.toBeInTheDocument()
  })
})
