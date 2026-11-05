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
