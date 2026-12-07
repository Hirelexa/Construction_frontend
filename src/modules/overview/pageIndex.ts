/**
 * What each page of the CRM and HRMS is for, in words people search by. The names and addresses
 * come from the navigation itself; this only adds a line about the page and other names for it,
 * so "bio" or "fingerprint" finds Biometrics and "payslip" finds Payroll.
 */
export type PageInfo = { summary: string; keywords?: readonly string[] }

export const PAGE_INFO: Record<string, PageInfo> = {
  // CRM
  dashboard: {
    summary: 'Sales, bookings and collections for the project at a glance',
    keywords: ['overview', 'summary', 'kpi'],
  },
  marketing: {
    summary: 'Channels, lead sources and campaign spend',
    keywords: ['leads', 'channels', 'ads', 'lead capture'],
  },
  partners: {
    summary: 'Channel partners, their leads and commissions',
    keywords: ['broker', 'brokers', 'channel partner', 'commission'],
  },
  campaign: {
    summary: 'Email and WhatsApp campaigns, lists and automations',
    keywords: ['email', 'whatsapp', 'automation', 'audience', 'broadcast'],
  },
  sales: {
    summary: 'Leads, opportunities, quotations and site visits',
    keywords: ['leads', 'opportunities', 'quotation', 'quotations', 'site visit', 'follow up'],
  },
  bookings: {
    summary: 'Unit bookings, payment plans and demand letters',
    keywords: ['booking', 'units', 'flats', 'payment plan', 'demand letter'],
  },
  finance: {
    summary: 'Invoices, payments, cash flow and reconciliation',
    keywords: ['invoice', 'invoices', 'receipts', 'cash flow', 'p&l', 'reconciliation', 'gst'],
  },
  // HRMS
  'hrms-dashboard': {
    summary: 'Headcount, attendance today, open positions and what needs attention',
    keywords: ['overview', 'headcount', 'workforce'],
  },
  employees: {
    summary: 'Employee directory, onboarding records and exits',
    keywords: ['staff', 'people', 'directory', 'employee', 'onboarding'],
  },
  departments: {
    summary: 'Department structure, heads and staffing',
    keywords: ['department', 'teams', 'structure'],
  },
  recruitment: {
    summary: 'Positions, candidate pipeline and hiring',
    keywords: ['hiring', 'candidates', 'jobs', 'vacancies', 'positions', 'interview'],
  },
  attendance: {
    summary: 'Check in and out with a site QR code and GPS, and the daily attendance board',
    keywords: ['qr', 'gps', 'check in', 'check-in', 'check out', 'geofence', 'present', 'absent'],
  },
  biometrics: {
    summary: 'Site biometric devices that sync attendance automatically',
    keywords: [
      'biometric attendance',
      'biometric devices',
      'fingerprint',
      'device',
      'devices',
      'punch',
      'enrolment',
    ],
  },
  leave: {
    summary: 'Leave requests, balances, approvals and holidays',
    keywords: ['holiday', 'holidays', 'time off', 'vacation'],
  },
  shifts: {
    summary: 'Shift definitions, crew rosters and site duty schedules',
    keywords: ['roster', 'rosters', 'schedule', 'duty'],
  },
  timesheets: {
    summary: 'Regular and overtime hours against project sites and cost heads',
    keywords: ['hours', 'overtime', 'ot'],
  },
  'contract-labour': {
    summary: 'Contractor workforces, muster rolls and site deployment',
    keywords: ['labour', 'labor', 'contractor', 'contractors', 'muster'],
  },
  safety: {
    summary: 'Inductions, toolbox talks, permits and statutory workforce checks',
    keywords: ['compliance', 'induction', 'toolbox', 'permit', 'permits', 'incident'],
  },
  payroll: {
    summary: 'Salary structures, monthly pay runs and payslips',
    keywords: ['salary', 'salaries', 'payslip', 'payslips', 'pay', 'pay run'],
  },
  performance: {
    summary: 'Appraisal cycles, self and manager ratings',
    keywords: ['appraisal', 'appraisals', 'review', 'reviews', 'rating', 'goals'],
  },
}
