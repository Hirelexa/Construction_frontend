import {
  Building2,
  CalendarDays,
  ClipboardCheck,
  Clock,
  Fingerprint,
  Flag,
  HardHat,
  LayoutGrid,
  Megaphone,
  Receipt,
  ShieldCheck,
  Timer,
  TrendingUp,
  UserCog,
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
  /** Shown only to roles holding this permission (`module:action`). The server checks again. */
  permission?: string
  /** Shown to roles holding at least one of these. Use when several permissions open the page. */
  anyPermission?: readonly string[]
}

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
 * switcher there. Attendance has no permission: anyone linked to an employee can see their own.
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
    permission: 'hrms:view',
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
    id: 'site-assignments',
    label: 'Site assignments',
    to: '/hrms/site-assignments',
    match: '/hrms/site-assignments',
    icon: UserCog,
    permission: 'hrms:manage',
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
    anyPermission: ['hrms:view', 'hrms:leave_own'],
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
    permission: 'hrms:view',
  },
  {
    id: 'workforce',
    label: 'Contract labour',
    to: '/hrms/contract-labour',
    match: '/hrms/contract-labour',
    icon: HardHat,
    permission: 'hrms:view',
  },
  {
    id: 'contract-workforce',
    label: 'Workers & deployments',
    to: '/hrms/workforce',
    match: '/hrms/workforce',
    icon: HardHat,
    anyPermission: ['hrms:view', 'hrms:worker_verify'],
  },
  {
    id: 'site-attendance',
    label: 'Site attendance',
    to: '/hrms/site-attendance',
    match: '/hrms/site-attendance',
    icon: ClipboardCheck,
    anyPermission: [
      'hrms:attendance_record',
      'hrms:attendance_audit',
      'hrms:muster_generate',
      'hrms:muster_view',
      'hrms:muster_verify',
      'hrms:muster_lock',
    ],
  },
  {
    id: 'employee-portal',
    label: 'Employee portal',
    to: '/hrms/me/home',
    match: '/hrms/me',
    icon: Users,
    anyPermission: ['hrms:attendance_view_own', 'hrms:leave_own'],
  },
  {
    id: 'site-portal',
    label: 'Site portal',
    to: '/hrms/site/home',
    match: '/hrms/site/',
    icon: ClipboardCheck,
    anyPermission: ['hrms:attendance_record', 'hrms:muster_generate'],
  },
  {
    id: 'contractor-portal',
    label: 'Contractor portal',
    to: '/hrms/contractor/home',
    match: '/hrms/contractor',
    icon: HardHat,
    anyPermission: ['hrms:worker_submit', 'hrms:invoice_submit'],
  },
  {
    id: 'contractor-billing',
    label: 'Contractor billing',
    to: '/hrms/billing',
    match: '/hrms/billing',
    icon: Receipt,
    anyPermission: [
      'hrms:invoice_submit',
      'hrms:invoice_verify_manpower',
      'hrms:invoice_verify_records',
      'hrms:payment_track',
      'hrms:payment_coordinate',
      'hrms:wage_manage',
      'hrms:wage_view',
      'hrms:wage_rate_view',
    ],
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
    label: 'Payroll & performance',
    to: '/hrms/payroll',
    match: '/hrms/payroll',
    icon: Wallet,
    anyPermission: ['hrms:manage', 'hrms:payroll'],
  },
  {
    id: 'hrms-productivity',
    label: 'Labour productivity',
    to: '/hrms/productivity',
    match: '/hrms/productivity',
    icon: TrendingUp,
    anyPermission: ['hrms:view', 'hrms:progress_record', 'hrms:wage_view', 'hrms:wage_rate_view'],
  },
]
