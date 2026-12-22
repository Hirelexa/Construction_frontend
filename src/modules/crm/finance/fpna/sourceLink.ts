import type { rc4 } from '@shared/api/planning'

/**
 * Where a source record lives in the app. Only record kinds the app has a screen for are linked; any
 * other source is named with its reference and version, never linked to a guessed page.
 */
export function sourceHref(s: rc4.Rc4Source): string | null {
  switch (s.entity_type) {
    case 'sales_plan':
      return `/crm/sales/planning/${s.entity_id}`
    case 'marketing_plan':
      return '/crm/marketing/projections'
    case 'invoice':
    case 'demand_letter':
      return '/crm/finance/invoices'
    case 'payment':
    case 'payment_submission':
      return '/crm/finance/payments'
    case 'refund_request':
      return '/crm/finance/payments?tab=refunds'
    case 'customer_loan':
      return '/crm/finance/payments?tab=loans'
    case 'billing_batch':
    case 'billing_certificate':
      return '/crm/milestones?tab=billing'
    case 'cashflow_forecast':
    case 'forecast':
      return '/crm/finance/forecast'
    case 'fpna_budget':
    case 'budget':
      return `/crm/finance/fpna/budgets?plan=${s.entity_id}`
    case 'facility':
      return `/crm/finance/fpna/facilities?facility=${s.entity_id}`
    case 'bank_statement_line':
      return '/crm/finance/reconciliation'
    default:
      return null
  }
}
