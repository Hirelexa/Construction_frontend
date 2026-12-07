import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Award,
  Briefcase,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  HardHat,
  ShieldCheck,
  UserPlus,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  ChartTooltip,
  PageHeader,
  StatTile,
  StackedBar,
  Text,
  useChartHover,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { fmtDay, fmtDayYear, pct } from '@shared/utils/format'
import { EMPLOYMENT_LABEL, KIND_LABEL, loadDashboard, STAGE_LABEL } from './api'
import type { CandidateStage, EmploymentType, WorkerKind } from './api'
import { getHrmsSummary, type HrmsSummary } from './hrmsApi'
import { Gate, Problem } from './ui'

export default function DashboardPage() {
  return (
    <Gate permission="hrms:view">
      <Dashboard />
    </Gate>
  )
}

const COLORS = [
  'bg-brand',
  'bg-info',
  'bg-warning',
  'bg-success',
  'bg-danger',
  'bg-foreground-muted',
]

type OpsArea = {
  title: string
  to: string
  fallback: string
  metric: (s: HrmsSummary) => string
  icon: LucideIcon
}

const WORKFORCE_OPS: readonly OpsArea[] = [
  {
    title: 'Leave',
    to: '/hrms/leave',
    fallback: 'Requests, balances and approvals.',
    metric: (s) => `${s.pending_leave_requests} pending request(s)`,
    icon: CalendarClock,
  },
  {
    title: 'Shifts & rosters',
    to: '/hrms/shifts',
    fallback: 'Shift definitions and duty rosters.',
    metric: (s) => `${s.scheduled_rosters} active / scheduled`,
    icon: ClipboardCheck,
  },
  {
    title: 'Timesheets',
    to: '/hrms/timesheets',
    fallback: 'Regular and overtime project hours.',
    metric: (s) => `${s.pending_timesheets} awaiting approval`,
    icon: Briefcase,
  },
  {
    title: 'Contract labour',
    to: '/hrms/contract-labour',
    fallback: 'Contractors, deployments and musters.',
    metric: (s) => `${s.contractors} firms · ${s.active_deployments} deployments`,
    icon: HardHat,
  },
  {
    title: 'Safety & compliance',
    to: '/hrms/safety',
    fallback: 'Permits, toolbox talks and incidents.',
    metric: (s) => `${s.active_permits} permits · ${s.open_incidents} open`,
    icon: ShieldCheck,
  },
  {
    title: 'Payroll',
    to: '/hrms/payroll',
    fallback: 'Salary runs and payslips.',
    metric: (s) => `${s.pay_runs} pay runs`,
    icon: Wallet,
  },
  {
    title: 'Performance',
    to: '/hrms/performance',
    fallback: 'Appraisal cycles and reviews.',
    metric: (s) => `${s.open_appraisals} open reviews`,
    icon: Award,
  },
]

function Dashboard() {
  const board = useAsync('hrms:dashboard', loadDashboard)
  const [opsSummary, setOpsSummary] = useState<HrmsSummary | null>(null)
  const d = board.data
  const {
    ref: trendRef,
    hover: trendHover,
    bind: trendBind,
    clear: trendClear,
  } = useChartHover<number>(96)

  useEffect(() => {
    let cancelled = false
    getHrmsSummary()
      .then((res) => {
        if (!cancelled) setOpsSummary(res)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  if (board.error !== undefined) return <Problem>{errorMessage(board.error)}</Problem>
  if (!d) return <p className="text-body text-foreground-muted">Loading…</p>

  const trendMax = Math.max(1, ...d.attendance_trend.map((t) => t.present))
  const detailByDate = new Map((d.attendance_trend_detail ?? []).map((x) => [x.date, x]))
  const attention = [
    d.attendance.absent > 0 && `${d.attendance.absent} people have no attendance today`,
    d.devices_offline > 0 &&
      `${d.devices_offline} biometric device(s) have not been heard from in a day`,
    d.employees_without_login > 0 &&
      `${d.employees_without_login} employees have no login, so they cannot scan to check in`,
    d.open_vacancies > 0 && `${d.open_vacancies} vacancies are still open`,
  ].filter((x): x is string => Boolean(x))

  const label = (kind: string, map: Record<string, string>) => map[kind] ?? kind

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Workforce & site operations"
        title="HRMS dashboard"
        subtitle="Headcount, today's attendance, hiring and devices at a glance."
        actions={
          <Link to="/hrms/overview">
            <Button>HRMS setup &amp; roadmap</Button>
          </Link>
        }
        kpis={[
          { label: 'Headcount', value: String(d.headcount), note: `${d.on_notice} on notice` },
          {
            label: 'Present today',
            value: String(d.attendance.present + d.attendance.working),
            suffix: `/ ${d.attendance.total}`,
          },
          { label: 'Open vacancies', value: String(d.open_vacancies) },
        ]}
      />

      <div aria-label="HRMS totals" role="group" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Active" value={String(d.active)} color="var(--color-success)" />
        <StatTile label="On leave" value={String(d.on_leave_today ?? 0)} note="Approved today" />
        <StatTile
          label="Working now"
          value={String(d.attendance.working)}
          color="var(--color-info)"
        />
        <StatTile
          label="Absent today"
          value={String(d.attendance.absent)}
          color="var(--color-danger)"
        />
        <StatTile
          label="Site workforce"
          value={String(d.site_workforce ?? 0)}
          note="Active site allocations"
        />
        <StatTile
          label="Attendance exceptions"
          value={String(d.attendance_exceptions ?? 0)}
          note="Flagged · last 7 days"
          color={(d.attendance_exceptions ?? 0) > 0 ? 'var(--color-warning)' : undefined}
        />
        <StatTile label="Open positions" value={String(d.open_positions)} />
        <StatTile label="In the pipeline" value={String(d.in_pipeline)} />
        <StatTile
          label="Devices online"
          value={`${d.devices_active - d.devices_offline}`}
          note={`of ${d.devices_active}`}
        />
        <StatTile label="Enrolled on devices" value={String(d.enrolled)} />
        <StatTile label="Left this month" value={String(d.exited_this_month)} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <Text variant="caption" tone="muted">
            Headcount by department
          </Text>
          <StackedBar
            className="mt-3"
            segments={d.by_department.map((r, i) => ({
              value: r.count,
              className: COLORS[i % COLORS.length],
              label: r.label,
            }))}
          />
          {d.by_department.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-6 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-neutral-soft text-foreground-muted">
                <Building2 size={18} aria-hidden="true" />
              </span>
              <p className="mt-2.5 text-body font-medium text-foreground-ink">No employees yet.</p>
              <p className="mt-0.5 text-caption text-foreground-muted">
                Department breakdown will appear once employees are onboarded.
              </p>
            </div>
          ) : (
            <ul aria-label="Headcount by department" className="mt-3 flex flex-col gap-2">
              {d.by_department.map((r, i) => (
                <li
                  key={r.label}
                  className="grid grid-cols-[12px_1fr_44px_40px] items-center gap-2 text-body"
                >
                  <span className={`h-[9px] w-[9px] rounded-full ${COLORS[i % COLORS.length]}`} />
                  <span>{r.label}</span>
                  <span className="text-right text-foreground-muted">
                    {pct(r.count, d.headcount)}%
                  </span>
                  <span className="text-right font-semibold">{r.count}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 flex flex-wrap gap-2 text-caption text-foreground-muted">
            {d.by_kind.map((k) => (
              <Badge
                key={k.label}
              >{`${label(k.label, KIND_LABEL as Record<WorkerKind, string>)}: ${k.count}`}</Badge>
            ))}
            {d.by_type.map((k) => (
              <Badge
                key={k.label}
              >{`${label(k.label, EMPLOYMENT_LABEL as Record<EmploymentType, string>)}: ${k.count}`}</Badge>
            ))}
          </div>
        </Card>

        <Card>
          <Text variant="caption" tone="muted">
            People present, last 7 days
          </Text>
          <div ref={trendRef} className="relative" onMouseLeave={trendClear}>
            <ul aria-label="Attendance trend" className="mt-4 flex h-[140px] items-end gap-2">
              {d.attendance_trend.map((t, i) => {
                const detail = detailByDate.get(t.date)
                const hasBreakdown = detail && detail.absent + detail.on_leave > 0
                return (
                  <li
                    key={t.date}
                    {...trendBind(i)}
                    className="flex h-full flex-1 cursor-default flex-col items-center justify-end gap-1"
                  >
                    <span className="text-caption font-semibold">{t.present}</span>
                    <span
                      className={`w-full rounded-t bg-brand transition-opacity ${
                        trendHover && trendHover.item !== i ? 'opacity-60' : ''
                      }`}
                      style={{ height: `${Math.max(4, (t.present / trendMax) * 100)}%` }}
                    />
                    <span className="text-tag text-foreground-muted">{fmtDay(t.date)}</span>
                    {hasBreakdown && (
                      <span className="text-[11px] text-foreground-muted">
                        {detail.absent}a · {detail.on_leave}l
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
            {trendHover &&
              d.attendance_trend[trendHover.item] &&
              (() => {
                const hovered = d.attendance_trend[trendHover.item]
                const detail = detailByDate.get(hovered.date)
                const rows: [string, string][] = [
                  ['People present', String(hovered.present)],
                  ...(detail
                    ? ([
                        ['Absent', String(detail.absent)],
                        ['On leave', String(detail.on_leave)],
                      ] as [string, string][])
                    : []),
                  ['Headcount', String(d.headcount)],
                ]
                return (
                  <ChartTooltip
                    x={trendHover.x}
                    y={trendHover.y}
                    title={fmtDayYear(hovered.date)}
                    rows={rows}
                  />
                )
              })()}
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <Text variant="caption" tone="muted">
              Hiring pipeline
            </Text>
            <Link to="/hrms/recruitment" className="text-caption text-brand">
              Recruitment
            </Link>
          </div>
          <ul aria-label="Hiring pipeline" className="mt-3 flex flex-col gap-2">
            {d.pipeline.map((p) => (
              <li key={p.label} className="flex items-center justify-between text-body">
                <span>{STAGE_LABEL[p.label as CandidateStage] ?? p.label}</span>
                <span className="font-semibold">{p.count}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="flex flex-col">
          <div className="flex items-center justify-between">
            <Text variant="caption" tone="muted">
              Project workforce
            </Text>
            <Link to="/hrms/shifts" className="text-caption text-brand">
              Allocations
            </Link>
          </div>
          {(d.project_workforce ?? []).length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-6 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-neutral-soft text-foreground-muted">
                <HardHat size={20} aria-hidden="true" />
              </span>
              <p className="mt-3 text-body font-medium text-foreground-ink">
                No site allocations yet.
              </p>
              <p className="mt-1 text-caption text-foreground-muted">
                Assign staff to sites in Shifts &amp; rosters to see active project distribution.
              </p>
            </div>
          ) : (
            <ul aria-label="Project workforce" className="mt-3 flex flex-col gap-2.5">
              {(d.project_workforce ?? []).map((pw, idx) => {
                const maxPw = Math.max(1, ...(d.project_workforce ?? []).map((x) => x.count))
                return (
                  <li key={pw.label} className="space-y-1">
                    <div className="flex items-center justify-between text-body">
                      <span>{pw.label}</span>
                      <span className="font-semibold">{pw.count}</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-soft">
                      <div
                        className={`h-full rounded-full ${COLORS[idx % COLORS.length]}`}
                        style={{ width: `${Math.round((pw.count / maxPw) * 100)}%` }}
                      />
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        <Card className="flex flex-col">
          <div className="flex items-center justify-between">
            <Text variant="caption" tone="muted">
              Needs attention
            </Text>
            {attention.length === 0 && <Badge tone="success">All clear</Badge>}
          </div>
          {attention.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-6 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-success-soft text-success">
                <CheckCircle2 size={20} aria-hidden="true" />
              </span>
              <p className="mt-3 text-body font-medium text-foreground-ink">
                Nothing needs attention.
              </p>
              <p className="mt-1 text-caption text-foreground-muted">
                Attendance, biometric devices, logins, and open vacancies are all up to date.
              </p>
            </div>
          ) : (
            <ul
              aria-label="Needs attention"
              className="mt-3 flex list-disc flex-col gap-2 pl-5 text-body"
            >
              {attention.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="flex flex-col">
          <div className="flex items-center justify-between">
            <Text variant="caption" tone="muted">
              Recent joiners
            </Text>
            <Link to="/hrms/employees" className="text-caption text-brand">
              Employees
            </Link>
          </div>
          {d.recent_hires.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-6 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-neutral-soft text-foreground-muted">
                <UserPlus size={20} aria-hidden="true" />
              </span>
              <p className="mt-3 text-body font-medium text-foreground-ink">
                No one has joined yet.
              </p>
              <p className="mt-1 text-caption text-foreground-muted">
                Newly onboarded team members will appear here once added in Employees.
              </p>
            </div>
          ) : (
            <ul aria-label="Recent joiners" className="mt-3 divide-y divide-line">
              {d.recent_hires.map((h) => (
                <li key={h.id} className="flex items-center justify-between gap-3 py-2">
                  <span>
                    <span className="block text-subheading">{h.full_name}</span>
                    <span className="block text-caption text-foreground-muted">
                      {[h.designation, h.department_name].filter(Boolean).join(' · ') ||
                        h.employee_code}
                    </span>
                  </span>
                  <span className="text-caption text-foreground-muted">
                    {fmtDayYear(h.joined_on)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <Text variant="caption" tone="muted">
              Workforce operations
            </Text>
            <Link to="/hrms/overview" className="text-caption text-brand">
              All modules
            </Link>
          </div>
          <ul
            aria-label="Workforce operations"
            className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2"
          >
            {WORKFORCE_OPS.map(({ title, to, fallback, metric, icon: Icon }) => (
              <li key={title}>
                <Link
                  to={to}
                  className="flex items-start gap-2.5 rounded-control p-2 transition-colors hover:bg-hover"
                >
                  <span className="mt-[1px] flex h-7 w-7 shrink-0 items-center justify-center rounded-control bg-pale text-brand">
                    <Icon size={15} aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-subheading text-foreground-ink">{title}</span>
                    <span className="block truncate text-caption text-foreground-muted">
                      {opsSummary ? metric(opsSummary) : fallback}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  )
}
