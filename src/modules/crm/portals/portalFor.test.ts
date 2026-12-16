import { describe, expect, it } from 'vitest'
import type { SessionUser } from '@shared/auth/session'
import {
  CRM_PORTAL_SECTIONS,
  crmLandingFor,
  crmPortalFor,
  restrictedCrmPortalRedirect,
} from './portalFor'

function userWith(roleLabel: string, permissions: string[] = [], isSystemRole = false): SessionUser {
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
  })

  it('restricts scoped portals to their own CRM routes', () => {
    const sales = userWith('Sales executive')
    expect(restrictedCrmPortalRedirect(sales, '/crm/sales/opportunities')).toBeNull()
    expect(restrictedCrmPortalRedirect(sales, '/crm/inventory')).toBeNull()
    expect(restrictedCrmPortalRedirect(sales, '/crm/finance/invoices')).toBe(
      '/crm/sales/opportunities',
    )

    const accounts = userWith('Accounts')
    expect(restrictedCrmPortalRedirect(accounts, '/crm/finance/invoices')).toBeNull()
    expect(restrictedCrmPortalRedirect(accounts, '/crm/bookings')).toBeNull()
    expect(restrictedCrmPortalRedirect(accounts, '/crm/marketing')).toBe('/crm/finance/invoices')

    const partner = userWith('Channel Partner')
    expect(restrictedCrmPortalRedirect(partner, '/crm/partner/home')).toBeNull()
    expect(restrictedCrmPortalRedirect(partner, '/crm/dashboard')).toBe('/crm/partner/home')

    const pm = userWith('Project manager')
    expect(restrictedCrmPortalRedirect(pm, '/crm/marketing')).toBeNull()
  })

  it('defines focused sidebar sections for Sales and Accounts', () => {
    expect(CRM_PORTAL_SECTIONS.sales).toEqual(['presales', 'sales', 'inventory', 'commhub'])
    expect(CRM_PORTAL_SECTIONS.accounts).toEqual(['finance', 'postsales', 'milestones'])
    expect(CRM_PORTAL_SECTIONS.partner).toEqual([])
    expect(CRM_PORTAL_SECTIONS.admin).toBeNull()
  })
})
