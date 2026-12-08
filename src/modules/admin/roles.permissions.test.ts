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
      'hrms.worker_initiate',
      'hrms.worker_submit',
      'hrms.worker_verify',
      'hrms.allocation_manage',
      'hrms.attendance_record',
      'hrms.attendance_bulk',
      'hrms.attendance_audit',
      'hrms.attendance_view_own',
      'hrms.overtime_approve',
      'hrms.overtime_verify',
      'hrms.correction_initiate',
      'hrms.correction_dispute',
      'hrms.correction_approve',
      'hrms.muster_generate',
      'hrms.muster_view',
      'hrms.muster_verify',
      'hrms.muster_lock',
      'hrms.wage_view',
      'hrms.wage_rate_view',
      'hrms.wage_manage',
      'hrms.invoice_submit',
      'hrms.invoice_verify_manpower',
      'hrms.invoice_verify_records',
      'hrms.payment_track',
      'hrms.payment_coordinate',
      'hrms.sensitive_view',
      'hrms.sensitive_reveal',
    ]) {
      expect(ALL_KEYS).toContain(key)
    }
  })

  it('include the contract labour, attendance and billing verbs the backend checks', () => {
    for (const id of [
      'worker_initiate',
      'worker_submit',
      'worker_verify',
      'allocation_manage',
      'attendance_record',
      'attendance_bulk',
      'attendance_audit',
      'attendance_view_own',
      'overtime_approve',
      'overtime_verify',
      'correction_initiate',
      'correction_dispute',
      'correction_approve',
      'muster_generate',
      'muster_view',
      'muster_verify',
      'muster_lock',
      'wage_view',
      'wage_rate_view',
      'wage_manage',
      'invoice_submit',
      'invoice_verify_manpower',
      'invoice_verify_records',
      'payment_track',
      'payment_coordinate',
      'sensitive_view',
      'sensitive_reveal',
    ]) {
      expect(ALL_KEYS).toContain(`hrms.${id}`)
    }
  })

  it('lists each permission once', () => {
    expect(new Set(ALL_KEYS).size).toBe(ALL_KEYS.length)
  })
})
