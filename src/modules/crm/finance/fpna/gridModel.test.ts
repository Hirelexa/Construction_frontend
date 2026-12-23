import { describe, expect, it } from 'vitest'
import {
  blankLine,
  derive,
  lineProblems,
  toInput,
  weightsFromAmounts,
  type EditLine,
} from './gridModel'

const MONTHS = Array.from(
  { length: 12 },
  (_, i) => `${i < 9 ? 2027 : 2028}-${String(((i + 3) % 12) + 1).padStart(2, '0')}`,
)
const line = (over: Partial<EditLine>): EditLine => ({
  ...blankLine(),
  department_id: 'd',
  cost_center_id: 'c',
  category_id: 'k',
  ...over,
})

describe('twelve-month grid model', () => {
  it('F01: ₹1,20,00,000 equal becomes twelve ₹10,00,000', () => {
    const d = derive(line({ method: 'equal', annual: '12000000.00' }))
    expect(d.months).toEqual(Array(12).fill('1000000.00'))
  })
  it('F02: ₹100 equal gives eleven ₹8.33 then ₹8.37; 101% weights are refused', () => {
    const d = derive(line({ method: 'equal', annual: '100' }))
    expect(d.months?.[0]).toBe('8.33')
    expect(d.months?.[11]).toBe('8.37')
    const w = Array(12).fill('0')
    w[0] = '0.51'
    w[1] = '0.5'
    const bad = derive(line({ method: 'percentage', annual: '100', weights: w }))
    expect(bad.months).toBeNull()
    expect(bad.problems[0]).toMatch(/total exactly 1/)
  })
  it('manual months set the annual total; a blank or negative month is named', () => {
    const amounts = Array(12).fill('10.00')
    expect(derive(line({ method: 'manual', amounts })).annual).toBe('120.00')
    expect(
      derive(line({ method: 'manual', amounts: [...amounts.slice(0, 11), ''] })).problems[0],
    ).toMatch(/Every month/)
    expect(
      derive(line({ method: 'manual', amounts: [...amounts.slice(0, 11), '-1.00'] })).problems[0],
    ).toMatch(/negative/)
  })
  it('a basis method needs a chosen record, and milestone says no snapshot list exists yet', () => {
    const w = Array(12).fill('0.08333333').fill('0.08333337', 11)
    expect(
      derive(line({ method: 'seasonal', annual: '100.00', weights: w })).problems.join(),
    ).toMatch(/Choose the record the seasonal pattern/)
    expect(
      derive(line({ method: 'milestone', annual: '100.00', weights: w })).problems.join(),
    ).toMatch(/milestone snapshot/)
  })
  it('splits by weights once a basis record is chosen, and sends weights with the basis', () => {
    const basis = {
      module: 'sales',
      entity_type: 'sales_plan',
      entity_id: 'e',
      project_id: 'p',
      version: 1,
      reference: 'r',
    }
    const w = [...Array(11).fill('0.08'), '0.12']
    const l = line({ method: 'sales', annual: '100.00', weights: w, basis })
    expect(derive(l).months?.[11]).toBe('12.00')
    const out = toInput(
      { name: 'n', fiscal_start: '2027-04-01', owner_id: 'o', policy: 'approval' },
      [l],
      MONTHS,
    )
    expect(out.lines[0].basis).toEqual(basis)
    expect(out.lines[0].months[11].weight).toBe('0.12')
  })
  it('turns recorded spending into weights that total exactly 1, or nothing when none was spent', () => {
    const w = weightsFromAmounts(['100.00', '200.00', ...Array(10).fill('0.00')])!
    expect(w[0]).toBe('0.33333333')
    expect(w[1]).toBe('0.66666667')
    expect(w.reduce((a, x) => a + BigInt(x.replace('.', '')), 0n)).toBe(100000000n)
    expect(weightsFromAmounts(Array(12).fill('0.00'))).toBeNull()
  })
  it('gives every new line a UUID key, as the contract requires', () => {
    const k = [blankLine(), blankLine()].map((l) => l.key)
    expect(k[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
    expect(k[0]).not.toBe(k[1])
  })
  it('requires dimensions and refuses a repeated scope', () => {
    const a = line({ method: 'equal', annual: '10' })
    const p = lineProblems([a, { ...a, key: 'x' }, blankLine()])
    expect(p.get(1)?.[0]).toMatch(/repeats line 1/)
    expect(p.get(2)).toEqual(expect.arrayContaining(['Choose the department.']))
  })
  it('builds a request with twelve ordered months per line', () => {
    const r = toInput(
      { name: ' FY ', fiscal_start: '2027-04-01', owner_id: 'o', policy: 'approval' },
      [line({ method: 'equal', annual: '12000000.00' })],
      MONTHS,
    )
    expect(r.name).toBe('FY')
    expect(r.lines[0].months).toHaveLength(12)
    expect(r.lines[0].months[0]).toEqual({ month: MONTHS[0], amount: '1000000.00' })
  })
})
