import {
  Award,
  Building2,
  CalendarDays,
  ClipboardCheck,
  Clock,
  Fingerprint,
  Flag,
  HardHat,
  LayoutGrid,
  Megaphone,
  ShieldCheck,
  Timer,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'

/**
 * Module label for unit inventory (flats and parking). It clashes in meaning with BOQ Studio's
 * "Inventory" (construction material); change the label here once a new name is chosen.
 */
export const INVENTORY_LABEL = 'Inventory'

export type RailItem = {
  id: string
  label: string
  to: string
  match: string
  icon: LucideIcon
  /**
   * Shown only to roles holding this permission (`module:action`), or any one of a list of them.
   * The server checks again.
   */
  permission?: string | readonly string[]
}

/** Whether a role holding `held` is offered a navigation item. */
export const canSeeItem = (
  item: Pick<RailItem, 'permission'>,
  held: readonly string[] | undefined,
): boolean => {
  if (!item.permission) return true
  const needed = typeof item.permission === 'string' ? [item.permission] : item.permission
  return needed.some((p) => held?.includes(p) ?? false)
}

/**
 * HRMS pages a team lead opens too: `hrms:view` sees the whole company, `hrms:team` only the
 * person's direct reports (the server narrows the data).
 */
const HRMS_PEOPLE = ['hrms:view', 'hrms:team'] as const

/** Main navigation order follows the project overview. */
export const railItems: readonly RailItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    to: '/crm/dashboard',
    match: '/crm/dashboard',
    icon: LayoutGrid,
  },
  {
    id: 'marketing',
    label: 'Marketing',
    to: '/crm/marketing',
    match: '/crm/marketing',
    icon: Megaphone,
  },
  { id: 'campaign', label: 'Campaign', to: '/crm/campaign', match: '/crm/campaign', icon: Flag },
  { id: 'sales', label: 'Sales', to: '/crm/sales/leads', match: '/crm/sales', icon: TrendingUp },
  {
    id: 'bookings',
    label: 'Bookings',
    to: '/crm/bookings',
    match: '/crm/bookings',
    icon: Building2,
  },
  {
    id: 'finance',
    label: 'Finance',
    to: '/crm/finance/invoices',
    match: '/crm/finance',
    icon: Wallet,
  },
]

/**
 * The HRMS sections, shown in the top bar while a person is inside HRMS (as the CRM sections are
 * inside CRM). HRMS belongs to the organization, not to one project, so the bar has no project
 * switcher there. Attendance and Leave have no permission: they are self-service, so everyone with
 * an HRMS role sees their own attendance and leave there (and more with the right permissions).
 */
export const hrmsItems: readonly RailItem[] = [
  {
    id: 'hrms-dashboard',
    label: 'Dashboard',
    to: '/hrms/dashboard',
    match: '/hrms/dashboard',
    icon: LayoutGrid,
    permission: 'hrms:view',
  },
  {
    id: 'employees',
    label: 'Employees',
    to: '/hrms/employees',
    match: '/hrms/employees',
    icon: Users,
    permission: HRMS_PEOPLE,
  },
  {
    id: 'departments',
    label: 'Departments',
    to: '/hrms/departments',
    match: '/hrms/departments',
    icon: Building2,
    permission: 'hrms:view',
  },
  {
    id: 'recruitment',
    label: 'Recruitment',
    to: '/hrms/recruitment',
    match: '/hrms/recruitment',
    icon: UserPlus,
    permission: 'hrms:view',
  },
  {
    id: 'attendance',
    label: 'Attendance',
    to: '/hrms/attendance',
    match: '/hrms/attendance',
    icon: ClipboardCheck,
  },
  {
    id: 'biometrics',
    label: 'Biometrics',
    to: '/hrms/biometrics',
    match: '/hrms/biometrics',
    icon: Fingerprint,
    permission: 'hrms:view',
  },
  // The areas below are built by another developer and are integrated later: until then each
  // opens a "being built" page at its own address, which that work replaces.
  {
    id: 'leave',
    label: 'Leave',
    to: '/hrms/leave',
    match: '/hrms/leave',
    icon: CalendarDays,
  },
  {
    id: 'shifts',
    label: 'Shifts & rosters',
    to: '/hrms/shifts',
    match: '/hrms/shifts',
    icon: Clock,
    permission: 'hrms:view',
  },
  {
    id: 'timesheets',
    label: 'Timesheets',
    to: '/hrms/timesheets',
    match: '/hrms/timesheets',
    icon: Timer,
    permission: HRMS_PEOPLE,
  },
  {
    id: 'contract-labour',
    label: 'Contract labour',
    to: '/hrms/contract-labour',
    match: '/hrms/contract-labour',
    icon: HardHat,
    permission: 'hrms:view',
  },
  {
    id: 'safety',
    label: 'Safety & compliance',
    to: '/hrms/safety',
    match: '/hrms/safety',
    icon: ShieldCheck,
    permission: 'hrms:view',
  },
  {
    id: 'payroll',
    label: 'Payroll',
    to: '/hrms/payroll',
    match: '/hrms/payroll',
    icon: Wallet,
    // Preparing payroll and approving it are separate roles; both read pay runs.
    permission: ['hrms:payroll', 'hrms:payroll_approve'],
  },
  {
    id: 'performance',
    label: 'Performance',
    to: '/hrms/performance',
    match: '/hrms/performance',
    icon: Award,
    permission: HRMS_PEOPLE,
  },
]
