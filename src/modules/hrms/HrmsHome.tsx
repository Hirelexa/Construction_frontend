import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  Award,
  BadgeCheck,
  Building2,
  CalendarClock,
  ClipboardCheck,
  Clock,
  Fingerprint,
  HardHat,
  QrCode,
  ShieldCheck,
  SlidersHorizontal,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react'
import { Badge, Button, Card, IconTile, PageHeader, SectionHeading, Text } from '@shared/components'
import type { IconTone } from '@shared/components'

type HrmsArea = {
  title: string
  summary: string
  status: 'Planned' | 'Setup ready' | 'Live'
  /** Where the page is, once it is built. */
  to?: string
  tone: IconTone
  icon: typeof Users
}

const HRMS_AREAS: HrmsArea[] = [
  {
    title: 'HRMS dashboard',
    summary: 'Headcount, shift coverage, attendance sync, and open approvals at a glance.',
    status: 'Live',
    to: '/hrms/dashboard',
    tone: 'brand',
    icon: BadgeCheck,
  },
  {
    title: 'Employees',
    summary: 'Employee directory, onboarding records, and add-employee workflows.',
    status: 'Live',
    to: '/hrms/employees',
    tone: 'slate',
    icon: Users,
  },
  {
    title: 'Departments',
    summary: 'Department structure, reporting lines, and department-level staffing.',
    status: 'Live',
    to: '/hrms/departments',
    tone: 'slate',
    icon: Building2,
  },
  {
    title: 'Recruitment',
    summary: 'Department and position openings, candidate pipeline, and hiring status.',
    status: 'Live',
    to: '/hrms/recruitment',
    tone: 'amber',
    icon: UserPlus,
  },
  {
    title: 'Attendance (QR & GPS)',
    summary: 'Dual check-in and check-out via site QR codes and GPS location verification.',
    status: 'Live',
    to: '/hrms/attendance',
    tone: 'brand',
    icon: QrCode,
  },
  {
    title: 'Biometrics',
    summary: 'Site biometric device registration with automatic attendance sync.',
    status: 'Live',
    to: '/hrms/biometrics',
    tone: 'brand',
    icon: Fingerprint,
  },
  {
    title: 'Leave',
    summary: 'Leave requests, balances, approval chains, and holiday calendars.',
    status: 'Live',
    to: '/hrms/leave',
    tone: 'slate',
    icon: CalendarClock,
  },
  {
    title: 'Shifts & rosters',
    summary: 'Shift definitions, crew rosters, and site-wise duty schedules.',
    status: 'Live',
    to: '/hrms/shifts',
    tone: 'amber',
    icon: Clock,
  },
  {
    title: 'Timesheets',
    summary: 'Regular and overtime hours logged against project sites and cost heads.',
    status: 'Live',
    to: '/hrms/timesheets',
    tone: 'slate',
    icon: ClipboardCheck,
  },
  {
    title: 'Contract labour',
    summary: 'Contractor workforces, muster rolls, and site deployment tracking.',
    status: 'Live',
    to: '/hrms/contract-labour',
    tone: 'amber',
    icon: HardHat,
  },
  {
    title: 'Safety & compliance',
    summary: 'Safety inductions, toolbox talks, permits, and statutory workforce checks.',
    status: 'Live',
    to: '/hrms/safety',
    tone: 'brand',
    icon: ShieldCheck,
  },
  {
    title: 'Payroll',
    summary: 'Salary runs from synced attendance and deductions, approved and released.',
    status: 'Live',
    to: '/hrms/payroll',
    tone: 'brand',
    icon: Wallet,
  },
  {
    title: 'Performance',
    summary: 'Appraisal cycles with self and manager ratings.',
    status: 'Live',
    to: '/hrms/performance',
    tone: 'slate',
    icon: Award,
  },
]

const READINESS_STEPS = [
  {
    title: '1. Organization & project sites',
    detail:
      'Ensure active companies and site locations exist before binding QR, GPS, or biometric devices.',
    to: '/admin/projects',
    action: 'Review projects',
  },
  {
    title: '2. HRMS access',
    detail: 'Give each person a pre-defined HRMS role in Users & access.',
    to: '/admin/users',
    action: 'Open Users & access',
  },
  {
    title: '3. Control center oversight',
    detail: 'Manage cross-module configuration and launch paths from the platform Control center.',
    to: '/overview',
    action: 'Back to Control center',
  },
]

export default function HrmsHome() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Workforce & site operations"
        title="HRMS"
        subtitle="Workforce workspace shell and configuration path aligned with the new UI. Complete organization, project site, and role readiness here while HRMS services are rolled out."
        actions={
          <>
            <Link to="/overview">
              <Button>
                <ArrowLeft size={15} className="mr-1.5" />
                Control center
              </Button>
            </Link>
            <Link to="/admin/users">
              <Button variant="primary">
                <SlidersHorizontal size={15} className="mr-1.5" />
                HRMS access
              </Button>
            </Link>
          </>
        }
        kpis={[
          { label: 'Module status', value: 'Setup', note: 'Configuration path active' },
          { label: 'Planned areas', value: String(HRMS_AREAS.length), note: 'Core HRMS workflows' },
          { label: 'Attendance modes', value: '3', note: 'QR · GPS · Biometrics' },
        ]}
      />

      <section className="space-y-3">
        <SectionHeading>Configuration readiness</SectionHeading>
        <div className="grid grid-cols-1 gap-grid md:grid-cols-3">
          {READINESS_STEPS.map((step) => (
            <Card key={step.title} className="flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <Text variant="cardTitle">{step.title}</Text>
                  <Badge tone="info">Ready</Badge>
                </div>
                <Text variant="body" tone="muted" className="mt-1.5">
                  {step.detail}
                </Text>
              </div>
              <div>
                <Link to={step.to}>
                  <Button size="sm">{step.action}</Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <SectionHeading>Planned HRMS capabilities</SectionHeading>
        <div className="grid grid-cols-1 gap-grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {HRMS_AREAS.map((area) => {
            const Icon = area.icon
            const card = (
              <Card
                className={`flex h-full flex-col justify-between gap-3 ${area.to ? 'transition-colors hover:border-brand-light' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <IconTile icon={Icon} tone={area.tone} />
                  <Badge tone={area.status === 'Planned' ? 'neutral' : 'success'}>
                    {area.status}
                  </Badge>
                </div>
                <div>
                  <Text variant="cardTitle">{area.title}</Text>
                  <Text variant="body" tone="muted" className="mt-1">
                    {area.summary}
                  </Text>
                </div>
              </Card>
            )
            return area.to ? (
              <Link key={area.title} to={area.to} aria-label={`Open ${area.title}`}>
                {card}
              </Link>
            ) : (
              <div key={area.title}>{card}</div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
