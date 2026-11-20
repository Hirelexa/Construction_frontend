type Stat = readonly [label: string, value: string]
type ModuleSummary = readonly [
  name: string,
  tag: string,
  description: string,
  enabledCompanyCount: number,
]
type Tool = readonly [name: string, description: string]
type AccessRow = readonly [company: string, plan: string, flags: readonly (0 | 1)[]]
type AttentionItem = readonly [text: string, value: string, tone: 'danger' | 'ink' | 'warning']

export const stats = [
  ['Companies', '12'],
  ['Live sites', '47'],
  ['Active users', '1,380'],
  ['Messages today', '8,420'],
  ['Uptime, 30 days', '99.9%'],
] satisfies readonly Stat[]

export const modules = [
  ['CRM', 'Module on', 'Leads, clients, quotations, site visits,\nfollow-ups', 10],
  ['HRMS', 'Module on', 'Attendance, labour contractors, payroll,\nleave, documents', 11],
  [
    'Project management',
    'Module on',
    'Sites, schedules, progress photos, snags,\ndaily reports',
    12,
  ],
  ['Procurement', 'Module on', 'Material requests, RFQs, purchase orders,\nvendor ratings', 9],
  ['Store and inventory', 'Module on', 'Goods received, issues, stock counts,\ntransfers', 9],
  ['Finance', 'Module on', 'Bills, running bills, petty cash, budgets,\npayments', 7],
  [
    'Dashboards and\nreports',
    'Module on',
    'Role views, custom reports, Excel export,\ndaily digest',
    12,
  ],
  ['WhatsApp and AI', 'Module on', 'Channels, templates, parsing review\nqueue, languages', 12],
  [
    'Quality and safety',
    'New',
    'Inspection checklists, incidents, toolbox\ntalks, permits, near misses',
    8,
  ],
  ['Documents and drawings', 'New', 'Drawing versions, approvals, RFIs,\ncontracts', 8],
  [
    'Equipment and\nmachinery',
    'New',
    'Owned and rented machines, fuel logs,\nmaintenance, hours',
    6,
  ],
  ['Subcontractors', 'New', 'Work orders, measurements, running bills,\nretention', 9],
  ['Client billing', 'New', 'Measurements, RA bills, client\ncertification, receivables', 6],
] satisfies readonly ModuleSummary[]

/** Module cards that open a real page. */
export const moduleRoutes: Record<string, string | undefined> = { CRM: '/dashboard' }

export const tools = [
  ['Approval workflow builder', 'Set approval chains and amount limits\nper company'],
  ['India compliance', 'GST, TDS, PF and ESI, BOCW cess,\nstate minimum wages'],
  ['Integrations', 'Tally, Excel import, payroll and\naccounting links'],
  ['Onboarding tools', 'Setup wizard, bulk import, templates\nby company type'],
  ['Notification centre', 'Choose which events send WhatsApp,\nemail or in-app alerts'],
  ['Custom fields and forms', 'Extra fields on reports, requests and\nchecklists'],
  ['Support and releases', 'Tickets, announcements, feature\nflags, staged rollouts'],
  ['Audit log', 'Every admin action, with logged view-\nas-admin for support'],
] satisfies readonly Tool[]

export const accessColumns = [
  'CRM',
  'HRMS',
  'Proj',
  'Proc',
  'Store',
  'Fin',
  'Dash',
  'WA',
  'Qual',
  'Docs',
  'Equip',
  'Sub',
] as const

export const accessColumnWidths = [
  45, 59, 37, 48, 47, 34, 48, 36, 45, 48, 53, 64,
] satisfies readonly number[]

export const accessRows = [
  ['Company A', 'Growth', [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]],
  ['Company B', 'Starter', [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1]],
  ['Company C', 'Growth', [1, 1, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1]],
  ['Company D', 'Pilot', [0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0]],
  ['Company E', 'Starter', [1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 1]],
] satisfies readonly AccessRow[]

export const attention = [
  ['Company C number offline', 'Urgent', 'danger'],
  ['Messages in AI review queue', '14', 'ink'],
  ['Company E payment failed', 'Billing', 'warning'],
  ['Company D has no reports today', 'Adoption', 'warning'],
] satisfies readonly AttentionItem[]

export const messageBars = [64, 71, 81, 76, 93, 104, 112] satisfies readonly number[]
