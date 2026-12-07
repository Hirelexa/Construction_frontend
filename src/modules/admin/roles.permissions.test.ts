import { describe, expect, it } from 'vitest'
import { permissionLabel } from './config'

describe('permission labels for the role summaries', () => {
  it('names the permissions the app knows', () => {
    expect(permissionLabel('sales:view')).toBe('Sales: View leads and bookings')
    expect(permissionLabel('hrms:payroll')).toBe('HRMS: Prepare payroll')
  })

  it('names the HRMS approval, appraisal and team keys', () => {
    expect(permissionLabel('hrms:payroll_approve')).toBe('HRMS: Approve and release pay runs')
    expect(permissionLabel('hrms:performance')).toBe('HRMS: Write appraisals')
    expect(permissionLabel('hrms:team')).toBe('HRMS: Own team only')
  })

  it('shows an unknown key as it is', () => {
    expect(permissionLabel('reports:export')).toBe('reports:export')
  })
})
