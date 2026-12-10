import { describe, expect, it } from 'vitest'
import type { SessionUser } from '@shared/auth/session'
import { hrmsItems } from '@shared/layout/navigation'
import { hasPermission } from '@shared/auth/useCan'
import {
  PORTAL_LANDING,
  PORTAL_ONLY,
  PORTAL_SECTIONS,
  portalFor,
  restrictedPortalRedirect,
  type Portal,
} from './portalFor'

const p = (...actions: string[]) => actions.map((a) => `hrms:${a}`)

/**
 * The built-in HRMS roles, as the backend seeds them (app/modules/auth/hrms_roles.py), plus two
 * custom roles an HR Manager might make. HR Manager is the one who handles payroll.
 */
const ROLES: Record<string, { permissions: string[]; portal: Portal; sections: string[] }> = {
  hr: {
    permissions: p('view', 'manage', 'worker_verify', 'muster_verify', 'wage_manage', 'payroll'),
    portal: 'hr',
    sections: [],
  },
  // A custom "payroll clerk" role: payroll permissions without the people-management ones.
  payrollClerk: {
    permissions: p('view', 'payroll', 'labour', 'wage_view', 'wage_manage', 'muster_view'),
    portal: 'payroll',
    sections: ['Employees', 'Contract labour', 'Contractor billing', 'Payroll & performance'],
  },
  siteManager: {
    permissions: p(
      'attendance_record',
      'worker_initiate',
      'muster_generate',
      'muster_view',
      'leave_own',
    ),
    portal: 'site',
    sections: ['Site portal'],
  },
  contractor: {
    permissions: p('worker_submit', 'invoice_submit', 'payment_track', 'wage_view', 'muster_view'),
    portal: 'contractor',
    sections: ['Contractor portal'],
  },
  employee: {
    permissions: p('attendance_view_own'),
    portal: 'employee',
    sections: ['Employee portal'],
  },
  // A custom role: anything that can view HRMS keeps every section its permissions allow.
  recruiter: {
    permissions: p('view', 'recruit'),
    portal: 'staff',
    sections: [],
  },
}

const person = (permissions: string[]): SessionUser => ({
  id: 'u1',
  name: 'Test',
  email: 't@acme.test',
  organization: 'Acme',
  roleLabel: 'Member',
  projects: 'All projects',
  permissions: [],
  modules: ['hrms'],
  modulePermissions: { crm: [], hrms: permissions },
})

/** The top-bar sections this person would see (the same two filters the shell applies). */
function sectionsOf(user: SessionUser): string[] {
  const portalSections = PORTAL_SECTIONS[portalFor(user)]
  return hrmsItems
    .filter(
      (i) =>
        (!i.permission || hasPermission(user, i.permission)) &&
        (!i.anyPermission || i.anyPermission.some((perm) => hasPermission(user, perm))),
    )
    .filter((i) => !portalSections || portalSections.includes(i.id))
    .filter((i) => PORTAL_ONLY[i.id] === undefined || PORTAL_ONLY[i.id] === portalFor(user))
    .map((i) => i.label)
}

describe('HRMS portals', () => {
  for (const [name, role] of Object.entries(ROLES)) {
    it(`${name} opens the ${role.portal} portal`, () => {
      expect(portalFor(person(role.permissions))).toBe(role.portal)
    })
  }

  it('shows each built-in role only the sections its job needs', () => {
    for (const [name, role] of Object.entries(ROLES)) {
      if (role.sections.length === 0) continue
      expect(sectionsOf(person(role.permissions)), name).toEqual(role.sections)
    }
  })

  it('opens a payroll-only custom role on payroll, not the dashboard', () => {
    expect(PORTAL_LANDING[portalFor(person(ROLES.payrollClerk.permissions))]).toBe('/hrms/payroll')
  })

  it('redirects restricted portals away from HR pages but preserves their own and QR routes', () => {
    for (const role of ['employee', 'siteManager', 'contractor'] as const) {
      expect(restrictedPortalRedirect(person(ROLES[role].permissions), '/hrms/employees')).toBe(
        PORTAL_LANDING[ROLES[role].portal],
      )
    }
    expect(
      restrictedPortalRedirect(person(ROLES.employee.permissions), '/hrms/me/leave'),
    ).toBeNull()
    expect(
      restrictedPortalRedirect(person(ROLES.employee.permissions), '/hrms/scan/site-token'),
    ).toBeNull()
    expect(restrictedPortalRedirect(person(ROLES.hr.permissions), '/hrms/employees')).toBeNull()
  })

  it('gives HR, and a custom role that can view HRMS, every section its permissions allow', () => {
    expect(sectionsOf(person(ROLES.hr.permissions))).toContain('Dashboard')
    expect(sectionsOf(person(ROLES.hr.permissions))).toContain('Payroll & performance')
    const custom = sectionsOf(person(ROLES.recruiter.permissions))
    expect(custom).toContain('Recruitment')
    expect(custom).not.toContain('Payroll & performance')
  })

  it('keeps Team access out of the HRMS navigation even for the module head', () => {
    expect(sectionsOf(person([...ROLES.hr.permissions, 'hrms:access_manage']))).not.toContain(
      'Team access',
    )
  })
})
