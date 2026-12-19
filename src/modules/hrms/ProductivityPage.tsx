import { useState } from 'react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import type { ProjectDetail } from '@shared/projects/projectsApi'
import { Card, EmptyState, FormField, Input, PageHeader } from '@shared/components'
import { TableShimmer } from './TableShimmer'
import { loadLabourProductivity, loadSiteScope } from './portals/site/api'
import { localDate } from './portals/site/today'

const monthStart = () => `${localDate().slice(0, 8)}01`

export default function ProductivityPage({
  projects = [],
}: {
  projects?: readonly ProjectDetail[]
}) {
  const [projectId, setProjectId] = useState('')
  const [from, setFrom] = useState(monthStart)
  const [to, setTo] = useState(localDate)

  // The site scope belongs to people who record attendance; HR reads the project list instead.
  const canRecord = useCan('hrms:attendance_record')
  const scope = useAsync('hrms:productivity:scope', loadSiteScope, { enabled: canRecord })
  const scopeProjects = [
    ...new Map(
      (scope.data?.assignments ?? []).map((item) => [
        item.project_id,
        { id: item.project_id, name: item.project_name },
      ]),
    ).values(),
  ]
  const selectableProjects =
    projects.length > 0
      ? projects.map((project) => ({ id: project.id, name: project.name }))
      : scopeProjects

  const rows = useAsync(`hrms:labour-productivity:${projectId}:${from}:${to}`, () =>
    loadLabourProductivity({
      project_id: projectId || undefined,
      from: from || undefined,
      to: to || undefined,
    }),
  )

  const list = rows.data ?? []
  const hasCosts = list.some((row) => row.total_wage !== null)
  const totalCompleted = list.reduce((sum, row) => sum + Number(row.completed_qty), 0)
  const totalHours = list.reduce((sum, row) => sum + Number(row.total_hours), 0)
  const totalWorkerDays = list.reduce((sum, row) => sum + row.worker_days, 0)

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Labour productivity"
        subtitle="Compare WBS physical output against recorded worker-days, hours, and wage cost per unit."
        kpis={[
          {
            label: 'Activities tracked',
            value: String(list.length),
            info: 'WBS activities with logged progress or attendance',
          },
          {
            label: 'Total worker-days',
            value: String(totalWorkerDays),
            info: 'Recorded worker attendance days in window',
          },
          {
            label: 'Hours / output',
            value: `${totalHours.toFixed(2)} hrs`,
            suffix: `· ${totalCompleted.toFixed(3)} units`,
            info: 'Total logged hours against completed physical output',
          },
        ]}
      />

      <Card>
        <div className="grid gap-3 md:grid-cols-3">
          <FormField label="Project">
            <select
              className="input"
              value={projectId}
              onChange={(event) => setProjectId(event.target.value)}
            >
              <option value="">All accessible projects</option>
              {selectableProjects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="From">
            <Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
          </FormField>
          <FormField label="To">
            <Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
          </FormField>
        </div>
      </Card>

      {rows.error !== undefined ? (
        <p
          role="alert"
          className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
        >
          {errorMessage(rows.error)}
        </p>
      ) : rows.loading || !rows.data ? (
        <TableShimmer
          label="Loading labour productivity"
          columns={[
            { id: 'project', header: 'Project', width: 130 },
            { id: 'activity', header: 'Activity', width: 160, variant: 'double' },
            { id: 'progress', header: 'Completed / Planned', width: 140 },
            { id: 'days', header: 'Worker-days', width: 100 },
            { id: 'hours', header: 'Total hours (Reg / OT)', width: 150 },
            { id: 'ratio', header: 'Hours / unit', width: 100 },
          ]}
          rows={4}
        />
      ) : list.length === 0 ? (
        <EmptyState
          title="No productivity data in this window"
          description="Log daily physical progress or tag attendance with WBS activities to compute hours per unit."
        />
      ) : (
        <Card padded={false}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-caption">
              <thead className="bg-canvas text-foreground-muted">
                <tr>
                  <th className="px-3 py-2">Project</th>
                  <th className="px-3 py-2">Activity</th>
                  <th className="px-3 py-2">Completed / Planned</th>
                  <th className="px-3 py-2">Worker-days</th>
                  <th className="px-3 py-2">Total hours (Reg / OT)</th>
                  <th className="px-3 py-2">Hours / unit</th>
                  {hasCosts && (
                    <>
                      <th className="px-3 py-2">Total wage</th>
                      <th className="px-3 py-2">Cost / unit</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {list.map((row) => (
                  <tr key={`${row.project_id}:${row.activity_id}`}>
                    <td className="px-3 py-2 font-medium text-foreground-ink">
                      {row.project_name}
                    </td>
                    <td className="px-3 py-2">
                      {row.activity_code} · {row.activity_name}
                    </td>
                    <td className="px-3 py-2">
                      {row.completed_qty} / {row.planned_qty} {row.uom}
                    </td>
                    <td className="px-3 py-2">{row.worker_days}</td>
                    <td className="px-3 py-2">
                      {row.total_hours} ({row.regular_hours} / {row.overtime_hours})
                    </td>
                    <td className="px-3 py-2">
                      {row.hours_per_unit !== null ? `${row.hours_per_unit} hrs/${row.uom}` : '—'}
                    </td>
                    {hasCosts && (
                      <>
                        <td className="px-3 py-2">
                          {row.total_wage !== null ? `₹${row.total_wage}` : '—'}
                        </td>
                        <td className="px-3 py-2">
                          {row.cost_per_unit !== null ? `₹${row.cost_per_unit}/${row.uom}` : '—'}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  )
}
