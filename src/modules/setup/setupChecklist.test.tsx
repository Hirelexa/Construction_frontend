import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { startSession } from '../../shared/auth/session'
import { resetProject } from '../../shared/project/project'
import { apiError, mockApi } from '../../test/mockApi'
import SetupChecklist from './SetupChecklist'
import type { SetupStatus, SetupStepId } from './setupApi'
import { SETUP_LINKS } from './setupLinks'

const SETUP = '/projects/pid/setup'

const LABELS: Record<SetupStepId, [string, boolean, string]> = {
  project: ['Project added', true, 'No project yet'],
  structure: ['Towers', true, 'No towers yet'],
  units: ['Flats', true, 'No flats yet'],
  parking: ['Parking', false, 'No parking yet'],
  bank_account: ['Bank account', false, 'No bank account yet'],
  payment_plan: ['Payment plan', false, 'No payment plan yet'],
}
const DONE: Record<SetupStepId, string> = {
  project: 'Cedar',
  structure: '2 towers',
  units: '96 flats',
  parking: '120 bays',
  bank_account: '1 account',
  payment_plan: '1 plan',
}

/** A status where exactly the listed steps are done. */
const status = (done: SetupStepId[]): SetupStatus => {
  const steps = (Object.keys(LABELS) as SetupStepId[]).map((id) => ({
    id,
    label: LABELS[id][0],
    required: LABELS[id][1],
    done: done.includes(id),
    detail: done.includes(id) ? DONE[id] : LABELS[id][2],
  }))
  return {
    project_id: 'pid',
    complete: steps.every((s) => !s.required || s.done),
    steps,
  }
}

const renderList = (props: Partial<Parameters<typeof SetupChecklist>[0]> = {}) =>
  render(
    <AppProviders>
      <SetupChecklist projectId="pid" {...props} />
    </AppProviders>,
  )

const step = (label: string) => screen.getByText(label).closest('li') as HTMLElement

beforeEach(() => {
  window.localStorage.clear()
  resetProject()
  startSession(
    {
      id: 'u1',
      name: 'Praveena K',
      email: 'praveena@example.com',
      roleLabel: 'Administrator',
      organization: 'Demo Constructions',
      projects: 'All projects',
      permissions: ['inventory:view'],
    },
    'test-access-token',
    900,
  )
})

describe('Setup checklist', () => {
  it('shows every step open, with required and optional tags', async () => {
    mockApi({ [SETUP]: { body: status([]) } })
    renderList()
    expect(
      await screen.findByRole('heading', { name: '3 required steps left' }),
    ).toBeInTheDocument()
    expect(screen.getAllByLabelText('Not done')).toHaveLength(6)
    expect(screen.queryByLabelText('Done')).not.toBeInTheDocument()
    expect(within(step('Towers')).getByText('Required')).toBeInTheDocument()
    expect(within(step('Towers')).getByText('No towers yet')).toBeInTheDocument()
    expect(within(step('Parking')).getByText('Optional')).toBeInTheDocument()
    expect(screen.getAllByText('Required')).toHaveLength(3)
    expect(screen.getAllByText('Optional')).toHaveLength(3)
  })

  it('ticks the steps that are done and counts what is left', async () => {
    mockApi({ [SETUP]: { body: status(['project', 'structure', 'bank_account']) } })
    renderList()
    expect(await screen.findByRole('heading', { name: '1 required step left' })).toBeInTheDocument()
    expect(within(step('Project added')).getByLabelText('Done')).toBeInTheDocument()
    expect(within(step('Towers')).getByText('2 towers')).toBeInTheDocument()
    expect(within(step('Flats')).getByLabelText('Not done')).toBeInTheDocument()
    expect(screen.getAllByLabelText('Done')).toHaveLength(3)
    // A step that is done needs no link.
    expect(within(step('Towers')).queryByRole('link')).not.toBeInTheDocument()
    expect(within(step('Bank account')).queryByRole('link')).not.toBeInTheDocument()
    expect(within(step('Flats')).getByRole('link')).toBeInTheDocument()
  })

  it('says the project is ready when it is complete', async () => {
    mockApi({ [SETUP]: { body: status(['project', 'structure', 'units']) } })
    renderList()
    expect(
      await screen.findByRole('heading', { name: 'Your project is ready' }),
    ).toBeInTheDocument()
    // The optional steps are still open and still offer their link.
    expect(
      within(step('Parking')).getByRole('link', { name: 'Open Inventory' }),
    ).toBeInTheDocument()
  })

  it('links each open step to a screen that exists', async () => {
    mockApi({ [SETUP]: { body: status(['project']) } })
    renderList()
    await screen.findByRole('heading', { name: '2 required steps left' })
    expect(within(step('Towers')).getByRole('link', { name: 'Open Inventory' })).toHaveAttribute(
      'href',
      '/crm/inventory',
    )
    expect(within(step('Flats')).getByRole('link')).toHaveAttribute('href', '/crm/inventory')
    expect(within(step('Parking')).getByRole('link')).toHaveAttribute('href', '/crm/inventory')
    expect(
      within(step('Bank account')).getByRole('link', { name: 'Add a bank account' }),
    ).toHaveAttribute('href', '/crm/finance/reconciliation')
    // The app has no payment-plan screen yet, so that step offers no link.
    expect(within(step('Payment plan')).queryByRole('link')).not.toBeInTheDocument()
  })

  it('only links to routes the app really has', () => {
    const targets = [...new Set(Object.values(SETUP_LINKS).map((l) => l.to))]
    expect(targets.length).toBeGreaterThan(0)
    window.history.pushState({}, '', '/setup/nowhere')
    mockApi({})
    const nowhere = render(
      <AppProviders>
        <App />
      </AppProviders>,
    )
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    nowhere.unmount()
    for (const to of targets) {
      window.history.pushState({}, '', to)
      const view = render(
        <AppProviders>
          <App />
        </AppProviders>,
      )
      expect(screen.queryByRole('heading', { name: 'Page not found' }), to).not.toBeInTheDocument()
      view.unmount()
    }
  })

  it('tells the parent about each status', async () => {
    const onChange = vi.fn()
    mockApi({ [SETUP]: { body: status(['project']) } })
    renderList({ onChange })
    await screen.findByRole('heading', { name: '2 required steps left' })
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith(status(['project']))
  })

  it('reads the status again on Refresh, and when refreshToken changes', async () => {
    let done: SetupStepId[] = []
    const onChange = vi.fn()
    const { calls } = mockApi({ [SETUP]: () => ({ body: status(done) }) })
    const view = renderList({ onChange, refreshToken: 1 })
    await screen.findByRole('heading', { name: '3 required steps left' })

    done = ['project', 'structure']
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(await screen.findByRole('heading', { name: '1 required step left' })).toBeInTheDocument()
    expect(calls).toHaveLength(2)

    done = ['project', 'structure', 'units']
    view.rerender(
      <AppProviders>
        <SetupChecklist projectId="pid" onChange={onChange} refreshToken={2} />
      </AppProviders>,
    )
    expect(
      await screen.findByRole('heading', { name: 'Your project is ready' }),
    ).toBeInTheDocument()
    expect(calls).toHaveLength(3)
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(3))
    expect(onChange).toHaveBeenLastCalledWith(status(done))
  })

  it('shows the error, with a way to try again, when a refresh fails', async () => {
    let fail = false
    mockApi({
      [SETUP]: () =>
        fail
          ? { status: 500, body: apiError('boom', 'The server is busy.') }
          : { body: status([]) },
    })
    renderList()
    await screen.findByRole('heading', { name: '3 required steps left' })
    fail = true
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The server is busy.')
    fail = false
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(
      await screen.findByRole('heading', { name: '3 required steps left' }),
    ).toBeInTheDocument()
  })

  it('shows a loading note, then an error with a way to try again', async () => {
    let fail = true
    mockApi({
      [SETUP]: () =>
        fail
          ? { status: 500, body: apiError('boom', 'The server is busy.') }
          : { body: status([]) },
    })
    renderList()
    expect(screen.getByRole('status')).toHaveTextContent('Loading the setup steps')
    expect(await screen.findByRole('alert')).toHaveTextContent('The server is busy.')
    fail = false
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(
      await screen.findByRole('heading', { name: '3 required steps left' }),
    ).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })
})
