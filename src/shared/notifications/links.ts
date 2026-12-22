/**
 * The server writes some notification links as module paths (`/finance/payments`). The app serves
 * them under /crm and with a tab, so each known one is mapped to where the screen really is. A link
 * the app does not know is returned unchanged.
 */
const MAP: Record<string, string> = {
  '/finance/payments': '/crm/finance/payments',
  '/finance/refunds': '/crm/finance/payments?tab=refunds',
  '/finance/collections': '/crm/finance/payments?tab=followups',
  '/milestones/billing': '/crm/milestones?tab=billing',
  '/planning/actions': '/crm/action-center',
}

export function resolveNotificationLink(link: string): string {
  const [path] = link.split('?')
  return MAP[path] ?? link
}

/** Planning action kinds and where each is worked (the server's own link text is ignored). */
export const ACTION_KINDS: Record<string, { label: string; to: string; needs: readonly string[] }> =
  {
    sales_plan_review: {
      label: 'Sales plan approval',
      to: '/crm/sales/planning',
      needs: ['sales_planning:view'],
    },
    marketing_plan_review: {
      label: 'Marketing budget review',
      to: '/crm/marketing/projections',
      needs: ['marketing_planning:view'],
    },
    marketing_budget_review: {
      label: 'Marketing budget review',
      to: '/crm/marketing/projections',
      needs: ['marketing_planning:view'],
    },
    payment_verification: {
      label: 'Payment verification',
      to: '/crm/finance/payments',
      needs: ['payment_evidence:view'],
    },
    certificate_review: {
      label: 'Milestone certification',
      to: '/crm/milestones?tab=billing',
      needs: ['milestones:view'],
    },
    collection_overdue: {
      label: 'Collection follow-up',
      to: '/crm/finance/payments?tab=followups',
      needs: ['collections:view'],
    },
    refund_approval: {
      label: 'Refund approval',
      to: '/crm/finance/payments?tab=refunds',
      needs: ['refunds:view'],
    },
    action_escalated: { label: 'Overdue action', to: '/crm/action-center', needs: [] },
  }
