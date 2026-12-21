import { describe, expect, it } from 'vitest'
import { ACTION_KINDS, resolveNotificationLink } from './links'

describe('notification links', () => {
  it('maps the server module paths to the screens that exist', () => {
    expect(resolveNotificationLink('/finance/refunds')).toBe('/crm/finance/payments?tab=refunds')
    expect(resolveNotificationLink('/milestones/billing')).toBe('/crm/milestones?tab=billing')
    expect(resolveNotificationLink('/planning/actions')).toBe('/crm/action-center')
  })
  it('leaves app paths and unknown paths alone', () => {
    expect(resolveNotificationLink('/crm/marketing/projections')).toBe('/crm/marketing/projections')
    expect(resolveNotificationLink('/somewhere/else')).toBe('/somewhere/else')
  })
  it('knows every action kind the server raises', () => {
    for (const k of [
      'sales_plan_review',
      'marketing_plan_review',
      'payment_verification',
      'refund_approval',
      'certificate_review',
      'collection_overdue',
    ])
      expect(ACTION_KINDS[k]).toBeDefined()
  })
})
