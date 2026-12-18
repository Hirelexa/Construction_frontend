import { hasPermission } from '@shared/auth/useCan'
import type { SessionUser } from '@shared/auth/session'

/**
 * Which HRMS portal a person belongs to (docs/HRMS_PORTAL_STORIES.md section 3.1). The first rule
 * that matches decides, so a person holding HR permissions is never taken for a contractor.
 */
export type Portal = 'admin' | 'hr' | 'payroll' | 'contractor' | 'staff' | 'site' | 'employee'

const HR_PERMISSIONS = ['hrms:manage', 'hrms:worker_verify', 'hrms:muster_verify'] as const
const PAYROLL_PERMISSIONS = ['hrms:payroll', 'hrms:wage_manage'] as const
const CONTRACTOR_PERMISSIONS = ['hrms:invoice_submit', 'hrms:worker_submit'] as const

export function portalFor(user: SessionUser | null): Portal {
  if (!user) return 'employee'
  const holds = (permission: string) => hasPermission(user, permission)
  if (user.isSystemRole || user.roleLabel.toLowerCase() === 'administrator') return 'admin'
  if (HR_PERMISSIONS.some(holds)) return 'hr'
  if (PAYROLL_PERMISSIONS.some(holds)) return 'payroll'
  if (CONTRACTOR_PERMISSIONS.some(holds)) return 'contractor'
  // Anyone else who can view HRMS (a custom role, say) gets every section their permissions allow.
  if (holds('hrms:view')) return 'staff'
  if (holds('hrms:attendance_record')) return 'site'
  return 'employee'
}

/**
 * Where each portal opens inside HRMS. Contractor, Site Manager and Employee point at the pages
 * that exist today; change an entry here when that portal's own home page is built (for example
 * `/hrms/contractor/home`), and nothing else needs to move.
 */
export const PORTAL_LANDING: Record<Portal, string> = {
  admin: '/hrms/dashboard',
  hr: '/hrms/dashboard',
  payroll: '/hrms/payroll',
  staff: '/hrms/dashboard',
  contractor: '/hrms/contractor/home',
  site: '/hrms/site/home',
  employee: '/hrms/me/home',
}

export const hrmsLandingFor = (user: SessionUser | null): string => PORTAL_LANDING[portalFor(user)]

const PORTAL_ROOTS: Partial<Record<Portal, string>> = {
  contractor: '/hrms/contractor',
  site: '/hrms/site',
  employee: '/hrms/me',
}

export function restrictedPortalRedirect(
  user: SessionUser | null,
  pathname: string,
): string | null {
  const root = PORTAL_ROOTS[portalFor(user)]
  if (!root || pathname === '/hrms/scan' || pathname.startsWith('/hrms/scan/')) return null
  // A worker's gate pass QR opens its check page for whoever scans it at the gate.
  if (pathname.startsWith('/hrms/gate-pass/')) return null
  if (pathname === root || pathname.startsWith(`${root}/`)) return null
  return hrmsLandingFor(user)
}

/**
 * The top-bar sections each portal shows, by the id each section has in `hrmsItems`. A role sees
 * only what its job needs, even where a broad permission such as "View HRMS" would open more.
 * `null` means every section the person's permissions allow (the Administrator and HR).
 */
export const PORTAL_SECTIONS: Record<Portal, readonly string[] | null> = {
  admin: null,
  hr: null,
  payroll: ['employees', 'workforce', 'contractor-billing', 'payroll'],
  staff: null,
  contractor: ['contractor-portal'],
  site: ['site-portal'],
  employee: ['employee-portal'],
}

/** Sections that belong to one portal alone: HR and the Administrator never see them in the bar. */
export const PORTAL_ONLY: Record<string, Portal> = {
  'contractor-portal': 'contractor',
  'site-portal': 'site',
  'employee-portal': 'employee',
}
