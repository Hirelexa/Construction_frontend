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
    description: 'Open the dedicated HRMS filter in Roles & permissions ready for upcoming scopes.',
    to: '/admin/site-configuration?group=hrms',
    action: 'Open HRMS roles',
  },
  {
    title: 'Workspace administrators',
    description: 'Manage users and invitations who will administer HR, payroll, and site crews.',
    to: '/admin/users',
    action: 'Manage users',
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

export default function ModuleConfigPage() {
  const { moduleId = '' } = useParams()
  const key = moduleId.toLowerCase()
  const { session, crmEnabled, live } = useOverviewLive()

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
  const isOn = isCrm ? crmEnabled : false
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
            : 'Configure organization readiness, sites, and role paths for the upcoming HRMS module.'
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
            note: isCrm ? 'CRM workspace active' : 'Setup path ready',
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
                : 'HRMS is switched off until backend workforce services are activated; complete site & role setup here.'}
            </Text>
          </div>
        </div>
        <Badge tone={isOn ? 'success' : 'neutral'}>{isOn ? 'Module on' : 'Module off'}</Badge>
      </Card>

      {!isCrm && (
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

      <section className="space-y-3">
        <SectionHeading>Configuration areas</SectionHeading>
        <div className="grid grid-cols-1 gap-grid md:grid-cols-2 xl:grid-cols-3">
          {links.map((item) => (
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
    </div>
  )
}
