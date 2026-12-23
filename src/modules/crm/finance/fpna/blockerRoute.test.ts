import { describe, expect, it } from 'vitest'
import { blockerRoute } from './blockerRoute'

describe('close blockers', () => {
  it('routes each blocker to the screen that fixes it', () => {
    expect(blockerRoute('Bank row 3 is unmatched')).toContain('/matching')
    expect(blockerRoute('The forecast is stale')).toContain('/forecast')
    expect(blockerRoute('Loan repayment not verified')).toContain('/facilities')
    expect(blockerRoute('Something else')).toContain('/reconciliation')
  })
})
