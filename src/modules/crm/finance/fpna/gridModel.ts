import { fromPaise, moneyInput, toPaise, type rc4 } from '@shared/api/planning'
import { conserves, splitByWeights, splitEven } from './money'

export type Method = rc4.Rc4Line['method']
/** Methods a person can fill in by hand; the others need a dated source snapshot from the server. */
export const HAND_METHODS: readonly Method[] = ['equal', 'manual', 'percentage']
export const BASIS_METHODS: readonly Method[] = [
  'seasonal',
  'sales',
  'milestone',
  'history',
  'recommendation',
]

/** Methods whose months come from twelve weights totalling 1; the basis methods also name a source record. */
export const isWeighted = (m: Method): boolean => m === 'percentage' || BASIS_METHODS.includes(m)

export const BASIS_NAME: Record<string, string> = {
  seasonal: 'seasonal pattern',
  sales: 'sales target',
  milestone: 'construction milestone',
  history: 'historical spending',
  recommendation: 'AI recommendation',
}

export type EditLine = {
  key: string
  department_id: string
  cost_center_id: string
  category_id: string
  campaign_id: string
  method: Method
  annual: string
  /** Month amounts typed for `manual`; twelve entries. */
  amounts: string[]
  /** Month weights typed for `percentage` (fractions of 1); twelve entries. */
  weights: string[]
  /** For a line loaded from the server with a basis method: its months, shown read-only. */
  fixed?: rc4.Rc4Bucket[]
  basis?: rc4.Rc4Source
}

/** The contract wants a client-generated UUID as a line's stable key. */
export const newLineKey = (): string => crypto.randomUUID()

export const blankLine = (): EditLine => ({
  key: newLineKey(),
  department_id: '',
  cost_center_id: '',
  category_id: '',
  campaign_id: '',
  method: 'equal',
  annual: '',
  amounts: Array(12).fill(''),
  weights: Array(12).fill(''),
})

export const dimsKey = (l: EditLine): string =>
  [l.department_id, l.cost_center_id, l.category_id, l.campaign_id].join('|')

export type Derived = { months: string[] | null; annual: string | null; problems: string[] }

/** The twelve month amounts of a line as the grid will show them, with every problem named. */
export function derive(l: EditLine): Derived {
  const problems: string[] = []
  if (l.method === 'equal') {
    const a = moneyInput(l.annual)
    if (a === null || a.startsWith('-'))
      return {
        months: null,
        annual: null,
        problems: ['Enter the annual amount (zero or more, two decimals at most).'],
      }
    return { months: splitEven(a, 12), annual: a, problems }
  }
  if (l.method === 'manual') {
    const vals = l.amounts.map((x) => moneyInput(x))
    if (vals.some((v) => v === null))
      problems.push('Every month needs an amount (use 0.00 for none).')
    if (vals.some((v) => v !== null && v.startsWith('-')))
      problems.push('A month cannot be negative.')
    if (problems.length) return { months: null, annual: null, problems }
    const months = vals as string[]
    return { months, annual: fromPaise(months.reduce((a, v) => a + toPaise(v), 0n)), problems }
  }
  if (isWeighted(l.method) && !l.fixed) {
    const a = moneyInput(l.annual)
    if (a === null || a.startsWith('-'))
      problems.push('Enter the annual amount (zero or more, two decimals at most).')
    if (BASIS_METHODS.includes(l.method) && !l.basis)
      problems.push(
        l.method === 'milestone'
          ? 'Milestone-based allocation needs a milestone snapshot from the server, which is not available yet (planned for the next contract supplement).'
          : `Choose the record the ${BASIS_NAME[l.method]} is based on.`,
      )
    const shares = a ? splitByWeights(a, l.weights) : null
    if (a && !shares)
      problems.push('The month weights must be numbers that total exactly 1 (for example 0.25).')
    if (!shares || !a || problems.length) return { months: null, annual: null, problems }
    return { months: shares, annual: a, problems }
  }
  if (l.fixed && l.fixed.length === 12) {
    const months = l.fixed.map((b) => b.amount)
    return { months, annual: fromPaise(months.reduce((a, v) => a + toPaise(v), 0n)), problems }
  }
  return {
    months: null,
    annual: null,
    problems: [
      `${l.method.replaceAll('_', ' ')} needs a dated supporting basis from the server; none can be chosen here yet.`,
    ],
  }
}

/** Problems that span lines or concern identity, not the arithmetic of one line. */
export function lineProblems(lines: readonly EditLine[]): Map<number, string[]> {
  const out = new Map<number, string[]>()
  const seen = new Map<string, number>()
  lines.forEach((l, i) => {
    const p: string[] = []
    if (!l.department_id) p.push('Choose the department.')
    if (!l.cost_center_id) p.push('Choose the cost centre.')
    if (!l.category_id) p.push('Choose the category.')
    const k = dimsKey(l)
    const first = seen.get(k)
    if (first !== undefined)
      p.push(
        `Line ${i + 1} repeats line ${first + 1}: one active line is allowed per department, cost centre, category and campaign.`,
      )
    else seen.set(k, i)
    const d = derive(l)
    p.push(...d.problems)
    if (d.months && d.annual && !conserves(d.annual, d.months))
      p.push('The months do not add up to the annual amount.')
    if (p.length) out.set(i, p)
  })
  return out
}

/** The request body for the preview: each line carries all twelve months, in order. */
export function toInput(
  head: {
    name: string
    fiscal_start: string
    owner_id: string
    policy: rc4.Rc4PlanInput['policy']
  },
  lines: readonly EditLine[],
  fiscalMonths: readonly string[],
): rc4.Rc4PlanInput {
  return {
    name: head.name.trim(),
    fiscal_start: head.fiscal_start,
    owner_id: head.owner_id,
    currency: 'INR',
    policy: head.policy,
    lines: lines.map((l) => {
      const d = derive(l)
      return {
        key: l.key,
        dimensions: {
          department_id: l.department_id,
          cost_center_id: l.cost_center_id,
          category_id: l.category_id,
          ...(l.campaign_id ? { campaign_id: l.campaign_id } : {}),
        },
        annual: d.annual ?? '0.00',
        method: l.method,
        months: fiscalMonths.map((m, i) => ({
          month: m,
          amount: d.months?.[i] ?? '0.00',
          ...(isWeighted(l.method) && !l.fixed ? { weight: l.weights[i] } : {}),
        })),
        ...(l.basis ? { basis: l.basis } : {}),
      }
    }),
  }
}

/** A saved plan as editable lines (months of hand methods become typed values). */
export function fromPlan(p: rc4.Rc4PlanInput): EditLine[] {
  return p.lines.map((l) => ({
    key: l.key || newLineKey(),
    department_id: l.dimensions.department_id,
    cost_center_id: l.dimensions.cost_center_id,
    category_id: l.dimensions.category_id,
    campaign_id: l.dimensions.campaign_id ?? '',
    method: l.method,
    annual: l.annual,
    amounts: l.months.map((b) => b.amount),
    weights: l.months.map((b) => b.weight ?? ''),
    fixed: BASIS_METHODS.includes(l.method) ? l.months : undefined,
    basis: l.basis,
  }))
}

/**
 * Month weights (fractions of 1, eight decimals, residue in the last month) from twelve amounts,
 * for example last year's spending. Null when nothing was spent: there is no pattern to copy.
 */
export function weightsFromAmounts(amounts: readonly string[]): string[] | null {
  const paise = amounts.map((a) => toPaise(a))
  const total = paise.reduce((a, b) => a + b, 0n)
  if (total <= 0n || paise.some((p) => p < 0n)) return null
  const SCALE = 10n ** 8n
  const w = paise.slice(0, -1).map((p) => (p * SCALE * 2n + total) / (total * 2n))
  const last = SCALE - w.reduce((a, b) => a + b, 0n)
  const text = (n: bigint) => `${n / SCALE}.${String(n % SCALE).padStart(8, '0')}`
  return [...w, last].map(text)
}
