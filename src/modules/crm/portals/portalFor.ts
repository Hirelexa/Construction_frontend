import { hasPermission } from '@shared/auth/useCan'
import type { SessionUser } from '@shared/auth/session'

/**
 * Which CRM portal a person belongs to, derived from their organization/module role and
 * permissions. Mirrors `src/modules/hrms/portals/portalFor.ts`.
 */
export type CrmPortal = 'admin' | 'pm' | 'sales' | 'accounts' | 'viewer' | 'partner'

export function crmPortalFor(user: SessionUser | null): CrmPortal {
  if (!user) return 'viewer'
  const role = (user.moduleRoles?.crm ?? user.roleLabel).trim().toLowerCase()
  const holds = (permission: string) => hasPermission(user, permission)

  if (user.isSystemRole || role === 'administrator') return 'admin'
  if (role === 'channel partner') return 'partner'
  if (role === 'project manager' || role === 'crm / project manager') return 'pm'
  if (role === 'accounts' || role === 'post-sales & finance' || role === 'finance') {
    return 'accounts'
  }
  if (role === 'sales executive' || role === 'sales') return 'sales'
  if (role === 'viewer') return 'viewer'

  // Fallback for custom roles based on held permissions.
  if (holds('finance:view') && !holds('sales:edit')) return 'accounts'
  if ((holds('sales:edit') || holds('sales:book')) && !holds('finance:view')) return 'sales'
  if (holds('marketing:spend') && holds('sales:book')) return 'pm'
  return 'viewer'
}

export const CRM_PORTAL_LANDING: Record<CrmPortal, string> = {
  admin: '/crm/dashboard',
  pm: '/crm/dashboard',
  sales: '/crm/sales/opportunities',
  accounts: '/crm/finance/invoices',
  viewer: '/crm/dashboard',
  partner: '/crm/partner/home',
}

export const crmLandingFor = (user: SessionUser | null): string =>
  CRM_PORTAL_LANDING[crmPortalFor(user)]

const CRM_PORTAL_PREFIXES: Partial<Record<CrmPortal, readonly string[]>> = {
  sales: ['/crm/sales', '/crm/presales', '/crm/inventory', '/crm/commhub'],
  accounts: ['/crm/finance', '/crm/bookings', '/crm/owners', '/crm/milestones'],
  partner: ['/crm/partner'],
}

export function restrictedCrmPortalRedirect(
  user: SessionUser | null,
  pathname: string,
): string | null {
  const portal = crmPortalFor(user)
  const prefixes = CRM_PORTAL_PREFIXES[portal]
  if (!prefixes) return null
  if (prefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    return null
  }
  return crmLandingFor(user)
}

/**
 * The left-sidebar sections each CRM portal shows (`railItems` ids in `navigation.ts`).
 * `null` means every section the person's permissions allow.
 */
export const CRM_PORTAL_SECTIONS: Record<CrmPortal, readonly string[] | null> = {
  admin: null,
  pm: null,
  sales: ['presales', 'sales', 'inventory', 'commhub'],
  accounts: ['finance', 'postsales', 'milestones'],
  viewer: null,
  partner: [],
}
