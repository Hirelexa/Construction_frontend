import { describe, expect, it } from 'vitest'
import type { SessionUser } from '@shared/auth/session'
import {
  CRM_PORTAL_SECTIONS,
  crmLandingFor,
  crmPortalFor,
  restrictedCrmPortalRedirect,
} from './portalFor'

function userWith(
  roleLabel: string,
  permissions: string[] = [],
  isSystemRole = false,
): SessionUser {
  return {
    id: 'u1',
    name: 'Test User',
    email: 'test@example.com',
    roleLabel,
    isSystemRole,
    organization: 'Demo',
    projects: 'All projects',
    permissions,
  }
}

describe('CRM portalFor', () => {
  it('routes each CRM role to its portal and landing path', () => {
    expect(crmPortalFor(userWith('Administrator', [], true))).toBe('admin')
    expect(crmLandingFor(userWith('Administrator', [], true))).toBe('/crm/dashboard')

    expect(crmPortalFor(userWith('Project manager'))).toBe('pm')
    expect(crmLandingFor(userWith('Project manager'))).toBe('/crm/dashboard')

    expect(crmPortalFor(userWith('Sales executive'))).toBe('sales')
    expect(crmLandingFor(userWith('Sales executive'))).toBe('/crm/sales/opportunities')

    expect(crmPortalFor(userWith('Accounts'))).toBe('accounts')
    expect(crmLandingFor(userWith('Accounts'))).toBe('/crm/finance/invoices')

    expect(crmPortalFor(userWith('Viewer'))).toBe('viewer')
    expect(crmLandingFor(userWith('Viewer'))).toBe('/crm/dashboard')

    expect(crmPortalFor(userWith('Channel Partner'))).toBe('partner')
    expect(crmLandingFor(userWith('Channel Partner'))).toBe('/crm/partner/home')

    // An employee invited via HRMS (org role "Member", HRMS "Employee") with a CRM module role.
    const dualUser: SessionUser = {
      ...userWith('Member'),
      moduleRoles: { hrms: 'Employee', crm: 'Project manager' },
    }
    expect(crmPortalFor(dualUser)).toBe('pm')
    expect(crmLandingFor(dualUser)).toBe('/crm/dashboard')

    // A custom role without dashboard:view lands on its first permitted CRM page.
    const marketingLead = userWith('Marketing Lead', ['marketing:view', 'marketing:campaign'])
    expect(crmLandingFor(marketingLead)).toBe('/crm/marketing')
  })

  it('locks Channel Partner strictly to partner routes while allowing permission-driven CRM routes for internal roles', () => {
    const sales = userWith('Sales executive')
    expect(restrictedCrmPortalRedirect(sales, '/crm/sales/opportunities')).toBeNull()
    expect(restrictedCrmPortalRedirect(sales, '/crm/inventory')).toBeNull()

    const accounts = userWith('Accounts')
    expect(restrictedCrmPortalRedirect(accounts, '/crm/finance/invoices')).toBeNull()
    expect(restrictedCrmPortalRedirect(accounts, '/crm/bookings')).toBeNull()

    const partner = userWith('Channel Partner')
    expect(restrictedCrmPortalRedirect(partner, '/crm/partner/home')).toBeNull()
    expect(restrictedCrmPortalRedirect(partner, '/crm/dashboard')).toBe('/crm/partner/home')

    const viewer = userWith('Viewer')
    expect(restrictedCrmPortalRedirect(viewer, '/crm/dashboard')).toBeNull()
    expect(restrictedCrmPortalRedirect(viewer, '/crm/reports')).toBeNull()
    expect(restrictedCrmPortalRedirect(viewer, '/crm/marketing')).toBeNull()

    const pm = userWith('Project manager')
    expect(restrictedCrmPortalRedirect(pm, '/crm/marketing')).toBeNull()
  })

  it('uses permission-driven sidebar sections for internal CRM roles and locks Channel Partner', () => {
    expect(CRM_PORTAL_SECTIONS.sales).toBeNull()
    expect(CRM_PORTAL_SECTIONS.accounts).toBeNull()
    expect(CRM_PORTAL_SECTIONS.viewer).toBeNull()
    expect(CRM_PORTAL_SECTIONS.partner).toEqual([])
    expect(CRM_PORTAL_SECTIONS.admin).toBeNull()
  })
})

describe('CRM portalFor: the partner portal permission', () => {
  it('sends a role that only holds partners:portal to the partner portal', () => {
    expect(crmPortalFor(userWith('Our brokers', ['partners:portal']))).toBe('partner')
    // Staff who manage partners as well are not confined to it.
    expect(crmPortalFor(userWith('Partner desk', ['partners:portal', 'partners:view']))).not.toBe(
      'partner',
    )
  })
})
