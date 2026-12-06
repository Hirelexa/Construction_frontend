import { describe, expect, it } from 'vitest'
import { permissionLabel } from './config'

describe('permission labels for the role summaries', () => {
  it('names the permissions the app knows', () => {
    expect(permissionLabel('sales:view')).toBe('Sales: View leads and bookings')
    expect(permissionLabel('hrms:payroll')).toBe('HRMS: Manage payroll & performance')
  })

  it('shows an unknown key as it is', () => {
    expect(permissionLabel('reports:export')).toBe('reports:export')
  })
})
