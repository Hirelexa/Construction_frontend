import { useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes } from 'react-router-dom'
import {
  ArrowLeft,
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
import { useCan } from '@shared/auth/useCan'
import { useSession } from '@shared/auth/session'
import { Badge, Button, Card, IconTile, PageHeader, SectionHeading, Text } from '@shared/components'
import type { IconTone } from '@shared/components'
import { loadAllProjects, type ProjectDetail } from '@shared/projects/projectsApi'
import { cn } from '@shared/utils/cn'
import LabourPage from './LabourPage'
import LeavePage from './LeavePage'
import PayrollPage from './PayrollPage'
import SafetyPage from './SafetyPage'
import ShiftsPage from './ShiftsPage'
import TimesheetsPage from './TimesheetsPage'
import { getHrmsSummary, type HrmsSummary } from './hrmsApi'

type HrmsArea = {
  title: string
  summary: string
  status: 'Active' | 'Planned' | 'Setup ready'
  tone: IconTone
  icon: typeof Users
  to?: string
}

const HRMS_TABS = [
  ['Overview', '/hrms', true],
  ['Contract labour', '/hrms/labour', false],
  ['Safety & compliance', '/hrms/safety', false],
  ['Shifts & rosters', '/hrms/shifts', false],
  ['Leave', '/hrms/leave', false],
  ['Timesheets', '/hrms/timesheets', false],
  ['Payroll & performance', '/hrms/payroll', false],
] as const

const HRMS_AREAS: HrmsArea[] = [
  {
    title: 'Contract labour',
    summary: 'Contractor firms, project wage rate cards, and daily muster roll headcounts.',
    status: 'Active',
    tone: 'amber',
    icon: HardHat,
    to: '/hrms/labour',
  },
  {
    title: 'Safety & compliance',
    summary: 'Permits to work, toolbox briefings, inspections, and incident resolution.',
    status: 'Active',
    tone: 'brand',
    icon: ShieldCheck,
    to: '/hrms/safety',
  },
  {
    title: 'HRMS dashboard',
    summary: 'Headcount, shift coverage, attendance sync, and open approvals at a glance.',
    status: 'Setup ready',
    tone: 'brand',
    icon: BadgeCheck,
  },
  {
    title: 'Employees',
    summary: 'Employee directory, onboarding records, and add-employee workflows.',
    status: 'Planned',
    tone: 'slate',
    icon: Users,
  },
  {
    title: 'Departments',
    summary: 'Department structure, reporting lines, and department-level staffing.',
    status: 'Planned',
    tone: 'slate',
    icon: Building2,
  },
  {
    title: 'Recruitment',
    summary: 'Department and position openings, candidate pipeline, and hiring status.',
    status: 'Planned',
    tone: 'amber',
    icon: UserPlus,
  },
  {
    title: 'Attendance (QR & GPS)',
    summary: 'Dual check-in and check-out via site QR codes and GPS location verification.',
    status: 'Planned',
    tone: 'brand',
    icon: QrCode,
  },
  {
    title: 'Biometrics',
    summary: 'Site biometric device registration with automatic attendance sync.',
    status: 'Planned',
    tone: 'brand',
    icon: Fingerprint,
  },
  {
    title: 'Leave',
    summary: 'Leave policies, annual quota tracking, approvals, and unpaid LOP leave.',
    status: 'Active',
    tone: 'slate',
    icon: CalendarClock,
    to: '/hrms/leave',
  },
  {
    title: 'Shifts & rosters',
    summary: 'Shift definitions, break rules, and overlap-checked site duty rosters.',
    status: 'Active',
    tone: 'amber',
    icon: Clock,
    to: '/hrms/shifts',
  },
  {
    title: 'Timesheets',
    summary: 'Regular and overtime hours logged against project sites for approval.',
    status: 'Active',
    tone: 'slate',
    icon: ClipboardCheck,
    to: '/hrms/timesheets',
  },
  {
    title: 'Payroll & performance',
    summary: 'Salary structures, monthly payroll runs with OT & LOP, and appraisals.',
    status: 'Active',
    tone: 'brand',
    icon: Wallet,
    to: '/hrms/payroll',
  },
]

function HrmsOverview({ summary }: { summary: HrmsSummary | null }) {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Workforce & site operations"
        title="HRMS"
        subtitle="Manage live site contract labour and safety compliance alongside workforce readiness."
        actions={
          <>
            <Link to="/overview">
              <Button>
                <ArrowLeft size={15} className="mr-1.5" />
                Control center
              </Button>
            </Link>
            <Link to="/hrms/labour">
              <Button>
                <HardHat size={15} className="mr-1.5" />
                Contract labour
              </Button>
            </Link>
            <Link to="/hrms/safety">
              <Button variant="primary">
                <ShieldCheck size={15} className="mr-1.5" />
                Safety &amp; compliance
              </Button>
            </Link>
            <Link to="/admin/site-configuration?group=hrms">
              <Button>
                <SlidersHorizontal size={15} className="mr-1.5" />
                HRMS roles &amp; permissions
              </Button>
            </Link>
          </>
        }
        kpis={[
          {
            label: 'Contractors',
            value: summary ? String(summary.contractors) : '—',
            note: `${summary?.active_deployments ?? 0} deployments · ${summary?.muster_headcount_today ?? 0} workers today`,
          },
          {
            label: 'Active permits',
            value: summary ? String(summary.active_permits) : '—',
            note: summary ? `${summary.open_incidents} open findings` : 'Site safety status',
          },
          {
            label: 'Scheduled rosters',
            value: summary ? String(summary.scheduled_rosters) : '—',
            note: summary
              ? `${summary.pending_leave_requests} leave · ${summary.pending_timesheets} timesheets`
              : 'Rosters & approvals',
          },
          {
            label: 'Pay runs',
            value: summary ? String(summary.pay_runs) : '—',
            note: summary ? `${summary.open_appraisals} open appraisals` : 'Payroll & reviews',
          },
        ]}
      />

      <section className="space-y-3">
        <SectionHeading>HRMS capabilities</SectionHeading>
        <div className="grid grid-cols-1 gap-grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {HRMS_AREAS.map((area) => {
            const Icon = area.icon
            return (
              <Card key={area.title} className="flex flex-col justify-between gap-3">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <IconTile icon={Icon} tone={area.tone} />
                    <Badge
                      tone={
                        area.status === 'Active'
                          ? 'success'
                          : area.status === 'Setup ready'
                            ? 'info'
                            : 'neutral'
                      }
                    >
                      {area.status}
                    </Badge>
                  </div>
                  <div>
                    <Text variant="cardTitle">{area.title}</Text>
                    <Text variant="body" tone="muted" className="mt-1">
                      {area.summary}
                    </Text>
                  </div>
                </div>
                {area.to && (
                  <div>
                    <Link to={area.to}>
                      <Button size="sm">Open {area.title}</Button>
                    </Link>
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      </section>
    </div>
  )
}

export default function HrmsModule() {
  const session = useSession()
  const canView = useCan('hrms:view')
  const [projects, setProjects] = useState<ProjectDetail[]>([])
  const [projectId, setProjectId] = useState('')
  const [summary, setSummary] = useState<HrmsSummary | null>(null)

  useEffect(() => {
    if (!session) return
    let cancelled = false
    loadAllProjects()
      .then((list) => {
        if (!cancelled) setProjects(list.filter((p) => p.status !== 'archived'))
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [session])

  useEffect(() => {
    if (!session || !canView) return
    let cancelled = false
    getHrmsSummary(projectId || undefined)
      .then((data) => {
        if (!cancelled) setSummary(data)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [session, canView, projectId])

  return (
    <div className="flex flex-col gap-4">
      <nav
        aria-label="HRMS sections"
        className="inline-flex w-fit flex-wrap gap-1 rounded-full border border-line bg-surface p-[3px]"
      >
        {HRMS_TABS.map(([label, to, end]) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn(
                'rounded-full px-[14px] py-[6px] text-caption font-medium',
                isActive ? 'bg-pale text-brand' : 'text-foreground-body',
              )
            }
          >
            {label}
          </NavLink>
        ))}
      </nav>

      <Routes>
        <Route index element={<HrmsOverview summary={summary} />} />
        <Route
          path="labour"
          element={
            <LabourPage projects={projects} projectId={projectId} onProjectChange={setProjectId} />
          }
        />
        <Route
          path="safety"
          element={
            <SafetyPage projects={projects} projectId={projectId} onProjectChange={setProjectId} />
          }
        />
        <Route
          path="shifts"
          element={
            <ShiftsPage projects={projects} projectId={projectId} onProjectChange={setProjectId} />
          }
        />
        <Route path="leave" element={<LeavePage />} />
        <Route
          path="timesheets"
          element={
            <TimesheetsPage
              projects={projects}
              projectId={projectId}
              onProjectChange={setProjectId}
            />
          }
        />
        <Route path="payroll" element={<PayrollPage projects={projects} projectId={projectId} />} />
        <Route path="*" element={<Navigate to="/hrms" replace />} />
      </Routes>
    </div>
  )
}
