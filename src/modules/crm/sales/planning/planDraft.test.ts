import { describe, expect, it } from 'vitest'
import {
  History,
  bulkSet,
  copyMonth,
  draftProblems,
  emptyDraft,
  parsePaste,
  removeLines,
  toPlanDraft,
  type GridLine,
} from './planDraft'

const line = (over: Partial<GridLine> = {}): GridLine => ({
  key: 'a',
  month: '2026-11-01',
  tower_id: 't1',
  quantity: '1',
  area_per_unit_sqft: '2450',
  rate_per_sqft: '7900',
  premium_per_unit: '0',
  discount_per_unit: '0',
  payment_plan_id: 'pp',
  ...over,
})
const valid = () => ({
  ...emptyDraft('2026-11-01'),
  general: { ...emptyDraft('2026-11-01').general, name: 'P', owner_id: 'o' },
  lines: [line()],
})

describe('plan draft', () => {
  it('has no problems when complete', () => {
    expect(draftProblems(valid())).toEqual({ general: [], lines: [] })
  })
  it('flags a reversed range, missing owner and bad lines', () => {
    const d = valid()
    d.general.date_to = d.general.date_from
    d.general.owner_id = ''
    d.lines = [line({ quantity: '0', unit_id: 'u', area_per_unit_sqft: '0' })]
    const p = draftProblems(d)
    expect(p.general).toHaveLength(2)
    expect(p.lines.map((x) => x.field).sort()).toEqual(['area_per_unit_sqft', 'quantity'])
  })
  it('serialises exact decimal strings and omits empty optionals', () => {
    const out = toPlanDraft(valid())
    expect(out.lines[0]).toEqual({
      month: '2026-11-01',
      tower_id: 't1',
      quantity: 1,
      area_per_unit_sqft: '2450',
      rate_per_sqft: '7900',
      premium_per_unit: '0.00',
      discount_per_unit: '0.00',
      payment_plan_id: 'pp',
    })
    expect('scenario_id' in out).toBe(false)
  })
  it('copies a month without mutating the original and bulk edits selected lines', () => {
    const base = [line({ key: 'a' }), line({ key: 'b', month: '2026-12-01' })]
    const copied = copyMonth(base, '2026-11-01', '2027-01-01')
    expect(copied).toHaveLength(3)
    expect(copied[2].month).toBe('2027-01-01')
    expect(copied[2].key).not.toBe('a')
    expect(base).toHaveLength(2)
    const edited = bulkSet(copied, new Set(['a']), 'rate_per_sqft', '8000')
    expect(edited.map((l) => l.rate_per_sqft)).toEqual(['8000', '7900', '7900'])
    expect(removeLines(edited, new Set(['a']))).toHaveLength(2)
  })
  it('undoes snapshots in reverse order', () => {
    const h = new History<number>()
    h.push(1)
    h.push(2)
    expect([h.undo(), h.undo(), h.undo()]).toEqual([2, 1, undefined])
    expect(h.canUndo).toBe(false)
  })
  it('validates pasted spreadsheet cells per row', () => {
    const r = parsePaste('2\t2,450\t7900\n1\tx\t8000\n1\t1\t1', 0, 0, 2)
    expect(r.updates).toContainEqual({ index: 0, field: 'area_per_unit_sqft', value: '2450' })
    expect(r.errors.map((e) => e.row)).toEqual([2, 3])
  })
})
