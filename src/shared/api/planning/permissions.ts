/**
 * The registered permission each planning decision needs. The server's `allowed_actions` already
 * reflects the caller; these keys let the screen also hide a decision the role does not hold, and
 * keep the maker (submit, issue, verify) apart from the checker (approve, confirm).
 */
type Area = 'sales_plan' | 'marketing_plan' | 'billing' | 'submission'

export function actionPermission(area: Area, action: string): string {
  switch (area) {
    case 'sales_plan':
      if (action === 'submit') return 'sales_planning:submit'
      if (['approve', 'reject', 'return'].includes(action)) return 'sales_planning:approve'
      if (action === 'activate') return 'sales_planning:activate'
      return 'sales_planning:action'
    case 'marketing_plan':
      if (action === 'submit') return 'marketing_planning:submit'
      if (['approve', 'reject', 'return'].includes(action)) return 'marketing_planning:approve'
      return 'marketing_planning:action'
    case 'billing':
      if (action === 'submit') return 'billing:submit'
      if (['approve', 'reject', 'return'].includes(action)) return 'billing:approve'
      if (action === 'issue') return 'billing:issue'
      return 'billing:action'
    case 'submission':
      if (action === 'verify') return 'payment_evidence:verify'
      if (action === 'confirm_clearance') return 'payment_evidence:confirm'
      return 'payment_evidence:action'
  }
}
