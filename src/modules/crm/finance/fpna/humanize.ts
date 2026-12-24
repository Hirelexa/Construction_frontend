import { displayMoney } from '@shared/planning'
import { label } from './format'

/** What a person calls the records the server names by their internal type. */
const ENTITY: Record<string, string> = {
  fpna_plan: 'Budget',
  plan: 'Budget',
  budget: 'Budget',
  fpna_adjustment: 'Budget movement',
  fpna_facility: 'Company facility',
  facility: 'Company facility',
  fpna_debt_event: 'Debt event',
  fpna_match: 'Bank match',
  fpna_closure: 'Month close',
  fpna_revenue_plan: 'Revenue plan',
  fpna_scenario: 'Scenario',
  fpna_insight: 'Insight',
  fpna_exception: 'Exception',
  bank_check: 'Bank check',
  budget_check: 'Budget check',
  budget_use: 'Budget use',
  receivables: 'Receivables',
  expense_history: 'Expense history',
  sales_plan: 'Sales plan',
  marketing_plan: 'Marketing plan',
}
const sentence = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)
export const entityName = (type: string): string =>
  ENTITY[type] ?? sentence(label(type.replace(/^fpna_/, '')))

const UUID = /\b([0-9a-f]{8})-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/g
/** A record number the server put in a sentence, shortened so a raw identifier never fills the page. */
export const maskIds = (text: string): string => text.replace(UUID, '#$1')

const MONEY = /^-?\d{1,16}\.\d{2}$/
/** A value from a server record: an amount in Indian format, anything else with identifiers shortened. */
export const valueText = (v: string | null | undefined): string =>
  v === null || v === undefined ? '—' : MONEY.test(v) ? displayMoney(v) : maskIds(v)

const AMOUNT = /(?<![\d.,#-])(-?\d{4,16}\.\d{2})(?![\d])/g
const MONTH = /\b(\d{4})-(0[1-9]|1[0-2])\b(?!-\d)/g
const NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/**
 * A sentence the server wrote, made readable: amounts in the Indian system, months by name, and
 * record numbers shortened. The wording itself is the server's and is never changed.
 */
export const prose = (text: string): string =>
  maskIds(text)
    .replace(AMOUNT, (m) => displayMoney(m))
    .replace(MONTH, (_m, y: string, mo: string) => `${NAMES[Number(mo) - 1]} ${y}`)

/** The six deterministic insight rules (RC4 final, F17), in plain words. */
export const INSIGHT_RULE: Record<string, string> = {
  underspend: 'Unused budget',
  overrun: 'Spending over budget',
  collection_risk: 'Collection risk',
  shortage: 'Cash shortage',
  channel_cost: 'Marketing cost per booking',
  debt_dependency: 'Depends on new borrowing',
}
export const insightRule = (kind: string): string => INSIGHT_RULE[kind] ?? sentence(label(kind))

/** What each evidence figure the rules return measures. */
const METRIC: Record<string, string> = {
  transferable: 'Transferable (eligible unused)',
  revised: 'Revised budget for the line',
  overrun: 'Over the line',
  overdue: 'Overdue demands',
  owed: 'Unpaid demands',
  first_breach: 'First reserve breach',
  peak_gap: 'Largest shortfall',
  cost_per_booking: 'Cost per booking',
  bookings: 'Net bookings',
  first_breach_without_financing: 'First breach without new financing',
}
export const evidenceMetric = (metric: string): string =>
  METRIC[metric] ?? sentence(label(metric))

const ISO_DATE = /^\d{4}-\d{2}-\d{2}/
/** An evidence value by its unit: money in the Indian system, a date, or a count. */
export function evidenceValue(value: string, unit: string): string {
  if (unit === 'INR') return MONEY.test(value) ? displayMoney(value) : valueText(value)
  if (unit === 'date') {
    if (!value) return 'None'
    if (!ISO_DATE.test(value)) return maskIds(value)
    const [y, m, d] = value.slice(0, 10).split('-').map(Number)
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    })
  }
  if (unit === 'count') {
    const n = Number(value)
    return Number.isFinite(n) ? new Intl.NumberFormat('en-IN').format(n) : maskIds(value)
  }
  return `${valueText(value)} ${unit}`
}

/** A note the server adds to an insight's limits when a configured model provider could not be used (F18). */
export const isProviderFallbackNote = (text: string): boolean =>
  /model provider|ai provider/i.test(text) && /rules/i.test(text)

/**
 * How an approval's subject reads in a list: its kind and its reference, without saying the kind
 * twice and without internal codes (underscores) or raw identifiers.
 */
export const subjectText = (type: string, reference: string): string => {
  const name = entityName(type)
  const ref = prose(reference).replaceAll('_', ' ')
  return ref.toLowerCase().startsWith(name.toLowerCase()) ? ref : `${name} · ${ref}`
}
