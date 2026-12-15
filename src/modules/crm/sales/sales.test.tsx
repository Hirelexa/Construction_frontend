import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../../app/App'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { CURRENT_USER_ID } from './constants'
import { applyFilters } from './list/filtering'
import { logCall } from './services/entityService'
import {
  convertLead,
  createLead,
  importLeadRows,
  importProblems,
  listLeadRows,
  unreadableBudgets,
  updateLead,
} from './services/leadService'
import { listOpportunityRows } from './services/opportunityService'
import { validateFiles } from './services/documentService'
import { createSeed } from '../../../test/salesSeed'
import { getDb, resetDb } from './store'
import { leadFilters, leadTabs } from './pages/leadConfig'
import { oppTabs } from './pages/oppConfig'
import { pageWindow } from '@shared/utils/pageWindow'

function renderAt(path: string) {
  window.localStorage.clear()
  startSession(
    {
      id: 'u1',
      name: 'Praveena K',
      email: 'praveena@example.com',
      roleLabel: 'Administrator',
      organization: 'Demo Constructions',
      projects: 'All projects',
      permissions: ['dashboard:view', 'sales:view'],
    },
    'test-access-token',
    900,
  )
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

beforeEach(() => resetDb(createSeed()))

describe('seed data', () => {
  it('matches the reference tab counts', () => {
    const leads = listLeadRows(getDb())
    const count = (id: string) => leads.filter(leadTabs.find((t) => t.id === id)!.predicate).length
    expect(leads).toHaveLength(3328)
    expect(count('lost')).toBe(2874)
    expect(count('active')).toBe(7)
    expect(count('junk')).toBe(134)
    expect(count('notcontacted')).toBe(3)
    expect(count('qualified')).toBe(310)
    expect(count('reengaged')).toBe(285)
    expect(count('favourites')).toBe(0)

    const opps = listOpportunityRows(getDb())
    const o = (id: string) => opps.filter(oppTabs.find((t) => t.id === id)!.predicate).length
    expect(opps).toHaveLength(321)
    expect([o('open'), o('won'), o('lost'), o('favourites'), o('reengaged')]).toEqual([
      30, 13, 278, 7, 19,
    ])
  })
})

describe('services', () => {
  it('logs a call with status and rating side effects', () => {
    const lead = getDb().leads[0]
    logCall(CURRENT_USER_ID, lead.id, {
      summary: 'Spoke',
      status: 'Active',
      rating: 'Hot',
      date: '2026-11-05',
      startTime: '10:00',
      endTime: '10:02',
    })
    const db = getDb()
    expect(db.leads[0].status).toBe('Active')
    expect(db.calls.find((c) => c.summary === 'Spoke')?.durationSec).toBe(120)
    const titles = db.activities.filter((a) => a.entityId === lead.id).map((a) => a.title)
    expect(titles).toContain('Conversation logged by Praveena Kodali')
    expect(titles).toContain('Lead status changed from Not Contacted to Active by Praveena Kodali')
    expect(titles).toContain('Lead Rating added as Hot by Praveena Kodali')
  })

  it('creates and converts a lead', () => {
    const lead = createLead(CURRENT_USER_ID, {
      firstName: 'Zed',
      mobile: '9999999999',
      source: 'Manual',
      subSource: 'Walk-in',
    })
    expect(getDb().leads[0].id).toBe(lead.id)
    const opp = convertLead(CURRENT_USER_ID, lead.id, {
      ownerId: 'u5',
      stage: 'Follow Up',
      preferredBudget: '₹ 40 L',
      configuration: '2 BHK',
    })
    expect(opp.status).toBe('Open')
    expect(getDb().leads[0].status).toBe('Converted to Opportunity')
    updateLead(CURRENT_USER_ID, lead.id, { leadOwnerId: 'u3' })
    expect(getDb().leads[0].leadOwnerId).toBe('u3')
  })

  it('keeps a budget and files it in a price band', () => {
    const lead = createLead(CURRENT_USER_ID, {
      firstName: 'Zed',
      mobile: '9999999998',
      source: 'Manual',
      subSource: 'Walk-in',
      budget: 14_000_000,
    })
    const rows = listLeadRows(getDb())
    const band = (value: string) =>
      applyFilters(rows, leadFilters(), { budget: { condition: 'Is', values: [value] } })
    expect(band('₹1 Cr – ₹2 Cr').map((r) => r.id)).toContain(lead.id)
    expect(band('Below ₹50 L').map((r) => r.id)).not.toContain(lead.id)
    updateLead(CURRENT_USER_ID, lead.id, { budget: undefined })
    expect(getDb().leads.find((l) => l.id === lead.id)?.budget).toBeUndefined()
  })

  it('reads the budget column of an import and points at rows it cannot read', () => {
    const header = [
      'firstName',
      'lastName',
      'mobile',
      'email',
      'channel',
      'campaign',
      'notes',
      'budget',
    ]
    const good = ['Asha', 'Rao', '9876500301', '', '', '', '', '1.4 Cr']
    const blank = ['Ravi', '', '9876500302', '', '', '', '']
    expect(unreadableBudgets([header, good, blank, [...good.slice(0, 7), 'lots']])).toEqual([4])
    expect(importLeadRows(CURRENT_USER_ID, [header, good, blank])).toBe(2)
    const asha = getDb().leads.find((l) => l.mobile === '9876500301')
    expect(asha?.budget).toBe(14_000_000)
  })

  it('keeps what the buyer is looking for and filters on it', () => {
    const lead = createLead(CURRENT_USER_ID, {
      firstName: 'Zed',
      mobile: '9999999997',
      source: 'Manual',
      subSource: 'Walk-in',
      propertyTypes: ['Villa', '3 BHK'],
      purchaseTimeline: '90_days',
      city: ' Pune ',
      nri: true,
    })
    expect(lead).toMatchObject({
      propertyTypes: ['3 BHK', 'Villa'],
      purchaseTimeline: '90_days',
      city: 'Pune',
      nri: true,
    })
    const rows = listLeadRows(getDb())
    const hits = (id: string, value: string) =>
      applyFilters(rows, leadFilters(), { [id]: { condition: 'Is', values: [value] } }).map(
        (r) => r.id,
      )
    expect(hits('propertyType', 'Villa')).toEqual([lead.id])
    expect(hits('timeline', 'Within 90 days')).toEqual([lead.id])
    expect(hits('city', 'Pune')).toEqual([lead.id])
    expect(hits('nri', 'Yes')).toEqual([lead.id])
    expect(hits('propertyType', 'Plot')).toEqual([])
  })

  it('reads the new import columns and points at the cells it cannot read', () => {
    const header = [
      'firstName',
      'lastName',
      'mobile',
      'email',
      'channel',
      'campaign',
      'notes',
      'budget',
      'bhk',
      'timeline',
      'city',
      'nri',
    ]
    const good = [
      'Asha',
      'Rao',
      '9876500301',
      '',
      '',
      '',
      '',
      '',
      '2/3 BHK',
      '3 months',
      'Pune',
      'yes',
    ]
    const old = ['Ravi', '', '9876500302', '', '', '', '', '95 L'] // a file from before
    expect(importProblems([header, good, old])).toEqual([])
    const bad = [
      header,
      good,
      [...good.slice(0, 8), 'penthouse', 'soon-ish', 'x'.repeat(81), 'maybe'],
    ]
    expect(importProblems(bad)).toEqual([
      'The property type on row 3 cannot be read. Write it like 3 BHK, 2/3 BHK, Villa or Plot, or leave it empty.',
      'The timeline on row 3 cannot be read. Write it like immediately, 3 months or later, or leave it empty.',
      'The city on row 3 cannot be read. Keep it to 80 characters, or leave it empty.',
      'The NRI on row 3 cannot be read. Write yes or no, or leave it empty.',
    ])
    expect(importLeadRows(CURRENT_USER_ID, [header, good, old])).toBe(2)
    const asha = getDb().leads.find((l) => l.mobile === '9876500301')
    expect(asha).toMatchObject({
      propertyTypes: ['2 BHK', '3 BHK'],
      purchaseTimeline: '90_days',
      city: 'Pune',
      nri: true,
    })
    expect(getDb().leads.find((l) => l.mobile === '9876500302')?.nri).toBe(false)
  })

  it('filters with Is / Is not', () => {
    const rows = listLeadRows(getDb())
    const defs = leadFilters()
    const is = applyFilters(rows, defs, { status: { condition: 'Is', values: ['Active'] } })
    const not = applyFilters(rows, defs, { status: { condition: 'Is not', values: ['Active'] } })
    expect(is).toHaveLength(7)
    expect(not).toHaveLength(3321)
  })

  it('validates uploads and builds page windows', () => {
    expect(validateFiles([{ name: 'a.exe', size: 1 }])).toMatch(/unsupported/)
    expect(validateFiles([{ name: 'a.pdf', size: 30 * 1024 * 1024 }])).toMatch(/20 MB/)
    expect(
      validateFiles(Array.from({ length: 8 }, (_, i) => ({ name: `${i}.pdf`, size: 1 }))),
    ).toMatch(/Up to 7/)
    expect(validateFiles([{ name: 'a.pdf', size: 1 }])).toBe('')
    expect(pageWindow(1, 34)).toEqual([1, 2, 3, '…', 34])
    expect(pageWindow(2, 5)).toEqual([1, 2, 3, 4, 5])
  })
})

describe('sales ui', () => {
  it('opens Sales from the side rail', () => {
    renderAt('/dashboard')
    fireEvent.click(
      within(screen.getByRole('navigation', { name: 'Main navigation' })).getByRole('link', {
        name: 'Sales',
      }),
    )
    expect(screen.getByRole('heading', { name: 'Opportunities' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/crm/sales/opportunities')
    const salesNav = screen.getByRole('navigation', { name: 'Sales sections' })
    expect(within(salesNav).getByRole('link', { name: 'Opportunities' })).toBeInTheDocument()
    expect(
      within(salesNav).getByRole('link', { name: 'Hot / Warm / Cold Leads' }),
    ).toBeInTheDocument()
    expect(within(salesNav).getByRole('link', { name: 'Negotiations' })).toBeInTheDocument()
    expect(within(salesNav).getByRole('link', { name: 'Cost Sheets' })).toBeInTheDocument()
    expect(within(salesNav).getByRole('link', { name: 'Booking Requests' })).toBeInTheDocument()
    expect(
      within(salesNav).queryByRole('link', { name: 'Schedule Site Visits' }),
    ).not.toBeInTheDocument()
    expect(within(salesNav).queryByRole('link', { name: 'Bookings' })).not.toBeInTheDocument()
    expect(within(salesNav).queryByRole('link', { name: 'Documents' })).not.toBeInTheDocument()
  })

  it('shows leads with live tab counts and switches tabs', () => {
    renderAt('/sales/leads')
    expect(screen.getByRole('heading', { name: 'Leads' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /All Leads/ })).toHaveTextContent('3328')
    fireEvent.click(screen.getByRole('tab', { name: /^Active/ }))
    expect(screen.getByText(/of 7 results/)).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Vijaykumar' }).length).toBeGreaterThan(0)
  })

  it('logs a call from the list and bumps the call count', () => {
    renderAt('/sales/leads?tab=notcontacted')
    fireEvent.click(screen.getAllByRole('button', { name: /Log a call for Kushal/ })[0])
    const drawer = screen.getByRole('dialog', { name: 'Log a Call' })
    const save = within(drawer).getByRole('button', { name: 'Save' })
    expect(save).toBeDisabled()
    fireEvent.change(within(drawer).getByPlaceholderText('Enter call summary here'), {
      target: { value: 'Interested' },
    })
    fireEvent.click(save)
    expect(getDb().calls.some((c) => c.summary === 'Interested')).toBe(true)
  })

  it('applies a filter from the modal', () => {
    renderAt('/sales/leads')
    fireEvent.click(screen.getByRole('button', { name: /Filters/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Status' }))
    fireEvent.click(screen.getByLabelText('Active'))
    fireEvent.click(screen.getByRole('button', { name: 'Apply changes' }))
    expect(screen.getByRole('button', { name: /Filters/ })).toHaveTextContent('1')
    expect(screen.getByText(/of 7 results/)).toBeInTheDocument()
  })

  it('renders lead detail tabs and empty states', () => {
    renderAt(`/sales/leads/${getDb().leads[0].id}`)
    expect(screen.getByText('System added the lead Kushal')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: /Insights/ }))
    expect(screen.getByText(/not enabled for your account/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: /Notes/ }))
    expect(screen.getByText('No notes available')).toBeInTheDocument()
  })

  it('edits a lead budget the way people write it', () => {
    renderAt(`/sales/leads/${getDb().leads[0].id}`)
    expect(screen.getByText('Add budget')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Edit Budget' }))
    fireEvent.change(screen.getByLabelText('Budget'), { target: { value: 'lots' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Budget' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Write it like 95 L, 1.4 Cr or 9500000')
    fireEvent.click(screen.getByRole('button', { name: 'Edit Budget' }))
    fireEvent.change(screen.getByLabelText('Budget'), { target: { value: '1.4 Cr' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Budget' }))
    expect(screen.getByText('₹1.40 Cr')).toBeInTheDocument()
    expect(getDb().leads[0].budget).toBe(14_000_000)
  })

  it('edits what the buyer is looking for on a lead', () => {
    renderAt(`/sales/leads/${getDb().leads[0].id}`)
    fireEvent.click(screen.getByRole('button', { name: 'Select Property type' }))
    fireEvent.click(screen.getByLabelText('3 BHK'))
    fireEvent.click(screen.getByLabelText('Villa'))
    fireEvent.change(screen.getByLabelText('Buying timeline'), {
      target: { value: 'Within 6 months' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Edit City' }))
    fireEvent.change(screen.getByLabelText('City'), { target: { value: ' Dubai ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save City' }))
    fireEvent.change(screen.getByLabelText('NRI'), { target: { value: 'Yes' } })
    expect(getDb().leads[0]).toMatchObject({
      propertyTypes: ['3 BHK', 'Villa'],
      purchaseTimeline: '6_months',
      city: 'Dubai',
      nri: true,
    })
    expect(screen.getByText('Dubai')).toBeInTheDocument()
  })

  it('does not show them on an opportunity', () => {
    renderAt(`/sales/opportunities/${getDb().opportunities[0].id}`)
    expect(screen.getByText('Opportunity Owner')).toBeInTheDocument()
    expect(screen.queryByLabelText('Buying timeline')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Select Property type' })).not.toBeInTheDocument()
  })

  it('adds a lead with what the buyer is looking for', () => {
    renderAt('/sales/leads')
    fireEvent.click(screen.getByRole('button', { name: /Add lead/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Add one lead' }))
    const drawer = screen.getByRole('dialog', { name: 'Add lead' })
    fireEvent.change(within(drawer).getByLabelText(/First name/), { target: { value: 'Nia' } })
    fireEvent.change(within(drawer).getByLabelText(/Mobile/), { target: { value: '9876500999' } })
    fireEvent.change(within(drawer).getByLabelText(/^Type/), {
      target: { value: 'Physical marketing' },
    })
    fireEvent.change(within(drawer).getByLabelText(/^Source/), { target: { value: 'Manual' } })
    const sub = within(drawer).getByLabelText(/Sub Source/) as HTMLSelectElement
    fireEvent.change(sub, { target: { value: sub.options[1]!.value } })
    fireEvent.click(within(drawer).getByRole('button', { name: '2 BHK' }))
    fireEvent.change(within(drawer).getByLabelText('Buying timeline'), {
      target: { value: 'Immediately' },
    })
    fireEvent.change(within(drawer).getByLabelText('City they live in'), {
      target: { value: 'Pune' },
    })
    fireEvent.click(within(drawer).getByLabelText('NRI (lives outside India)'))
    fireEvent.click(within(drawer).getByRole('button', { name: 'Add lead' }))
    expect(getDb().leads[0]).toMatchObject({
      firstName: 'Nia',
      propertyTypes: ['2 BHK'],
      purchaseTimeline: 'immediate',
      city: 'Pune',
      nri: true,
    })
  })

  it('calls the page Opportunities, at its old address too, and a won deal Booked', () => {
    renderAt('/sales/qualified-leads')
    expect(screen.getByRole('heading', { name: 'Opportunities' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /^Booked/ })).toHaveTextContent('13')
    expect(screen.queryByRole('tab', { name: /^Won/ })).not.toBeInTheDocument()
  })

  it('calls a converted lead converted, not visited', () => {
    renderAt('/sales/leads')
    expect(screen.getByRole('tab', { name: /^Converted to Opportunity/ })).toBeInTheDocument()
    expect(screen.queryByText('Site visits done')).not.toBeInTheDocument()
  })

  it('lists and schedules site visits under Sales', () => {
    renderAt('/sales/site-visits')
    expect(screen.getByRole('heading', { name: 'Schedule Site Visits' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Schedule site visit/ }))
    const dialog = screen.getByRole('dialog', { name: 'Schedule site visit' })
    fireEvent.change(within(dialog).getByLabelText(/Date & time/), {
      target: { value: '2026-12-10T11:30' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Schedule visit' }))
    expect(getDb().siteVisits.some((v) => v.scheduledAt === '2026-12-10T11:30')).toBe(true)
  })

  it('shows Documents under Bookings', () => {
    renderAt('/bookings/documents')
    expect(screen.getByText('No documents yet')).toBeInTheDocument()
  })

  it('lists legacy sales bookings and opens the form detail', () => {
    renderAt('/sales/bookings')
    expect(screen.getByText('All bookings in Cedar')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Search bookings'), { target: { value: '204' } })
    expect(screen.getByText('Booking Cancelled')).toBeInTheDocument()
    renderAt(`/sales/bookings/${getDb().bookings[0].id}`)
    expect(screen.getAllByText('Agreement/ Registration details').length).toBeGreaterThan(0)
  })
})
