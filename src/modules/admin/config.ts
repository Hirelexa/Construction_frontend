/**
 * Friendly names for permission keys (`module:action`), used to show what a pre-defined role can
 * do. Roles themselves are fixed in the backend and served by GET /admin/access/catalogue; a key
 * missing here is shown as it is.
 */

type Permission = { id: string; label: string; hint: string }
type PermissionGroup = { id: string; label: string; permissions: Permission[] }

const GROUPS: PermissionGroup[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    permissions: [{ id: 'view', label: 'View dashboard', hint: 'Sales, collections and funnel' }],
  },
  {
    id: 'marketing',
    label: 'Marketing',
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
        label: 'Prepare payroll',
        hint: 'Set salary structures and compute monthly pay runs',
      },
      {
        id: 'payroll_approve',
        label: 'Approve and release pay runs',
        hint: 'Approve a computed pay run and mark it paid',
      },
      {
        id: 'performance',
        label: 'Write appraisals',
        hint: 'Start appraisal cycles and complete reviews',
      },
      {
        id: 'team',
        label: 'Own team only',
        hint: 'Employees, leave, timesheets and appraisals of their direct reports',
      },
    ],
  },
  {
    id: 'users',
    label: 'Users',
    permissions: [
      { id: 'invite', label: 'Invite users', hint: 'Send, resend and revoke invitations' },
      { id: 'manage', label: 'Manage users', hint: 'Change roles, suspend and remove people' },
    ],
  },
  {
    id: 'roles',
    label: 'Roles',
    permissions: [{ id: 'manage', label: 'Manage roles', hint: 'Create and edit roles' }],
  },
  {
    id: 'audit',
    label: 'Audit log',
    permissions: [{ id: 'view', label: 'View audit log', hint: 'Read and export the log' }],
  },
]

type Label = { label: string; hint: string; group: string }

const LABELS = new Map<string, Label>(
  GROUPS.flatMap((g) =>
    g.permissions.map((p): [string, Label] => [
      `${g.id}:${p.id}`,
      { label: p.label, hint: p.hint, group: g.label },
    ]),
  ),
)

/** A permission key's friendly label, for example `sales:view` -> "Sales: View leads and bookings". */
export function permissionLabel(key: string): string {
  const known = LABELS.get(key)
  return known ? `${known.group}: ${known.label}` : key
}

/** The longer explanation of a permission, when there is one. */
export const permissionHint = (key: string): string | undefined => LABELS.get(key)?.hint

/** Admin rights come with the Org admin checkbox, so a role never offers them. */
const ADMIN_AREAS = new Set(['users', 'roles', 'audit'])

export type PermissionChoice = { key: string; label: string; hint?: string }
export type PermissionArea = { id: string; label: string; permissions: PermissionChoice[] }

/**
 * A module's permission keys grouped by area (Sales, Inventory…) in the order this file lists
 * them, with friendly names. Keys this file does not know are kept, under their own area.
 */
export function permissionAreas(keys: readonly string[]): PermissionArea[] {
  const offered = keys.filter((k) => !ADMIN_AREAS.has(k.split(':')[0] ?? ''))
  const areas = new Map<string, PermissionArea>()
  for (const g of GROUPS) {
    if (ADMIN_AREAS.has(g.id)) continue
    const choices = g.permissions
      .map((p) => `${g.id}:${p.id}`)
      .filter((key) => offered.includes(key))
      .flatMap((key) => {
        const known = LABELS.get(key)
        return known ? [{ key, label: known.label, hint: known.hint }] : []
      })
    if (choices.length > 0) areas.set(g.id, { id: g.id, label: g.label, permissions: choices })
  }
  for (const key of offered) {
    if (LABELS.has(key)) continue
    const area = key.split(':')[0] ?? key
    const group = areas.get(area) ?? { id: area, label: area, permissions: [] }
    group.permissions.push({ key, label: key })
    areas.set(area, group)
  }
  return [...areas.values()]
}
