import type { Row } from './foundationApi'

const text = (value: unknown): string =>
  typeof value === 'string' ? value.trim().toLowerCase() : ''

/**
 * How well an employee suits a role by department: 0 the same department, 1 not known (the role or
 * the employee has none), 2 another department.
 */
function fit(roleDepartment: string, employeeDepartment: string): 0 | 1 | 2 {
  if (!roleDepartment || !employeeDepartment) return 1
  return roleDepartment === employeeDepartment ||
    roleDepartment.includes(employeeDepartment) ||
    employeeDepartment.includes(roleDepartment)
    ? 0
    : 2
}

/**
 * The employees a team role may be given to: nobody who already holds an active role on this
 * project (the server refuses that too), and those from the role's own department first. The person
 * being edited stays on the list so their row can still be saved.
 */
export function assignableEmployees(
  employees: readonly Row[],
  members: readonly Row[],
  roles: readonly Row[],
  roleId: string,
  editingId: string | undefined,
): Row[] {
  const busy = new Set(
    members
      .filter((m) => m.status === 'active' && m.id !== editingId)
      .map((m) => String(m.employee_id)),
  )
  const roleDepartment = text(roles.find((r) => r.id === roleId)?.department)
  return employees
    .filter((e) => !busy.has(e.id))
    .map((e) => ({ employee: e, rank: fit(roleDepartment, text(e.department_name)) }))
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        String(a.employee.employee_code).localeCompare(String(b.employee.employee_code)),
    )
    .map(({ employee }) => employee)
}
