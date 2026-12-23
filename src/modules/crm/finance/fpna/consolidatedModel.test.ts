import { describe, expect, it } from 'vitest'
import type { rc4 } from '@shared/api/planning'
import {
  byDepartment,
  byProject,
  compareFinancing,
  excludedProjects,
  reconcile,
} from './consolidatedModel'

const src = (project_id: string): rc4.Rc4Source => ({
  module: 'finance',
  entity_type: 'invoice',
  entity_id: '00000000-0000-4000-8000-000000000001',
  project_id,
  version: 1,
  reference: 'R',
})
const cash = (
  project: string,
  direction: 'in' | 'out',
  remaining: string,
  on: string | null,
): rc4.Rc4Cash => ({
  id: crypto.randomUUID(),
  source: src(project),
  obligation_key: 'k',
  direction,
  class: 'operating',
  stage: 'planned',
  amount: remaining,
  currency: 'INR',
  due_on: on,
  cleared_on: null,
  remaining,
  forecast_on: on,
})
const period = (start: string, over: Partial<rc4.Rc4Period> = {}): rc4.Rc4Period => ({
  start,
  end: start,
  opening: '0.00',
  collected: '0.00',
  other_in: '0.00',
  financing_in: '0.00',
  operating_out: '0.00',
  investing_out: '0.00',
  principal: '0.00',
  interest: '0.00',
  fees: '0.00',
  closing: '0.00',
  restricted: '0.00',
  available: '0.00',
  gap: '0.00',
  ...over,
})
const fc = (periods: rc4.Rc4Period[], peak: string | null): rc4.Rc4Forecast => ({
  id: 'f',
  data: {
    scope: 'organization',
    as_of: '2027-04-01',
    start: '2027-04-01',
    months: periods.length,
    grain: 'month',
    opening_source_id: 'o',
    reserve: '0.00',
    include_financing: true,
  },
  generated_at: '2027-04-01T00:00:00Z',
  coverage: [],
  complete: true,
  periods,
  first_breach: null,
  peak_gap: peak,
  unscheduled: '0.00',
  out_of_horizon: '0.00',
  scope_projects: [],
})

describe('consolidated model', () => {
  it('groups entries by project and month and keeps undated ones apart', () => {
    const rows = byProject([
      cash('p1', 'in', '100.10', '2027-04-05'),
      cash('p1', 'out', '40.05', '2027-04-20'),
      cash('p2', 'in', '0.01', '2027-05-01'),
      cash('p1', 'out', '9.00', null),
    ])
    const p1 = rows.find((r) => r.projectId === 'p1')!
    expect(p1.months.get('2027-04')).toEqual({ in: 10010n, out: 4005n })
    expect(p1.unscheduled.out).toBe(900n)
    expect(p1.totalOut).toBe(4905n)
    expect(rows).toHaveLength(2)
  })
  it('totals a department over every project, keeping the minus of an overrun', () => {
    const use = (dep: string, revised: string, consumed: string, available: string) =>
      ({
        dimensions: { department_id: dep, cost_center_id: 'c', category_id: 'k' },
        revised,
        consumed,
        open_commitments: '0.00',
        available,
      }) as rc4.Rc4Use
    const rows = byDepartment([
      use('d1', '100.00', '60.00', '40.00'),
      use('d1', '50.00', '80.00', '-30.00'),
      use('d2', '10.00', '1.00', '9.00'),
    ])
    expect(rows.find((r) => r.departmentId === 'd1')).toMatchObject({
      revised: 15000n,
      consumed: 14000n,
      available: 1000n,
    })
  })
  it('names projects the person may see that the forecast left out', () => {
    expect(excludedProjects(['a', 'b', 'c'], ['a', 'c'])).toEqual(['b'])
    expect(excludedProjects(['a'], ['a'])).toEqual([])
  })
  it('compares with-funding and operations-only closings and shows an unknown as null, never zero', () => {
    const w = fc(
      [
        period('2027-04-01', { closing: '500.00' }),
        period('2027-05-01', { closing: null, gap: null }),
      ],
      '0.00',
    )
    const wo = fc(
      [period('2027-04-01', { closing: '200.00' }), period('2027-05-01', { closing: '10.00' })],
      '50.00',
    )
    const r = compareFinancing(w, wo)
    expect(r.ok && r.rows[0].difference).toBe('300.00')
    expect(r.ok && r.rows[1].difference).toBeNull()
  })
  it('refuses to compare forecasts over different periods', () => {
    const r = compareFinancing(fc([period('2027-04-01')], null), fc([period('2027-05-01')], null))
    expect(r.ok).toBe(false)
  })
  it('reports the difference between the project rows and the consolidated figure', () => {
    const rows = byProject([
      cash('p1', 'in', '100.00', '2027-04-05'),
      cash('p1', 'out', '30.00', '2027-04-06'),
    ])
    const d = reconcile(rows, [
      period('2027-04-01', { collected: '100.00', operating_out: '25.00' }),
    ])
    expect(d).toEqual({ inflow: '0.00', outflow: '-5.00' })
  })
})
