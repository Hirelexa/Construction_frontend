import { createStore } from '@shared/data/createStore'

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

const onlyViews = (k: string) => k.endsWith('.view')

const SEED: SiteConfig = {
  roles: [
    {
      id: 'admin',
      name: 'Administrator',
      description: 'Full access. Manages roles and site configuration.',
      system: true,
      grants: grantsFrom(() => true),
    },
    {
      id: 'project-manager',
      name: 'Project manager',
      description: 'Runs a project end to end, without bank reconciliation.',
      grants: grantsFrom((k) => !k.startsWith('finance.reconcile') && k !== 'sales.delete'),
    },
    {
      id: 'sales-executive',
      name: 'Sales executive',
      description: 'Works leads and bookings. Cannot see extended owner data.',
      grants: grantsFrom(
        (k) =>
          (k.startsWith('sales.') && k !== 'sales.delete') ||
          k === 'dashboard.view' ||
          k === 'inventory.view' ||
          k === 'inventory.hold' ||
          k === 'inventory.book',
      ),
    },
    {
      id: 'accounts',
      name: 'Accounts',
      description: 'Invoices, payments and reconciliation.',
      grants: grantsFrom(
        (k) => k.startsWith('finance.') || k === 'dashboard.view' || k === 'owners.view',
      ),
    },
    {
      id: 'viewer',
      name: 'Viewer',
      description: 'Read-only access to every module.',
      grants: grantsFrom(onlyViews),
    },
  ],
}

const STORAGE_KEY = 'admin:site-config'

function load(): SiteConfig {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return SEED
    const parsed = JSON.parse(raw) as SiteConfig
    return Array.isArray(parsed.roles) ? { roles: parsed.roles } : SEED
  } catch {
    return SEED
  }
}

export const siteConfig = createStore<SiteConfig>(load())

export function saveSiteConfig(next: SiteConfig): void {
  siteConfig.set(next)
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    /* storage unavailable: the change still applies for this session */
  }
}

export function resetSiteConfig(): void {
  siteConfig.set(SEED)
  try {
    window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* storage unavailable */
  }
}

export const countGranted = (role: Role) => ALL_KEYS.filter((k) => role.grants[k]).length

/** Plain-language list of what changed between two configurations (for the audit log). */
export function describeChanges(before: SiteConfig, after: SiteConfig): string[] {
  const out: string[] = []
  for (const role of after.roles) {
    const old = before.roles.find((r) => r.id === role.id)
    if (!old) {
      out.push(`Created role "${role.name}"`)
      continue
    }
    if (old.name !== role.name) out.push(`Renamed role "${old.name}" to "${role.name}"`)
    const on = ALL_KEYS.filter((k) => role.grants[k] && !old.grants[k]).length
    const off = ALL_KEYS.filter((k) => !role.grants[k] && old.grants[k]).length
    if (on || off) {
      const parts = [on && `${on} enabled`, off && `${off} disabled`].filter(Boolean)
      out.push(`${role.name}: ${parts.join(', ')}`)
    }
  }
  for (const old of before.roles) {
    if (!after.roles.some((r) => r.id === old.id)) out.push(`Deleted role "${old.name}"`)
  }
  return out
}
