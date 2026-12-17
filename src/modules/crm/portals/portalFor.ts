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
  // The role's name, or a role whose only CRM power is the partner's own portal.
  if (role === 'channel partner' || (holds('partners:portal') && !holds('partners:view'))) {
    return 'partner'
  }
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

const CRM_LANDING_FALLBACKS: readonly (readonly [string, string])[] = [
  ['dashboard:view', '/crm/dashboard'],
  ['marketing:view', '/crm/marketing'],
  ['marketing:campaign', '/crm/campaign'],
  ['presales:view', '/crm/presales'],
  ['sales:view', '/crm/sales/opportunities'],
  ['partners:view', '/crm/partners'],
  ['inventory:view', '/crm/inventory'],
  ['postsales:view', '/crm/bookings'],
  ['milestones:view', '/crm/milestones'],
  ['finance:view', '/crm/finance/invoices'],
  ['commhub:view', '/crm/commhub'],
  ['reports:view', '/crm/reports'],
]

export function crmLandingFor(user: SessionUser | null): string {
  const portal = crmPortalFor(user)
  if (portal !== 'viewer') return CRM_PORTAL_LANDING[portal]
  if (!user) return '/crm/dashboard'
  const match = CRM_LANDING_FALLBACKS.find(([permission]) => hasPermission(user, permission))
  return match?.[1] ?? '/crm/dashboard'
}

const CRM_PORTAL_PREFIXES: Partial<Record<CrmPortal, readonly string[]>> = {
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
 * `null` means every section the person's permissions allow (controlled from Site configuration).
 */
export const CRM_PORTAL_SECTIONS: Record<CrmPortal, readonly string[] | null> = {
  admin: null,
  pm: null,
  sales: null,
  accounts: null,
  viewer: null,
  partner: [],
}
