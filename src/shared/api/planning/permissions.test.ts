import { describe, expect, it } from 'vitest'
import { actionPermission } from './permissions'

describe('action permissions', () => {
  it('keeps maker and checker apart', () => {
    expect(actionPermission('sales_plan', 'submit')).toBe('sales_planning:submit')
    expect(actionPermission('sales_plan', 'approve')).toBe('sales_planning:approve')
    expect(actionPermission('billing', 'issue')).toBe('billing:issue')
    expect(actionPermission('billing', 'approve')).toBe('billing:approve')
    expect(actionPermission('submission', 'verify')).toBe('payment_evidence:verify')
    expect(actionPermission('submission', 'confirm_clearance')).toBe('payment_evidence:confirm')
    expect(actionPermission('submission', 'return')).toBe('payment_evidence:action')
  })
})
