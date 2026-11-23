import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@shared/components'
import type { Channel } from '@shared/data/types'
import type { Row } from './api'
import { sourceChoices, type SourceChoices } from './groups'

const createLead = vi.fn()
vi.mock('../sales/services/leadService', () => ({
  createLead: (...args: unknown[]) => createLead(...args),
  listLeadRows: () => [],
}))

// Imported after the mock above so the form uses the fake `createLead`.
const { ManualLeadForm } = await import('./LeadsTab')

const CHOICES: SourceChoices = {
  digital: ['Google Ads', 'Instagram', 'AI calling'],
  offline: ['Walk-in & referral', 'Hoardings'],
  partner: 'Channel partners',
}

const row = (label: string, kind: string | null, key: string | null = label): Row => ({
  key,
  label,
  kind,
  state: 'Manual',
  isActive: true,
  leads: 0,
  visits: 0,
  booked: 0,
  spend: 0,
  perLead: null,
  perBooking: null,
  visitRate: null,
  lowVolume: false,
  noLeadsYet: false,
})

const channel = (name: string, kind: Channel['kind']): Channel =>
  ({ id: name, name, kind, state: 'Manual' }) as Channel

const optionsOf = (select: HTMLElement) =>
  within(select)
    .getAllByRole('option')
    .map((o) => o.textContent)

function renderForm() {
  return render(
    <ToastProvider>
      <ManualLeadForm choices={CHOICES} />
    </ToastProvider>,
  )
}
const pick = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const fillPerson = () => {
  fireEvent.change(screen.getByLabelText('Lead name'), { target: { value: 'Asha Rao' } })
  fireEvent.change(screen.getByLabelText('Phone'), { target: { value: '98765 43210' } })
}

beforeEach(() => createLead.mockReset())

describe('Add a lead by hand', () => {
  it('asks for the type first, and only then offers the sources of that type', () => {
    renderForm()
    const source = screen.getByLabelText('Source')
    expect(source).toBeDisabled()
    expect(optionsOf(screen.getByLabelText('Source type'))).toEqual([
      'Choose a source type',
      'Physical marketing',
      'Digital marketing',
      'Channel partners',
    ])

    pick('Source type', 'Digital marketing')
    expect(screen.getByLabelText('Source')).toBeEnabled()
    expect(optionsOf(screen.getByLabelText('Source'))).toEqual([
      'Choose a source',
      'Google Ads',
      'Instagram',
      'AI calling',
    ])

    pick('Source type', 'Physical marketing')
    expect(optionsOf(screen.getByLabelText('Source'))).toEqual([
      'Choose a source',
      'Walk-in & referral',
      'Hoardings',
    ])
  })

  it('forgets the chosen source when the type changes', () => {
    renderForm()
    pick('Source type', 'Digital marketing')
    pick('Source', 'Instagram')
    expect(screen.getByLabelText('Source')).toHaveValue('Instagram')
    pick('Source type', 'Physical marketing')
    expect(screen.getByLabelText('Source')).toHaveValue('')
  })

  it('records the lead under the real source the person chose', () => {
    renderForm()
    pick('Source type', 'Physical marketing')
    pick('Source', 'Hoardings')
    fillPerson()
    fireEvent.change(screen.getByLabelText('Campaign'), { target: { value: 'Diwali hoarding' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add lead' }))
    expect(createLead).toHaveBeenCalledTimes(1)
    expect(createLead.mock.calls[0][1]).toMatchObject({
      firstName: 'Asha',
      lastName: 'Rao',
      mobile: '9876543210',
      source: 'Hoardings',
      subSource: '',
      campaign: 'Diwali hoarding',
    })
    expect(screen.getByLabelText('Source type')).toHaveValue('') // the form starts over
  })

  it('has nothing more to choose for channel partners, and records them under that source', () => {
    renderForm()
    pick('Source type', 'Channel partners')
    expect(screen.queryByLabelText('Source')).not.toBeInTheDocument()
    expect(screen.getByText(/Recorded under Channel partners/)).toBeInTheDocument()
    fillPerson()
    fireEvent.click(screen.getByRole('button', { name: 'Add lead' }))
    expect(createLead.mock.calls[0][1]).toMatchObject({ source: 'Channel partners', subSource: '' })
  })

  it('says what is missing before it adds anything', () => {
    renderForm()
    fireEvent.click(screen.getByRole('button', { name: 'Add lead' }))
    expect(screen.getByText('Source type is required')).toBeInTheDocument()
    expect(screen.getByText('Enter the lead name')).toBeInTheDocument()
    expect(screen.getByText('Enter a phone number')).toBeInTheDocument()

    pick('Source type', 'Digital marketing')
    fillPerson()
    fireEvent.click(screen.getByRole('button', { name: 'Add lead' }))
    expect(screen.getByText('Source is required')).toBeInTheDocument()
    expect(createLead).not.toHaveBeenCalled()
  })
})

describe('the sources offered for each type', () => {
  it('come from the real sources, with built-in ones as digital and partners kept apart', () => {
    const choices = sourceChoices(
      [
        row('Google Ads', 'digital'),
        row('AI calling', 'built_in'),
        row('Hoardings', 'offline'),
        row('Newspaper', 'offline'),
        row('Channel partners', 'offline'),
        row('Unattributed', null, null),
      ],
      [],
    )
    expect(choices).toEqual({
      digital: ['Google Ads', 'AI calling'],
      offline: ['Hoardings', 'Newspaper'],
      partner: 'Channel partners',
    })
  })

  it("fall back to the application's own channel list until the real ones arrive", () => {
    const choices = sourceChoices(undefined, [
      channel('Instagram', 'digital'),
      channel('Walk-in & referral', 'offline'),
      channel('Channel partners', 'offline'),
    ])
    expect(choices.digital).toEqual(['Instagram'])
    expect(choices.offline).toEqual(['Walk-in & referral'])
    expect(choices.partner).toBe('Channel partners')
    expect(sourceChoices([], []).partner).toBe('Channel partners')
  })
})
