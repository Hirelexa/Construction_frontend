import { lazy, Suspense, useEffect, type ReactNode } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { Card, EmptyState, PageHeader, Segmented, Select } from '@shared/components'
import { cn } from '@shared/utils/cn'
import { FpnaProvider } from './FpnaProvider'
import { accessModeOf, useFpna } from './fpnaState'
import { BASE, GROUPS, SCREENS, allowed, type Screen } from './screens'

const load = {
  overview: lazy(() => import('./screens/Overview')),
  budgets: lazy(() => import('./screens/Planner')),
  departments: lazy(() => import('./screens/Departments')),
  projects: lazy(() => import('./screens/ProjectsView')),
  monthly: lazy(() => import('./screens/Grid')),
  utilization: lazy(() => import('./screens/Utilization')),
  carry: lazy(() => import('./screens/CarryView')),
  transfers: lazy(() => import('./screens/TransfersView')),
  revisions: lazy(() => import('./screens/Revisions')),
  revenue: lazy(() => import('./screens/Revenue')),
  inflows: lazy(() => import('./screens/Inflows')),
  outflows: lazy(() => import('./screens/Outflows')),
  facilities: lazy(() => import('./screens/Facilities')),
  schedules: lazy(() => import('./screens/Schedule')),
  matching: lazy(() => import('./screens/Matching')),
  fundtransfers: lazy(() => import('./screens/FundTransfers')),
  reconciliation: lazy(() => import('./screens/BudgetRecon')),
  forecast: lazy(() => import('./screens/Forecast')),
  consolidated: lazy(() => import('./screens/Consolidated')),
  scenarios: lazy(() => import('./screens/Scenarios')),
  insights: lazy(() => import('./screens/Insights')),
  approvals: lazy(() => import('./screens/Approvals')),
  close: lazy(() => import('./screens/Close')),
  reports: lazy(() => import('./screens/Reports')),
  lenders: lazy(() => import('./screens/Lenders')),
  sources: lazy(() => import('./screens/Sources')),
  departmentaccess: lazy(() => import('./screens/DepartmentAccess')),
  forecasthistory: lazy(() => import('./screens/ForecastHistory')),
  approvalpolicies: lazy(() => import('./screens/ApprovalPolicies')),
} as const

/** Route guard: the server's own list of grants for this project decides, so a deep link to a screen the role lacks says so. */
function Needs({ screen, children }: { screen: Screen; children: ReactNode }) {
  const { can, limit } = useFpna()
  if (allowed(screen, can, limit.limited)) return <>{children}</>
  if (limit.limited && allowed(screen, can))
    return (
      <EmptyState
        title="This screen is closed to you"
        description={`You are limited to ${limit.departments.map((d) => d.name).join(', ')}. This screen compares or combines departments, so the server does not open it to a limited role.`}
      />
    )
  return (
    <EmptyState
      title="You do not have access to this screen"
      description="Your role does not include it. Ask an administrator to add the permission if you need it."
    />
  )
}

function Shell() {
  const { fy, setFy, ctx, scope, setScope, can, projectName, limit } = useFpna()
  const { pathname } = useLocation()
  const here = SCREENS.find((s) => pathname.startsWith(`${BASE}/${s.path}`))
  const visible = SCREENS.filter((s) => allowed(s, can, limit.limited))
  const years = Array.from({ length: 5 }, (_, i) => fy - 2 + i)
  // The browser tab names the screen, and puts the previous title back when the person leaves.
  useEffect(() => {
    const before = document.title
    document.title = `${here ? here.title : 'Financial planning'} · FP&A · ${projectName}`
    return () => {
      document.title = before
    }
  }, [here, projectName])
  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="Breadcrumb" className="text-caption text-foreground-muted">
        <ol className="flex flex-wrap items-center gap-1">
          <li>
            <Link className="hover:underline" to="/crm/finance/invoices">
              Finance &amp; Collections
            </Link>
          </li>
          <li aria-hidden="true">›</li>
          <li>
            <Link className="hover:underline" to={`${BASE}/overview`}>
              FP&amp;A
            </Link>
          </li>
          {here && (
            <>
              <li aria-hidden="true">›</li>
              <li>{here.group}</li>
              <li aria-hidden="true">›</li>
              <li aria-current="page" className="font-medium text-foreground-ink">
                {here.title}
              </li>
            </>
          )}
        </ol>
      </nav>
      <PageHeader
        eyebrow="Financial planning"
        title={here ? here.title : 'Financial planning'}
        subtitle={`${projectName} · fiscal year from ${ctx.fiscal_start_month === 4 ? 'April' : `month ${ctx.fiscal_start_month}`} ${fy} · ${ctx.currency}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Fiscal year"
              options={years.map(String)}
              value={String(fy)}
              onChange={(e) => setFy(Number(e.target.value))}
            />
            {can('fpna_access:organization') && !limit.limited && (
              <Segmented
                label="Scope"
                options={[
                  { id: 'project', label: 'This project' },
                  { id: 'organization', label: 'Organization' },
                ]}
                value={scope}
                onChange={setScope}
              />
            )}
          </div>
        }
      />
      {limit.limited && (
        <p role="status" className="rounded-control bg-pale px-3 py-2 text-body">
          <span className="font-medium">Limited access.</span> You see and prepare only{' '}
          {limit.departments.map((d) => d.name).join(', ')} on this project. Screens that compare or
          combine departments are closed to you.
        </p>
      )}
      <nav aria-label="Financial planning sections" className="flex flex-col gap-2">
        {GROUPS.map((g) => {
          const items = visible.filter((s) => s.group === g)
          if (!items.length) return null
          return (
            <div key={g} className="flex flex-wrap items-center gap-1">
              <span className="w-full shrink-0 text-caption sm:w-[190px] font-medium text-foreground-muted">
                {g}
              </span>
              <div className="no-scroll flex max-w-full gap-1 overflow-x-auto">
                {items.map((s) => (
                  <NavLink
                    key={s.id}
                    to={{ pathname: `${BASE}/${s.path}`, search: window.location.search }}
                    className={({ isActive }) =>
                      cn(
                        'whitespace-nowrap rounded-full px-[12px] py-[5px] text-caption font-medium',
                        isActive ? 'bg-pale text-brand' : 'text-foreground-body hover:bg-hover',
                      )
                    }
                  >
                    {s.title}
                  </NavLink>
                ))}
              </div>
            </div>
          )
        })}
      </nav>
      <Suspense
        fallback={
          <Card>
            <p role="status" className="text-body text-foreground-muted">
              Loading…
            </p>
          </Card>
        }
      >
        <Routes>
          <Route index element={<Navigate to="overview" replace />} />
          {SCREENS.map((s) => {
            const Page = load[s.id as keyof typeof load]
            return (
              <Route
                key={s.id}
                path={s.path}
                element={
                  <Needs screen={s}>
                    <Page />
                  </Needs>
                }
              />
            )
          })}
          <Route path="*" element={<Navigate to={`${BASE}/overview`} replace />} />
        </Routes>
      </Suspense>
    </div>
  )
}

/**
 * A person with no department assigned on this project (mode "none") is shown one message and no lists, whatever address
 * they opened: the server answers 404 or 403 to every departmental read, so none is made.
 */
function Gate() {
  const { limit, projectName } = useFpna()
  if (accessModeOf(limit) === 'none')
    return (
      <EmptyState
        title="No department is assigned to you on this project"
        description={`You have no departmental financial access on ${projectName}. Ask an administrator to assign you a department.`}
      />
    )
  return <Shell />
}

/** FP&A and treasury, mounted at /crm/finance/fpna/* inside Finance. */
export default function FpnaModule() {
  return (
    <FpnaProvider>
      <Gate />
    </FpnaProvider>
  )
}
