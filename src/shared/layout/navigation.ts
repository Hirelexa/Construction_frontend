export const navGroups = [
  { label: 'PLATFORM', items: ['Overview', 'Companies', 'Users and roles'] },
  {
    label: 'MODULES',
    items: [
      'CRM',
      'HRMS',
      'Projects',
      'Procurement',
      'Store',
      'Finance',
      'Dashboards',
      'Quality and safety',
      'Documents',
      'Equipment',
      'Subcontractors',
      'Client billing',
    ],
  },
  {
    label: 'SYSTEM',
    items: [
      'WhatsApp and AI',
      'Approvals',
      'Compliance',
      'Integrations',
      'Notifications',
      'Billing',
      'Support and releases',
      'Audit log',
      'Security and data',
    ],
  },
] satisfies readonly { label: string; items: readonly string[] }[]

/** Items that have a real page. Everything else is still a placeholder. */
export const navRoutes: Record<string, string> = { Overview: '/', CRM: '/crm' }

/** Sub-navigation shown under CRM while inside the CRM module. */
export const crmNav = {
  label: 'Sales',
  items: [
    ['Leads', '/crm/leads'],
    ['Opportunities', '/crm/opportunities'],
    ['Bookings', '/crm/bookings'],
    ['Documents', '/crm/documents'],
  ],
} as const
