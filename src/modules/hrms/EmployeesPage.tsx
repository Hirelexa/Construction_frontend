import { useState } from 'react'
import { Pencil, Plus, Users } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  PageHeader,
  Pagination,
  SearchField,
  Segmented,
  type Column,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { fmtDayYear } from '@shared/utils/format'
import {
  EMPLOYEE_STATUS_LABEL,
  EMPLOYMENT_LABEL,
  KIND_LABEL,
  loadEmployees,
  type EmployeeFilter,
  type EmployeeRow,
  type EmployeeStatus,
  type WorkerKind,
} from './api'
import EmployeeDrawer from './EmployeeDrawer'
import { Gate, IdSelect, Problem, TeamScopeNote } from './ui'
import { EMPLOYEE_TONE, useDepartmentOptions, useRevision, useTeamOnly } from './helpers'

export default function EmployeesPage() {
  return (
    <Gate permission={['hrms:view', 'hrms:team']}>
      <Employees />
    </Gate>
  )
}

const EMPTY: EmployeeFilter = { q: '', status: '', department_id: '', worker_kind: '' }

function Employees() {
  const canManage = useCan('hrms:manage')
  const teamOnly = useTeamOnly()
  const [revision, bump] = useRevision()
  const [filter, setFilter] = useState<EmployeeFilter>(EMPTY)
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState(20)
  const [open, setOpen] = useState<string | 'new' | null>(null)
  const departments = useDepartmentOptions()

  const key = JSON.stringify([filter, page, rows, revision])
  const list = useAsync(`hrms:employees:${key}`, () =>
    loadEmployees(filter, rows, (page - 1) * rows),
  )
  const data = list.data
  const change = (next: Partial<EmployeeFilter>) => {
    setFilter({ ...filter, ...next })
    setPage(1)
  }
  const counts = data?.counts
  const all = counts ? counts.active + counts.on_notice + counts.exited : 0

  const columns: Column<EmployeeRow>[] = [
    {
      id: 'name',
      header: 'Employee',
      width: 260,
      render: (e) => (
        <button
          type="button"
          className="cursor-pointer text-left"
          onClick={() => setOpen(e.id)}
          aria-label={`Open ${e.full_name}`}
        >
          <span className="block text-subheading text-brand">{e.full_name}</span>
          <span className="block text-caption text-foreground-muted">
            {e.employee_code}
            {e.designation ? ` · ${e.designation}` : ''}
          </span>
        </button>
      ),
    },
    { id: 'dept', header: 'Department', width: 160, render: (e) => e.department_name ?? '—' },
    {
      id: 'type',
      header: 'Type',
      width: 150,
      render: (e) => `${KIND_LABEL[e.worker_kind]} · ${EMPLOYMENT_LABEL[e.employment_type]}`,
    },
    { id: 'manager', header: 'Reports to', width: 150, render: (e) => e.manager_name ?? '—' },
    { id: 'joined', header: 'Joined', width: 110, render: (e) => fmtDayYear(e.joined_on) },
    {
      id: 'login',
      header: 'Login',
      width: 90,
      render: (e) => (e.has_login ? 'Yes' : <span className="text-foreground-muted">No</span>),
    },
    {
      id: 'status',
      header: 'Status',
      width: 110,
      render: (e) => (
        <Badge tone={EMPLOYEE_TONE[e.status]}>{EMPLOYEE_STATUS_LABEL[e.status]}</Badge>
      ),
    },
    // Opens the same form as the name, but says what it is for. Only people who may change
    // employees get it; the server checks the permission again when it saves.
    ...(canManage
      ? [
          {
            id: 'edit',
            header: 'Actions',
            width: 90,
            render: (e: EmployeeRow) => (
              <Button size="sm" aria-label={`Edit ${e.full_name}`} onClick={() => setOpen(e.id)}>
                <Pencil size={13} className="mr-1.5" />
                Edit
              </Button>
            ),
          },
        ]
      : []),
  ]

  const chips: { id: EmployeeStatus | ''; label: string }[] = [
    { id: '', label: `All${counts ? ` (${all})` : ''}` },
    { id: 'active', label: `Active${counts ? ` (${counts.active})` : ''}` },
    { id: 'on_notice', label: `On notice${counts ? ` (${counts.on_notice})` : ''}` },
    { id: 'exited', label: `Left${counts ? ` (${counts.exited})` : ''}` },
  ]

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Workforce & site operations"
        title="Employees"
        hideTitle
        subtitle={
          teamOnly
            ? 'The people who report to you.'
            : 'Everyone in the company: office staff and site workers, with who they report to.'
        }
        kpis={[
          { label: 'Active', value: String(counts?.active ?? 0) },
          { label: 'On notice', value: String(counts?.on_notice ?? 0) },
          { label: 'Left', value: String(counts?.exited ?? 0) },
        ]}
        actions={
          canManage && (
            <Button variant="primary" onClick={() => setOpen('new')}>
              <Plus size={15} className="mr-1.5" />
              Add employee
            </Button>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <SearchField
          aria-label="Search employees"
          placeholder="Search by name, code, phone or designation"
          className="w-full sm:w-[340px]"
          value={filter.q}
          onChange={(e) => change({ q: e.target.value })}
          onClear={() => change({ q: '' })}
        />
        <Segmented
          label="Status"
          options={chips}
          value={filter.status}
          onChange={(status) => change({ status })}
        />
        {!teamOnly && (
          <div className="w-[200px]">
            <IdSelect
              label="Department"
              value={filter.department_id}
              onChange={(id) => change({ department_id: id })}
              options={departments}
              empty="All departments"
            />
          </div>
        )}
        <div className="w-[160px]">
          <IdSelect
            label="Kind of work"
            value={filter.worker_kind}
            onChange={(id) => change({ worker_kind: id as EmployeeFilter['worker_kind'] })}
            options={(Object.keys(KIND_LABEL) as WorkerKind[]).map((k) => ({
              id: k,
              label: KIND_LABEL[k],
            }))}
            empty="All kinds of work"
          />
        </div>
      </div>

      <TeamScopeNote />
      {list.error !== undefined && <Problem>{errorMessage(list.error)}</Problem>}
      {data && data.total === 0 && list.error === undefined ? (
        <EmptyState
          icon={<Users size={28} />}
          title={
            filter.q || filter.status || filter.department_id
              ? 'No one matches'
              : teamOnly
                ? 'No one reports to you yet'
                : 'No employees yet'
          }
          description={
            filter.q || filter.status || filter.department_id
              ? 'Change or clear the filters.'
              : teamOnly
                ? 'HR sets who reports to whom on each employee record.'
                : 'Add the first employee to start the directory.'
          }
        />
      ) : (
        <Card padded={false}>
          <DataTable columns={columns} rows={data?.items ?? []} rowKey={(e) => e.id} />
        </Card>
      )}
      {data && data.total > 0 && (
        <Pagination
          page={page}
          rows={rows}
          total={data.total}
          onPage={setPage}
          onRows={(n) => {
            setRows(n)
            setPage(1)
          }}
        />
      )}

      {open && (
        <EmployeeDrawer
          key={open}
          employeeId={open === 'new' ? null : open}
          onClose={() => setOpen(null)}
          onDone={bump}
        />
      )}
    </div>
  )
}
