/**
 * Where a forecast entry's source lives. Only sources with a screen are linked; the rest are named
 * without a link so nothing points to a page that does not exist.
 */
export type SourceLink = { label: string; to: string | null; needs: readonly string[] }

export function sourceLink(sourceType: string, sourceId: string): SourceLink {
  switch (sourceType) {
    case 'sales_plan':
      return {
        label: 'Sales plan',
        to: `/crm/sales/planning/${sourceId}`,
        needs: ['sales_planning:view'],
      }
    case 'invoice':
      return { label: 'Invoice', to: '/crm/finance/invoices', needs: ['finance:view'] }
    case 'booking_milestone':
      return { label: 'Billing milestone', to: '/crm/milestones', needs: ['milestones:view'] }
    case 'payment':
      return { label: 'Payment', to: '/crm/finance/payments', needs: ['payment_evidence:view'] }
    case 'customer_loan':
      return {
        label: 'Customer loan',
        to: '/crm/finance/payments?tab=loans',
        needs: ['loans:view'],
      }
    case 'refund_request':
      return { label: 'Refund', to: '/crm/finance/payments?tab=refunds', needs: ['refunds:view'] }
    case 'marketing_spend':
      return { label: 'Marketing spend', to: '/crm/marketing', needs: ['marketing:view'] }
    case 'expense':
    case 'investment':
      return {
        label: sourceType === 'expense' ? 'Expense' : 'Investment',
        to: '/crm/finance/cash-flow',
        needs: ['finance:view'],
      }
    case 'forecast_scenario':
    case 'scenario':
      return { label: 'Scenario', to: '/crm/finance/scenarios', needs: ['forecast:view'] }
    default:
      return { label: sourceType.replaceAll('_', ' '), to: null, needs: [] }
  }
}
