import { authedFetch } from '@shared/auth/authedFetch'
import { createStore } from '@shared/data/createStore'
import { toApiKey, toUiKey, type ApiRole } from './api'

export type Permission = { id: string; label: string; hint: string }
export type ModuleDef = { id: string; label: string; summary: string; permissions: Permission[] }

/** What can be switched on or off. Add a module or permission here and the UI picks it up. */
export const MODULES: ModuleDef[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    summary: 'Project overview and KPIs',
    permissions: [{ id: 'view', label: 'View dashboard', hint: 'Sales, collections and funnel' }],
  },
  {
    id: 'marketing',
    label: 'Marketing',
    summary: 'Channels, lead sources and spend',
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
    permissions: [
      { id: 'view', label: 'View leads and bookings', hint: 'Read-only access' },
      { id: 'edit', label: 'Create and edit leads', hint: 'Add leads, log calls and notes' },
      { id: 'convert', label: 'Convert to opportunity', hint: 'Move a lead into the pipeline' },
      { id: 'book', label: 'Create bookings', hint: 'Book a unit for a customer' },
      { id: 'delete', label: 'Delete records', hint: 'Remove leads and opportunities' },
    ],
  },
  {
    id: 'inventory',
    label: 'Inventory',
    summary: 'Flats and parking',
    permissions: [
      { id: 'view', label: 'View units', hint: 'Elevation, list and parking' },
      { id: 'open', label: 'Open for booking', hint: 'Release units for sale' },
      { id: 'hold', label: 'Hold and release units', hint: '48 hour holds' },
      { id: 'book', label: 'Book a flat', hint: 'Convert a hold into a booking' },
    ],
  },
  {
    id: 'finance',
    label: 'Finance',
    summary: 'Invoices, payments and reconciliation',
    permissions: [
      { id: 'view', label: 'View invoices and payments', hint: 'Customer invoices only' },
      { id: 'record', label: 'Record payments', hint: 'Mark money received' },
      { id: 'invoice', label: 'Raise invoices', hint: 'Create and edit milestones' },
      { id: 'reports', label: 'View cash flow and P&L', hint: 'Derived reports' },
      {
        id: 'reconcile',
        label: 'Reconcile bank statements',
        hint: 'Match, resolve and close month',
      },
    ],
  },
  {
    id: 'owners',
    label: 'Owners',
    summary: 'Bookings and owner directory',
    permissions: [
      { id: 'view', label: 'View bookings and owners', hint: 'Base columns' },
      {
        id: 'extended',
        label: 'See extended booking fields',
        hint: 'Loan, KYC, agreement details',
      },
      { id: 'edit', label: 'Edit bookings', hint: 'Update owner and booking data' },
      { id: 'contract', label: 'Generate contracts', hint: 'Two printable copies' },
      { id: 'notify', label: 'Send updates to owners', hint: 'Progress notices' },
    ],
  },
  {
    id: 'partners',
    label: 'Partners',
    summary: 'Channel partners, empanelment and commission rules',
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
    id: 'users',
    label: 'Users',
    summary: 'People and invitations',
    permissions: [
      { id: 'invite', label: 'Invite users', hint: 'Send, resend and revoke invitations' },
      { id: 'manage', label: 'Manage users', hint: 'Change roles, suspend and remove people' },
    ],
  },
  {
    id: 'roles',
    label: 'Roles',
    summary: 'Roles and permissions',
    permissions: [{ id: 'manage', label: 'Manage roles', hint: 'Create and edit roles' }],
  },
  {
    id: 'audit',
    label: 'Audit log',
    summary: 'Who changed what',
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
