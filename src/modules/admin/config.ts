import { authedFetch } from '@shared/auth/authedFetch'
import { createStore } from '@shared/data/createStore'
import { toApiKey, toUiKey, type ApiRole } from './api'

export type Permission = { id: string; label: string; hint: string }
export type ModuleGroup = 'crm' | 'hrms' | 'platform'
export type ModuleDef = {
  id: string
  label: string
  summary: string
  group: ModuleGroup
  permissions: Permission[]
}

export const MODULE_GROUPS: readonly { id: 'all' | ModuleGroup; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'crm', label: 'CRM' },
  { id: 'hrms', label: 'HRMS' },
  { id: 'platform', label: 'Platform' },
]

/**
 * What can be switched on or off. Add a module or permission here and the UI picks it up. Keep it in
 * step with the backend's list (`ALL_PERMISSIONS` in app/modules/auth/permissions.py, also served by
 * GET /admin/permissions): a permission missing here can never be given to a custom role.
 */
export const MODULES: ModuleDef[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    summary: 'Project overview and KPIs',
    group: 'crm',
    permissions: [{ id: 'view', label: 'View dashboard', hint: 'Sales, collections and funnel' }],
  },
  {
    id: 'marketing',
    label: 'Marketing',
    summary: 'Channels, lead sources and spend',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View marketing', hint: 'Channels, cost per lead, value map' },
      { id: 'spend', label: 'Record spend', hint: 'Add channel spend entries' },
      { id: 'campaign', label: 'Send campaigns', hint: 'Bulk messages to leads' },
      { id: 'connect', label: 'Connect channels', hint: 'Link social and ad accounts' },
    ],
  },
  {
    id: 'sales',
    label: 'Sales',
    summary: 'Leads, opportunities and bookings',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View leads and bookings', hint: 'Read-only access' },
      { id: 'edit', label: 'Create and edit leads', hint: 'Add leads, log calls and notes' },
      { id: 'convert', label: 'Convert to opportunity', hint: 'Move a lead into the pipeline' },
      { id: 'book', label: 'Create bookings', hint: 'Book a unit for a customer' },
      { id: 'delete', label: 'Delete records', hint: 'Remove leads and opportunities' },
      {
        id: 'view_all',
        label: "See everyone's leads",
        hint: 'Without it, only the leads and opportunities they own or created',
      },
      { id: 'assign', label: 'Assign owners', hint: 'Change who owns a lead' },
      { id: 'import', label: 'Import leads', hint: 'Upload a file of leads' },
      { id: 'export', label: 'Export leads', hint: 'Download leads as a file' },
      { id: 'sources', label: 'Manage lead sources', hint: 'Source rules and intake keys' },
      {
        id: 'manage_bookings',
        label: 'Manage bookings',
        hint: 'Reopen bookings and change their status',
      },
    ],
  },
  {
    id: 'inventory',
    label: 'Inventory',
    summary: 'Flats and parking',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View units', hint: 'Elevation, list and parking' },
      { id: 'open', label: 'Open for booking', hint: 'Release units for sale' },
      { id: 'hold', label: 'Hold and release units', hint: '48 hour holds' },
      { id: 'book', label: 'Book a flat', hint: 'Convert a hold into a booking' },
      {
        id: 'manage',
        label: 'Manage inventory',
        hint: 'Edit unit data, towers and parking, and extend holds',
      },
    ],
  },
  {
    id: 'finance',
    label: 'Finance',
    summary: 'Invoices, payments and reconciliation',
    group: 'crm',
    permissions: [
      {
        id: 'view',
        label: 'View finance',
        hint: 'Invoices, payments, cash flow and P&L',
      },
      { id: 'invoice', label: 'Raise invoices', hint: 'Raise, void and send reminders' },
      {
        id: 'payments',
        label: 'Record payments',
        hint: 'Mark money received, allocate, bounce or void',
      },
      {
        id: 'expenses',
        label: 'Record expenses and investments',
        hint: 'Money paid out or put in',
      },
      {
        id: 'manage',
        label: 'Manage finance setup',
        hint: 'Payment plans, milestones, bank accounts, settlements',
      },
      {
        id: 'reconcile',
        label: 'Reconcile bank statements',
        hint: 'Upload statements, match and resolve lines',
      },
      {
        id: 'close_period',
        label: 'Close and reopen months',
        hint: 'Lock a reconciled month',
      },
    ],
  },
  {
    id: 'owners',
    label: 'Owners',
    summary: 'Bookings, owner directory, KYC and contracts',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View bookings and owners', hint: 'Base columns, documents, contracts' },
      {
        id: 'view_extended',
        label: 'See extended booking fields',
        hint: 'Agreement, registration, loan and possession details',
      },
      {
        id: 'edit',
        label: 'Edit owners and bookings',
        hint: 'Add owners, buyers, documents; submit KYC',
      },
      { id: 'verify_kyc', label: 'Verify KYC', hint: 'Approve or reject submitted KYC' },
      { id: 'reveal_pan', label: 'Reveal full PAN', hint: 'Rate limited and audited' },
      { id: 'contracts', label: 'Generate contracts', hint: 'Printable copies and signed scan' },
      {
        id: 'manage_templates',
        label: 'Manage contract templates',
        hint: 'Also: regenerate signed contracts, erase personal data',
      },
      { id: 'notify', label: 'Send updates to owners', hint: 'Progress notices' },
    ],
  },
  {
    id: 'partners',
    label: 'Partners',
    summary: 'Channel partners, empanelment and commission rules',
    group: 'crm',
    permissions: [
      { id: 'view', label: 'View partners', hint: 'Partner list, profiles and rules' },
      { id: 'manage', label: 'Manage partners', hint: 'Add, edit, empanel, commission rules' },
      { id: 'approve', label: 'Approve partners', hint: 'Approve, suspend and terminate' },
      {
        id: 'commission_approve',
        label: 'Approve commissions',
        hint: 'Approve eligible installments',
      },
      { id: 'commission_pay', label: 'Pay commissions', hint: 'Record commission payouts' },
      { id: 'reveal_bank', label: 'Reveal PAN and bank', hint: 'Full values, audited each time' },
    ],
  },
  {
    id: 'hrms',
    label: 'HRMS',
    summary: 'Employees, attendance, biometrics, contract labour, safety, shifts, leave & payroll',
    group: 'hrms',
    permissions: [
      {
        id: 'view',
        label: 'View HRMS',
        hint: 'Directory, departments, attendance, workforce ops and the dashboard',
      },
      {
        id: 'manage',
        label: 'Manage people',
        hint: 'Add and edit employees and departments, set up sites and QR codes',
      },
      { id: 'recruit', label: 'Run recruitment', hint: 'Positions, candidates and hiring' },
      {
        id: 'attendance',
        label: 'Correct attendance',
        hint: 'Add entries and fix check-in and check-out times',
      },
      {
        id: 'biometrics',
        label: 'Manage biometric devices',
        hint: 'Register devices, replace keys, enrol people',
      },
      {
        id: 'labour',
        label: 'Manage contract labour',
        hint: 'Add contractors, site deployments and daily muster rolls',
      },
      {
        id: 'safety',
        label: 'Manage safety & compliance',
        hint: 'Issue work permits, toolbox talks and resolve safety incidents',
      },
      {
        id: 'shifts',
        label: 'Manage shifts, rosters & timesheets',
        hint: 'Define shifts, assign site rosters and approve timesheets',
      },
      {
        id: 'leave',
        label: 'Manage leave',
        hint: 'Configure leave policies and approve or reject leave requests',
      },
      {
        id: 'payroll',
        label: 'Manage payroll & performance',
        hint: 'Set salary structures, run monthly payroll and complete appraisals',
      },
    ],
  },
  {
    id: 'users',
    label: 'Users',
    summary: 'People and invitations',
    group: 'platform',
    permissions: [
      { id: 'invite', label: 'Invite users', hint: 'Send, resend and revoke invitations' },
      { id: 'manage', label: 'Manage users', hint: 'Change roles, suspend and remove people' },
    ],
  },
  {
    id: 'roles',
    label: 'Roles',
    summary: 'Roles and permissions',
    group: 'platform',
    permissions: [{ id: 'manage', label: 'Manage roles', hint: 'Create and edit roles' }],
  },
  {
    id: 'audit',
    label: 'Audit log',
    summary: 'Who changed what',
    group: 'platform',
    permissions: [{ id: 'view', label: 'View audit log', hint: 'Read and export the log' }],
  },
]

export const permissionKey = (moduleId: string, permissionId: string) =>
  `${moduleId}.${permissionId}`

export const ALL_KEYS = MODULES.flatMap((m) => m.permissions.map((p) => permissionKey(m.id, p.id)))

export type Role = {
  id: string
  name: string
  description: string
  /** System roles are locked: they always have every permission. */
  system?: boolean
  grants: Record<string, boolean>
}

export type SiteConfig = { roles: Role[] }

export const grantsFrom = (on: (key: string) => boolean): Record<string, boolean> =>
  Object.fromEntries(ALL_KEYS.map((k) => [k, on(k)]))

const fromApiRole = (r: ApiRole): Role => {
  const held = new Set(r.permissions.map(toUiKey))
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    system: r.is_system,
    grants: grantsFrom((k) => held.has(k)),
  }
}

const keysOf = (role: Role): string[] => ALL_KEYS.filter((k) => role.grants[k]).map(toApiKey)

/** The organization's roles, as the server has them. Edit a draft, then `saveSiteConfig`. */
export const siteConfig = createStore<SiteConfig>({ roles: [] })

export async function loadSiteConfig(): Promise<void> {
  const roles = await authedFetch<ApiRole[]>('/admin/roles')
  siteConfig.set({ roles: roles.map(fromApiRole) })
}

/**
 * Save a draft by sending only what changed: new roles are created, changed ones updated, removed
 * ones deleted. The server enforces every rule and writes the audit log. Throws the first error,
 * after reloading what the server actually holds.
 */
export async function saveSiteConfig(next: SiteConfig): Promise<void> {
  const saved = siteConfig.get().roles
  let failure: unknown
  const attempt = async (call: () => Promise<unknown>) => {
    try {
      await call()
    } catch (error) {
      failure ??= error
    }
  }
  for (const role of next.roles) {
    const old = saved.find((r) => r.id === role.id)
    if (!old) {
      await attempt(() =>
        authedFetch('/admin/roles', {
          method: 'POST',
          body: { name: role.name, description: role.description, permissions: keysOf(role) },
        }),
      )
    } else if (
      !old.system &&
      (old.name !== role.name ||
        old.description !== role.description ||
        keysOf(old).join() !== keysOf(role).join())
    ) {
      await attempt(() =>
        authedFetch(`/admin/roles/${role.id}`, {
          method: 'PATCH',
          body: { name: role.name, description: role.description, permissions: keysOf(role) },
        }),
      )
    }
  }
  for (const old of saved) {
    if (!next.roles.some((r) => r.id === old.id)) {
      await attempt(() => authedFetch(`/admin/roles/${old.id}`, { method: 'DELETE' }))
    }
  }
  await loadSiteConfig()
  if (failure) throw failure
}

export const countGranted = (role: Role) => ALL_KEYS.filter((k) => role.grants[k]).length
