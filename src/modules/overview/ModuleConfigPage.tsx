import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowUpRight, CheckCircle2, Clock } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  SectionHeading,
  Text,
} from '@shared/components'
import { useOverviewLive } from './useOverviewLive'

type ConfigLink = {
  title: string
  description: string
  to: string
  action: string
}

const CRM_LINKS: readonly ConfigLink[] = [
  {
    title: 'Projects & sites',
    description: 'Configure projects, cities, RERA numbers, and active sales status.',
    to: '/admin/projects',
    action: 'Manage projects',
  },
  {
    title: 'CRM roles & permissions',
    description:
      'Control access across Dashboard, Marketing, Sales, Inventory, Finance, Owners, and Partners.',
    to: '/admin/site-configuration?group=crm',
    action: 'Edit CRM roles',
  },
  {
    title: 'Lead sources & intake',
    description: 'Manage intake API keys and lead capture rules for CRM.',
    to: '/admin/sources',
    action: 'Configure sources',
  },
  {
    title: 'Users & invitations',
    description: 'Invite team members, assign roles, and review active seats.',
    to: '/admin/users',
    action: 'Manage users',
  },
  {
    title: 'Organization branding',
    description: 'Upload or update the company logo shown across CRM workspaces.',
    to: '/admin/organization',
    action: 'Open branding',
  },
  {
    title: 'Booking & contract setup',
    description: 'Configure owner contract templates and finance invoice workflows.',
    to: '/crm/finance/invoices',
    action: 'Open finance',
  },
  {
    title: 'Commission rules',
    description: 'Configure channel partner commission rates, tranches, and defaults.',
    to: '/crm/marketing/partners/commission-rules',
    action: 'Configure rules',
  },
  {
    title: 'Lead scoring & templates',
    description: 'Tune lead scoring weights, bands, and campaign message templates.',
    to: '/crm/campaign/scoring',
    action: 'Configure scoring',
  },
  {
    title: 'Milestones & schedule',
    description: 'Set up payment milestones, tower schedules, and construction stages.',
    to: '/crm/bookings/milestones',
    action: 'Open milestones',
  },
]

const CRM_WORKSPACES: readonly ConfigLink[] = [
  {
    title: 'Dashboard',
    description: 'Project overview, lead funnel, cash bridge, and today’s follow-ups.',
    to: '/crm/dashboard',
    action: 'Open Dashboard',
  },
  {
    title: 'Marketing',
    description: 'Channels, spend tracking, value map, and lead capture sources.',
    to: '/crm/marketing',
    action: 'Open Marketing',
  },
  {
    title: 'Partners',
    description: 'Partner list, approvals, commission rules, and analytics reports.',
    to: '/crm/marketing/partners',
    action: 'Open Partners',
  },
  {
    title: 'Campaign',
    description: 'Lists, segments, automations, templates, lead scoring, and analytics.',
    to: '/crm/campaign/lists',
    action: 'Open Campaign',
  },
  {
    title: 'Sales',
    description:
      'Leads pipeline, qualified opportunities, site visit scheduling, and targets & receivables.',
    to: '/crm/sales/leads',
    action: 'Open Sales',
  },
  {
    title: 'Bookings',
    description: 'Consolidated hub for bookings, owners, inventory, parking, milestones, and docs.',
    to: '/crm/bookings',
    action: 'Open Bookings',
  },
  {
    title: 'Inventory',
    description: 'Tower elevation, units for sale, inventory list, car parking, and milestones.',
    to: '/crm/inventory',
    action: 'Open Inventory',
  },
  {
    title: 'Finance',
    description: 'Invoices & payments, cash flow & P&L, and bank reconciliation.',
    to: '/crm/finance/invoices',
    action: 'Open Finance',
  },
  {
    title: 'Owners',
    description: 'Owner bookings, KYC directory, buyer communication, and overdue units.',
    to: '/crm/owners/bookings',
    action: 'Open Owners',
  },
]

const HRMS_LINKS: readonly ConfigLink[] = [
  {
    title: 'Organization identity',
    description: 'Confirm organization branding and company details before HRMS onboarding.',
    to: '/admin/organization',
    action: 'Open branding',
  },
  {
    title: 'Sites for QR, GPS & biometrics',
    description: 'Verify active project sites used for attendance check-in/out and device sync.',
    to: '/admin/projects',
    action: 'Review projects',
  },
  {
    title: 'HRMS role configuration path',
    description:
      'Choose which roles can view, manage, recruit, correct attendance and run biometric devices.',
    to: '/admin/site-configuration?group=hrms',
    action: 'Open HRMS roles',
  },
  {
    title: 'Workspace administrators',
    description: 'Manage users and invitations who will administer HR, payroll, and site crews.',
    to: '/admin/users',
    action: 'Manage users',
  },
  {
    title: 'Contract labour',
    description: 'Manage contractor firms, project rate cards, and daily muster roll headcounts.',
    to: '/hrms/contract-labour',
    action: 'Open Contract labour',
  },
  {
    title: 'Safety & compliance',
    description: 'Issue work permits, toolbox talks, inspections, and incident resolution.',
    to: '/hrms/safety',
    action: 'Open Safety',
  },
  {
    title: 'Shifts & rosters',
    description: 'Configure shift timings and schedule overlap-checked site rosters.',
    to: '/hrms/shifts',
    action: 'Open Shifts',
  },
  {
    title: 'Leave management',
    description: 'Configure paid/unpaid leave policies and review leave requests.',
    to: '/hrms/leave',
    action: 'Open Leave',
  },
  {
    title: 'Timesheets',
    description: 'Log and approve daily regular and overtime project site hours.',
    to: '/hrms/timesheets',
    action: 'Open Timesheets',
  },
  {
    title: 'Payroll & performance',
    description: 'Manage salary structures, monthly pay runs, payslips, and appraisals.',
    to: '/hrms/payroll',
    action: 'Open Payroll',
  },
]

const HRMS_CAPABILITIES = [
  'Dashboard',
  'Employees & add employee',
  'Departments',
  'Recruitment & openings',
  'Attendance (QR & GPS)',
  'Biometrics site sync',
  'Leave',
  'Shifts & rosters',
  'Timesheets',
  'Contract labour',
  'Safety & compliance',
  'Payroll & performance',
]

function ConfigGridSection({ heading, items }: { heading: string; items: readonly ConfigLink[] }) {
  return (
    <section className="space-y-3">
      <SectionHeading>{heading}</SectionHeading>
      <div className="grid grid-cols-1 gap-grid md:grid-cols-2 xl:grid-cols-3">
        {items.map((item) => (
          <Card key={item.title} className="flex flex-col justify-between gap-4">
            <div>
              <Text variant="cardTitle">{item.title}</Text>
              <Text variant="body" tone="muted" className="mt-1.5">
                {item.description}
              </Text>
            </div>
            <div>
              <Link to={item.to}>
                <Button size="sm">{item.action}</Button>
              </Link>
            </div>
          </Card>
        ))}
      </div>
    </section>
  )
}

export default function ModuleConfigPage() {
  const { moduleId = '' } = useParams()
  const key = moduleId.toLowerCase()
  const { session, crmEnabled, hrmsEnabled, live } = useOverviewLive()

  if (key !== 'crm' && key !== 'hrms') {
    return (
      <div className="space-y-4">
        <Link to="/overview">
          <Button>
            <ArrowLeft size={15} className="mr-1.5" />
            Control center
          </Button>
        </Link>
        <EmptyState
          title="Module configuration not found"
          description="Choose a configurable module such as CRM or HRMS from the Control center."
        />
      </div>
    )
  }

  const isCrm = key === 'crm'
  const moduleName = isCrm ? 'CRM' : 'HRMS'
  const isOn = isCrm ? crmEnabled : hrmsEnabled
  const links = isCrm ? CRM_LINKS : HRMS_LINKS
  const primaryTo = isCrm ? '/crm/dashboard' : '/hrms'
  const rolesTo = isCrm
    ? '/admin/site-configuration?group=crm'
    : '/admin/site-configuration?group=hrms'

  const projectCount = live.projects?.length
  const activeProjectCount = live.projects?.filter((p) => p.status === 'active').length
  const roleCount = live.roles?.length
  const activeUserCount = live.users?.filter((u) => u.status === 'active').length

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          session?.organization ? `Control center · ${session.organization}` : 'Control center'
        }
        title={`${moduleName} configuration`}
        subtitle={
          isCrm
            ? 'Manage active CRM settings, project sites, lead intake, and team roles.'
            : 'Manage the HRMS workspace: organization readiness, sites for check-in, and who can use each area.'
        }
        actions={
          <>
            <Link to="/overview">
              <Button>
                <ArrowLeft size={15} className="mr-1.5" />
                Back to Control center
              </Button>
            </Link>
            <Link to={rolesTo}>
              <Button>Role permissions</Button>
            </Link>
            <Link to={primaryTo}>
              <Button variant="primary">
                Open {moduleName} <ArrowUpRight size={15} className="ml-1.5" />
              </Button>
            </Link>
          </>
        }
        kpis={[
          {
            label: 'Module status',
            value: isOn ? 'Module on' : 'Module off',
            note: isCrm ? 'CRM workspace active' : 'HRMS workspace active',
          },
          {
            label: 'Live sites',
            value:
              activeProjectCount !== undefined && projectCount !== undefined
                ? `${activeProjectCount} / ${projectCount}`
                : '—',
            note: 'Active of total projects',
          },
          {
            label: 'Active users',
            value: activeUserCount !== undefined ? String(activeUserCount) : '—',
            note: roleCount !== undefined ? `${roleCount} configured roles` : 'Workspace users',
          },
        ]}
      />

      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {isOn ? (
            <CheckCircle2 size={18} className="text-brand" />
          ) : (
            <Clock size={18} className="text-foreground-muted" />
          )}
          <div>
            <Text variant="cardTitle">
              {session?.organization ? `${session.organization} · ${moduleName}` : moduleName}
            </Text>
            <Text variant="caption" tone="muted">
              {isCrm
                ? 'Active CRM module connected to your projects, leads, bookings, and finance.'
                : isOn
                  ? 'Active HRMS module: employees, departments, recruitment, attendance and biometric devices.'
                  : 'HRMS is off for your role. Ask an administrator to give it an HRMS permission in Roles & permissions.'}
            </Text>
          </div>
        </div>
        <Badge tone={isOn ? 'success' : 'neutral'}>{isOn ? 'Module on' : 'Module off'}</Badge>
      </Card>

      {isCrm ? (
        <ConfigGridSection heading="CRM workspaces" items={CRM_WORKSPACES} />
      ) : (
        <section className="space-y-3">
          <SectionHeading>Included HRMS areas</SectionHeading>
          <div className="flex flex-wrap gap-2">
            {HRMS_CAPABILITIES.map((item) => (
              <Badge key={item} tone="neutral">
                {item}
              </Badge>
            ))}
          </div>
        </section>
      )}

      <ConfigGridSection heading="Configuration areas" items={links} />
    </div>
  )
}
