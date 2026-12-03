import { Link } from 'react-router-dom'
import {
  Briefcase,
  CalendarClock,
  ClipboardCheck,
  HardHat,
  ShieldCheck,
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

/** What is still to come, so the six pages above are not mistaken for all of HRMS. */
const COMING: { title: string; summary: string; icon: LucideIcon }[] = [
  { title: 'Leave', summary: 'Requests, balances and approvals.', icon: CalendarClock },
  {
    title: 'Shifts & rosters',
    summary: 'Shift definitions and site-wise duty rosters.',
    icon: ClipboardCheck,
  },
  { title: 'Timesheets', summary: 'Regular and overtime hours against projects.', icon: Briefcase },
  { title: 'Contract labour', summary: 'Contractor workforces and muster rolls.', icon: HardHat },
  {
    title: 'Safety & compliance',
    summary: 'Inductions, toolbox talks and permits.',
    icon: ShieldCheck,
  },
  { title: 'Payroll & performance', summary: 'Salary runs from synced attendance.', icon: Wallet },
]

function Dashboard() {
  const board = useAsync('hrms:dashboard', loadDashboard)
  const d = board.data
  const {
    ref: trendRef,
    hover: trendHover,
    bind: trendBind,
    clear: trendClear,
  } = useChartHover<number>(96)

  if (board.error !== undefined) return <Problem>{errorMessage(board.error)}</Problem>
  if (!d) return <p className="text-body text-foreground-muted">Loading…</p>

  const trendMax = Math.max(1, ...d.attendance_trend.map((t) => t.present))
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
        <StatTile label="Left this month" value={String(d.exited_this_month)} />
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
        <StatTile label="Open positions" value={String(d.open_positions)} />
        <StatTile label="In the pipeline" value={String(d.in_pipeline)} />
        <StatTile
          label="Devices online"
          value={`${d.devices_active - d.devices_offline}`}
          note={`of ${d.devices_active}`}
        />
        <StatTile label="Enrolled on devices" value={String(d.enrolled)} />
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
            {d.by_department.length === 0 && (
              <li className="text-body text-foreground-muted">No employees yet.</li>
            )}
          </ul>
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
              {d.attendance_trend.map((t, i) => (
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
                </li>
              ))}
            </ul>
            {trendHover && d.attendance_trend[trendHover.item] && (
              <ChartTooltip
                x={trendHover.x}
                y={trendHover.y}
                title={fmtDayYear(d.attendance_trend[trendHover.item].date)}
                rows={[
                  ['People present', String(d.attendance_trend[trendHover.item].present)],
                  ['Headcount', String(d.headcount)],
                ]}
              />
            )}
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

        <Card>
          <Text variant="caption" tone="muted">
            Needs attention
          </Text>
          {attention.length === 0 ? (
            <p className="mt-3 text-body text-foreground-muted">Nothing needs attention.</p>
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

        <Card>
          <div className="flex items-center justify-between">
            <Text variant="caption" tone="muted">
              Recent joiners
            </Text>
            <Link to="/hrms/employees" className="text-caption text-brand">
              Employees
            </Link>
          </div>
          {d.recent_hires.length === 0 ? (
            <p className="mt-3 text-body text-foreground-muted">No one has joined yet.</p>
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
          <Text variant="caption" tone="muted">
            Coming next
          </Text>
          <ul aria-label="Coming next" className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {COMING.map(({ title, summary, icon: Icon }) => (
              <li key={title} className="flex items-start gap-2">
                <Icon size={16} className="mt-[2px] text-foreground-muted" />
                <span>
                  <span className="block text-subheading">{title}</span>
                  <span className="block text-caption text-foreground-muted">{summary}</span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  )
}
