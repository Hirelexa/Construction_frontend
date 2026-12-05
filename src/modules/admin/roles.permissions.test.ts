import { describe, expect, it } from 'vitest'
import { ALL_KEYS } from './config'

describe('the permissions a role can be given', () => {
  it('include the sales and inventory ones the backend checks', () => {
    for (const key of [
      'sales.view_all',
      'sales.assign',
      'sales.import',
      'sales.export',
      'sales.sources',
      'sales.manage_bookings',
      'inventory.manage',
      'hrms.view',
      'hrms.manage',
      'hrms.recruit',
      'hrms.attendance',
      'hrms.biometrics',
      'hrms.labour',
      'hrms.safety',
      'hrms.shifts',
      'hrms.leave',
      'hrms.payroll',
    ]) {
      expect(ALL_KEYS).toContain(key)
    }
  })

  it('lists each permission once', () => {
    expect(new Set(ALL_KEYS).size).toBe(ALL_KEYS.length)
  })
})
