import { describe, expect, it } from 'vitest'
import { submissionStage } from './submissionState'

const base = {
  verification: 'verified',
  settlement: 'cleared',
  allocated: '10.00',
  unallocated: '0.00',
  reconciliation: 'unmatched',
  payment_status: 'recorded',
} as const
describe('submission stage', () => {
  it('never reads clearance from a match suggestion', () => {
    expect(
      submissionStage({ ...base, settlement: 'pending', reconciliation: 'match_suggested' }).label,
    ).toBe('Verified, awaiting clearance')
  })
  it('walks the chain', () => {
    expect(
      submissionStage({ ...base, verification: 'submitted', settlement: 'pending' }).label,
    ).toBe('Awaiting verification')
    expect(submissionStage({ ...base, unallocated: '5.00' }).label).toMatch(/unallocated/)
    expect(submissionStage(base).label).toMatch(/awaiting bank match/)
    expect(submissionStage({ ...base, reconciliation: 'reconciled' }).tone).toBe('success')
  })
  it('shows a bounce as a failure even if verified', () => {
    expect(
      submissionStage({ ...base, payment_status: 'bounced', settlement: 'bounced' }).tone,
    ).toBe('danger')
  })
})
