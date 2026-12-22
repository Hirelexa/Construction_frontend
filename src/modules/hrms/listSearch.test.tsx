import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AppProviders from '../../app/AppProviders'
import { mockApi } from '../../test/mockApi'
import ClearancePanel from './ClearancePanel'
import ReplacementQueue from './ReplacementQueue'
import { matchesQuery } from './search'

describe('matchesQuery', () => {
  it('needs every word somewhere, ignores case, and reads phones typed in pieces', () => {
    expect(matchesQuery('', 'anything')).toBe(true)
    expect(matchesQuery('  ', 'anything')).toBe(true)
    expect(matchesQuery('ravi', 'Ravi Kumar', 'W-000001')).toBe(true)
    expect(matchesQuery('ravi wo-001', 'Ravi Kumar', 'WO-001')).toBe(true)
    expect(matchesQuery('ravi wo-002', 'Ravi Kumar', 'WO-001')).toBe(false)
    expect(matchesQuery('98765 43210', '+919876543210')).toBe(true)
    expect(matchesQuery('+91-98765', '+919876543210')).toBe(true)
    // Short or mixed pieces are not phone numbers.
    expect(matchesQuery('987', 'W-000001')).toBe(false)
    expect(matchesQuery('kiran', null, undefined, '', 7)).toBe(false)
  })
})

const page = <T,>(items: T[]) => ({ items, total: items.length, limit: 100, offset: 0 })

describe('searching replacement requests', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('narrows the queue and says when nothing matches', async () => {
    const row = (id: string, worker: string, contractor: string, order: string) => ({
      id,
      contractor_name: contractor,
      project_name: 'Cedar',
      work_order_no: order,
      allocation_id: `a-${id}`,
      worker_id: `w-${id}`,
      worker_code: `W-00000${id}`,
      worker_name: worker,
      substitute_worker_id: null,
      substitute_worker_code: null,
      substitute_worker_name: null,
      reason_code: 'medical',
      reason: 'Hospitalised',
      needed_from: '2026-12-12',
      status: 'requested',
      created_at: '2026-12-10T08:00:00Z',
      decided_at: null,
      decision_note: null,
    })
    mockApi({
      '/hrms/workforce/replacements?limit=20&offset=0': {
        body: page([
          row('1', 'Ravi Kumar', 'Apex Masonry', 'WO-001'),
          row('2', 'Mohan Lal', 'Test Labour Co', 'WO-002'),
        ]),
      },
    })
    render(
      <AppProviders>
        <ReplacementQueue canDecide={false} onDecided={() => undefined} />
      </AppProviders>,
    )
    expect(await screen.findByText(/Ravi Kumar/)).toBeInTheDocument()
    const search = screen.getByLabelText('Search replacements')
    fireEvent.change(search, { target: { value: 'test labour' } })
    expect(screen.getByText('1 request found')).toBeInTheDocument()
    expect(screen.queryByText(/Ravi Kumar/)).not.toBeInTheDocument()
    expect(screen.getByText(/Mohan Lal/)).toBeInTheDocument()
    fireEvent.change(search, { target: { value: 'nobody' } })
    expect(screen.getByText('No replacement requests match')).toBeInTheDocument()
  })
})

describe('searching clearances and gate passes', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('asks the server for the matching workers and passes', async () => {
    const worker = (name: string, code: string) => ({
      worker_id: code,
      worker_code: code,
      worker_name: name,
      contractor_id: 'c1',
      contractor_name: 'Test Labour Co',
      project_id: 'p1',
      project_name: 'Cedar',
      document_compliance: 'compliant',
      induction_status: 'passed',
      induction_date: '2026-12-01',
      medical_fitness: 'fit',
      medical_valid_to: '2027-06-01',
      ppe_issued: true,
      ppe_items: ['Helmet'],
      ppe_issued_at: null,
      verified_by: null,
      verified_at: null,
      readiness: 'cleared',
      warnings: [],
      gate_pass: null,
    })
    const both = [worker('Mohan Lal', 'W-000004'), worker('Ravi Kumar', 'W-000001')]
    const { calls } = mockApi({
      '/hrms/workforce/clearances?only_warnings=false&limit=20&offset=0': {
        body: { ...page(both), deployed: 2, cleared: 2 },
      },
      '/hrms/workforce/clearances?only_warnings=false&q=mohan&limit=20&offset=0': {
        body: { ...page([both[0]]), deployed: 1, cleared: 1 },
      },
      '/hrms/workforce/gate-passes?pass_status=active&q=mohan&limit=20&offset=0': {
        body: page([]),
      },
    })
    render(
      <AppProviders>
        <ClearancePanel canManage={false} />
      </AppProviders>,
    )
    expect(await screen.findByText('Ravi Kumar')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Search clearances and gate passes'), {
      target: { value: 'mohan' },
    })
    expect(await screen.findByText('1 worker found')).toBeInTheDocument()
    expect(screen.queryByText('Ravi Kumar')).not.toBeInTheDocument()
    expect(
      calls.some((c) =>
        c.url.endsWith('/hrms/workforce/clearances?only_warnings=false&q=mohan&limit=20&offset=0'),
      ),
    ).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'Gate passes' }))
    expect(await screen.findByText('No gate passes match')).toBeInTheDocument()
    expect(screen.getByLabelText('Search clearances and gate passes')).toHaveAttribute(
      'placeholder',
      'Search by pass number, worker name or code',
    )
    await waitFor(() =>
      expect(screen.getByText('0 passs found'.replace('passs', 'passes'))).toBeInTheDocument(),
    )
  })
})
